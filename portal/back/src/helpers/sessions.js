const normalHeader = 'application/json; charset=UTF-8';

/**
 * Compares two buffers in string format, with two buffers being either equal or different taking equal time to defend against timing attacks. 
 * @param {string} a A buffer.
 * @param {string} b The buffer you want to compare against the other buffer.
 * @returns {boolean} A boolean, with `true` indicating they are equal, and `false` indicating they are not equal.
 */
const compare = (a, b) => {
	const encoder = new TextEncoder();
	const bufferA = encoder.encode(a);
	const bufferB = encoder.encode(b);
	
	if (bufferA.byteLength !== bufferB.byteLength) {
		crypto.subtle.timingSafeEqual(bufferA, bufferA);
		return false;
	}
	else return crypto.subtle.timingSafeEqual(bufferA, bufferB);
};

/**
 * Creates a database record for a new session token.
 * @param {Buffer} sessionToken The session token as a Buffer, generated from `crypto.randomUUID()`.
 * @param {Env} env
 * @param {string} enteredUsername The user's username.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {boolean} rememberMe Whether the user has opted in to stay logged in for longer.
 * @returns {{ success: boolean, response: Response | undefined }}
 */
const addNewSessionToken = async (sessionToken, env, enteredUsername, pathname, request, rememberMe) => {
	const userID = await fetchUserDataFromUsername(request, pathname, env, enteredUsername);
    if (!userID.success) {
        return {
            allow: false,
            response: userID.response
        };
    }

	const date = new Date();
	if (rememberMe) date.setDate(date.getDate() + 7);
	else date.setDate(date.getDate() + 1);
	const expiry = date.toISOString();

	const tokenSalt = Buffer.from(env.sessionTokenSalt, 'hex');
	const hashedToken = hash(sessionToken, tokenSalt, 'hmac-sha256');
	const tokenHash = hashedToken.hash;
	const useragent = new UAParser(request.headers.get('User-Agent')).getResult();
	const uuid = crypto.randomUUID();

	const insertionStatement = 'INSERT INTO sessiontokens (token_id, session_token_hash, userid, expiration_date, browser, ip, geolocation, last_accessed) VALUES (?, ?, ?, ?, ?, ?, ?, ?);';
	try {
		const browser = useragent.browser.name 
			? `${useragent.browser.name} ${useragent.browser.version || ''}`.trim() 
			: 'Unknown browser';

		const device = [useragent.device.vendor, useragent.device.model].filter(Boolean).join(' ') 
			|| 'Unknown device';

		const os = useragent.os.name 
			? `${useragent.os.name} ${useragent.os.version || ''}`.trim() 
			: 'Unknown OS';

		const userAgentSummary = `${browser} on ${device} running ${os}`;
		const insertion = env.blitz.prepare(insertionStatement).bind(uuid, tokenHash, userID.response.userid, expiry, userAgentSummary, `${request.headers.get('cf-connecting-ip')}`, `${request.cf.city}, ${request.cf.country}`, `${new Date().toISOString()}`);
		await insertion.run();
	}
	catch (error) {
		log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${insertionStatement}`, error);
		return {
			success: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
	}

	log('info', pathname, request, 'Session token successfully generated');
	return {
		success: true
	};
};

/**
 * Checks whether the session token sent by the client exists, and returns the user's `userid` and the token's `tokenid`..
 * @param {string} sessionToken The session token as a string, taken from the cookie.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ allow: boolean, response: Response | undefined, userid: string, tokenid: string }}
 */
const checkSessionToken = async (sessionToken, env, pathname, request) => {
    const theSalt = Buffer.from(env.sessionTokenSalt, 'hex');
    const attemptedHash = hash(sessionToken, theSalt, 'hmac-sha256').hash;
    const currentDate = (new Date()).toISOString();

    const statement = 'SELECT session_token_hash, userid, token_id FROM sessiontokens WHERE session_token_hash = ? AND expiration_date > ?';
    let results;
    try {
        const query = env.blitz.prepare(statement).bind(attemptedHash, currentDate);
        results = await query.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (!results) {
        return {
            allow: false,
            response: buildResponse('You must be logged in to view this page.', 401, normalHeader)
        };
    }
    else {
        if (!Object.hasOwn(results, 'session_token_hash')) {
            log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch session token data for (hashed) token ${attemptedHash}; statement: ${statement}`);
            return {
                allow: false,
                response: buildResponse('There was an unexpected error.', 500, normalHeader)
            };
        }
        if (compare(attemptedHash, results['session_token_hash'])) {
            if (!Object.hasOwn(results, 'userid') || !Object.hasOwn(results, 'token_id')) {
                log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch session token data for (hashed) token ${attemptedHash}; statement: ${statement}`);
                return {
                    allow: false,
                    response: buildResponse('There was an unexpected error.', 500, normalHeader)
                };
            }
            else {
                return {
                    allow: true,
                    userid: results.userid,
                    tokenid: results.token_id
                };
            }
        }
        else {
            return {
                allow: false,
                response: buildResponse('You must be logged in to view this page.', 401, normalHeader)
            };
        }
    }
};

/**
 * Checks whether there is a valid, authenticated session for this client and account.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @returns {{ allow: boolean, response: Response | undefined, userid: string | undefined, sessionToken: string | undefined, tokenid: string | undefined }} Whether to allow the user to pass, with the `sessionToken` found and the `userid` of the user if allowed, or with a sample `Response` if not.
 */
const checkSession = async (request, pathname, env) => {
    const cookieHeader = request.headers.get('Cookie') || '';
    const cookies = parseCookies(cookieHeader);
    const sessionToken = cookies['session_token'];

    if (!sessionToken) {
        return {
            allow: false,
            response: buildResponse('You must be logged in to view this page.', 401, normalHeader)
        };
    }

    const userid = await checkSessionToken(sessionToken, env, pathname, request);
    if (!userid.allow) {
        const response = userid.response;
        response.headers.append('Set-Cookie', `session_token=${sessionToken}; HttpOnly; Max-Age=0; Path=/; SameSite=None; Secure;`);
        return {
            allow: false,
            response: response
        };
    }
    return {
        allow: true,
        userid: userid.userid,
        sessionToken: sessionToken,
        tokenid: userid.tokenid
    };
};

/**
 * Deletes a session token from the database and from the client's cookies using the token itself.
 * @param {string} sessionToken The session token as a string, taken from the cookie.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{success: boolean, response: Response}} Whether the deletion succeeded, with an appropriate Response object (with the session token removed if successful).
 */
const deleteSessionTokenFromSessionToken = async (sessionToken, env, pathname, request) => {
    const theSalt = Buffer.from(env.sessionTokenSalt, 'hex');
    const hashed = hash(sessionToken, theSalt, 'hmac-sha256').hash;

    const statement = 'DELETE FROM sessiontokens WHERE session_token_hash = ?';
    try {
        const query = env.blitz.prepare(statement).bind(hashed);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const response = buildResponse('Logged out successfully.', 200, normalHeader);
    response.headers.append('Set-Cookie', `session_token=${sessionToken}; HttpOnly; Max-Age=0; Path=/; SameSite=None; Secure;`);
    return {
        success: true,
        response: response
    };
};

/**
 * Deletes a session token from the database and from the client's cookies.
 * @param {string} tokenID The session token ID.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} userid The user ID of the user whose session token is to be deleted.
 * @returns {{success: boolean, response: Response}} Whether the deletion succeeded, with an appropriate Response object (with the session token removed if successful).
 */
const deleteSessionTokenFromTokenID = async (tokenID, env, pathname, request, userid) => {
    const selectionStatement = 'SELECT userid FROM sessiontokens WHERE token_id = ?';
    let results;
    try {
        const query = env.blitz.prepare(selectionStatement).bind(tokenID);
        results = await query.first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${selectionStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (!results) {
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 400, normalHeader)
        };
    }
    if (results.userid !== userid) {
        log('warn', pathname, request, `User ${userid} tried to delete token ${tokenID} despite not owning it.`);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 401, normalHeader)
        };
    }

    const statement = 'DELETE FROM sessiontokens WHERE token_id = ?';
    try {
        const query = env.blitz.prepare(statement).bind(tokenID);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    return {
        success: true,
        response: buildResponse('Logged out successfully.', 200, normalHeader)
    };
};

/**
 * Deletes every session token from the database and from the client's cookies.
 * @param {string} userid The user ID of the user.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} sessionToken The session token as a string, taken from the cookie.
 * @returns {{success: boolean, response: Response}} Whether the deletion succeeded, with an appropriate Response object (with the session token removed if successful).
 */
const deleteAllSessionTokens = async (userid, env, pathname, request, sessionToken) => {
	const statement = 'DELETE FROM sessiontokens WHERE userid = ?';
	try {
		const query = env.blitz.prepare(statement).bind(userid);
		await query.run();
	}
	catch (error) {
		log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
		return {
			success: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
	}

	const response = buildResponse('Logged out of all devices successfully.', 200, normalHeader);
    response.headers.append('Set-Cookie', `session_token=${sessionToken}; HttpOnly; Max-Age=0; Path=/; SameSite=None; Secure;`);
	return {
		success: true,
		response: response
	};
};

/**
 * Updates the `last_accessed` field on the `sessions` table for a specific token to now.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {string} tokenid The session token ID.
 * @returns {{ success: boolean, response: Response | undefined }} Whether the query succeeded, and an appropriate Response object to respond with if not.
 */
const updateLastAccessed = async (request, pathname, env, tokenid) => {
    const currentDate = new Date().toISOString();
    const statement = 'UPDATE sessiontokens SET last_accessed = ? WHERE token_id = ?';

    try {
        const query = env.blitz.prepare(statement).bind(currentDate, tokenid);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
		return {
			success: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
    }

    return {
        success: true,
    };
};

module.exports = {
    addNewSessionToken,
    checkSessionToken,
    checkSession,
    deleteSessionTokenFromSessionToken,
    deleteSessionTokenFromTokenID,
    deleteAllSessionTokens,
    updateLastAccessed
};

const { buildResponse, log } = require('./http.js');
const { UAParser } = require('ua-parser-js');
const { hash } = require('./auth.js');
const crypto = require('node:crypto');
const { fetchUserDataFromUsername } = require('./users.js');
const { parseCookies } = require('./http.js');