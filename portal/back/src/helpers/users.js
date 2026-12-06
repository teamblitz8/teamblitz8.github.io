const normalHeader = 'application/json; charset=UTF-8';

/**
 * Checks if a user exists by their username.
 * @param {string} username The user's username.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ allow: boolean, response: Response | undefined }}
 */
const checkUsername = async (username, env, pathname, request) => {
    let result;
    const statement = 'SELECT username FROM users WHERE username = ?';

    try {
        const query = env.blitz.prepare(statement).bind(username.toLowerCase());
        result = await query.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (!result) {
        const fakeHash = hash('676767676767', undefined, 'pbkdf2').hash;
        compare(fakeHash, fakeHash);
        return {
            allow: false,
            response: buildResponse('Invalid username or password', 401, normalHeader)
        };
    }
    else {
        return {
            allow: true
        };
    }
};

/**
 * Updates the last_login field of the user's record in the database.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {Env} env
 * @param {string} enteredUsername The username of the user who has just logged in.
 * @param {boolean} rememberMe Whether the user has opted to stay logged in for longer.
 * @returns {Response}
 */
const updateLastLogin = async (pathname, request, env, enteredUsername, sessionToken, rememberMe) => {
    const currentDate = (new Date()).toISOString();
    const statement = 'UPDATE users SET last_login = ? WHERE username = ?';
    const response = buildResponse('Logging in...', 200, normalHeader);

    try {
        const query = env.blitz.prepare(statement).bind(currentDate, enteredUsername);
        await query.run();
    }
    catch (error) {
        try {
            const deletion = await deleteSessionTokenFromSessionToken(sessionToken, env, pathname, request);
            if (deletion.success) response.headers.append('Set-Cookie', `session_token=${sessionToken}; HttpOnly; Max-Age=0; Path=/; SameSite=None; Secure;`);
            log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
            return buildResponse('There was an unexpected error.', 500, normalHeader);
        }
        catch (err) {
            log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}, and session token deletion failed.`, err);
            return buildResponse('There was an unexpected error.', 500, normalHeader);
        }
    }

    let time = 86400;
    if (rememberMe) time = 604800;
    response.headers.append('Set-Cookie', `session_token=${sessionToken}; HttpOnly; Max-Age=${time}; Path=/; SameSite=None; Secure; Partitioned;`);

    return response;
};

/**
 * Checks whether the account associated with the user trying to login is active or not.
 * @param {string} username The user's username.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ allow: Boolean, response: Response | undefined }}
 */
const checkIfActive = async (username, env, pathname, request) => {
    const statement = 'SELECT active FROM users WHERE username = ?';
    let result;

    try {
        const query = env.blitz.prepare(statement).bind(username.toLowerCase());
        result = await query.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (!result) {
        log('warn', pathname, request, `D1 query returned no data when attempting to fetch active data for user ${username}; statement: ${statement}`);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (!Object.hasOwn(result, 'active')) {
        log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch active data for user ${username}; statement: ${statement}`);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (result.active === 1) {
        return {
            allow: true
        };
    }
    else {
        return {
            allow: false,
            response: buildResponse('Your account has been disabled.', 403, normalHeader)
        };
    }
};

/**
 * An ISO 8601 formatted date-time string (e.g., "2026-11-16T18:26:00.000Z").
 * @typedef {string & { readonly __brand: 'ISODateString' }} ISODateString
 */

/**
 * A boolean expressed as a number. 0 corresponds to `false`, whereas 1 corresponds to `true`.
 * @typedef {string & { readonly __brand: 'BoolNumber' }} BoolNumber
 */

/**
 * Fetches all of the user's personal and account data (except password details) using the `userid`.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {string} userid The user ID associated with the account.
 * @returns {{ success: boolean, response: Response | { name: string, username: string, last_login: ISODateString, iterations: number, force_password_change: BoolNumber, scrutineers: number, userID: string, wheel_iterations: number } }} Whether the fetch has succeeded, along with the user data in a JavaScript Object if it did, and a sample Response if not.
 */
const fetchUserDataFromUserID = async (request, pathname, env, userid) => {
    const statement = 'SELECT name, username, last_login, iterations, force_password_change, scrutineers, wheel_iterations FROM users WHERE userid = ?';
    let results;

    try {
        const selection = env.blitz.prepare(statement).bind(userid);
        results = await selection.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }
    
    if (!results) {
        log('warn', pathname, request, `User record not found for userid ${userid}; expected name, username, last_login, iterations, force_password_change, scrutineers, wheel_iterations received none`);
        return {
            success: false,
            response: buildResponse('User not found.', 404, normalHeader)
        };
    }
    else {
        const expectedFields = ['name', 'username', 'last_login', 'iterations', 'force_password_change', 'scrutineers', 'wheel_iterations'];
        for (let i of expectedFields) {
            if (!Object.hasOwn(results, i)) {
                log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch user data for user id ${userid}; statement: ${statement}`);
                return {
                    success: false,
                    response: buildResponse('There was an unexpected error.', 500, normalHeader)
                };
            }
        }

        results.lastLogin = results['last_login'];
        delete results['last_login'];
        results.userID = userid;

        return {
            success: true,
            response: results
        };
    }
};

/**
 * Fetches all of the user's personal and account data (except password details) using the `username`.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {string} username The user's username.
 * @returns {{ success: boolean, response: Response | { name: string, userid: string, last_login: ISODateString, iterations: number, force_password_change: BoolNumber, scrutineers: number, username: string, wheel_iterations: number } }} Whether the fetch has succeeded, along with the user data in a JavaScript Object if it did, and a sample Response if not.
 */
const fetchUserDataFromUsername = async (request, pathname, env, username) => {
    const statement = 'SELECT name, userid, last_login, iterations, force_password_change, scrutineers, wheel_iterations FROM users WHERE username = ?';
    let results;

    try {
        const selection = env.blitz.prepare(statement).bind(username.toLowerCase());
        results = await selection.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }
    
    if (!results) {
        log('warn', pathname, request, `User record not found for username ${username}; expected name, userid, last_login, iterations, force_password_change, scrutineers, wheel_iterations, received none`);
        return {
            success: false,
            response: buildResponse('User not found.', 404, normalHeader)
        };
    }
    else {
        const expectedFields = ['name', 'userid', 'last_login', 'iterations', 'force_password_change', 'scrutineers', 'wheel_iterations'];
        for (let i of expectedFields) {
            if (!Object.hasOwn(results, i)) {
                log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch user data for username ${username}; statement: ${statement}`);
                return {
                    success: false,
                    response: buildResponse('There was an unexpected error.', 500, normalHeader)
                };
            }
        }

        results.lastLogin = results['last_login'];
        delete results['last_login'];
        results.username = username.toLowerCase();

        return {
            success: true,
            response: results
        };
    }
};

/**
 * Fetches all the current sessions by a specific user.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} userid The user's user id.
 * @returns {{ success: Boolean, response: Response | Array<{ browser: String, ip: String, geolocation: String, last_accessed: ISODateString }> }} Whether the request succeeded or not, with an array of JavaScript Objects of the details of each session token if it did, or a sample error Response if not.
 */
const fetchCurrentSessions = async (env, pathname, request, userid) => {
    const statement = 'SELECT browser, ip, geolocation, last_accessed, token_id FROM sessiontokens WHERE userid = ?';
    let sessions;

    try {
        const selection = env.blitz.prepare(statement).bind(userid);
        sessions = await selection.all();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (sessions.results.length === 0) {
        log('warn', pathname, request, `D1 query returned no results when attempting to execute the statement: ${statement}`);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 401, normalHeader)
        };
    }
    else {
        return {
            success: true,
            response: buildResponse('Fetched successfully.', 200, normalHeader, sessions.results)
        };
    }
};

module.exports = {
    checkUsername,
    updateLastLogin,
    checkIfActive,
    fetchUserDataFromUserID,
    fetchUserDataFromUsername,
    fetchCurrentSessions
};

const { buildResponse, log } = require('./http.js');
const { hash, compare } = require('./auth.js');
const { deleteSessionTokenFromSessionToken } = require('./sessions.js');