/**
 * Converts a buffer, such as one generated from a cryptographic hashing algorithm, into a string.
 * @param {buffer} buffer The buffer to be converted into a string.
 * @returns {string} The buffer in string format, suitable for committing to an SQL database.
 */
const convertBufferToString = (buffer) => {
    return Array.from(new Uint8Array(buffer)).map(x => x.toString(16).padStart(2, '0')).join('');
};

/**
 * Hashes a password using a provided salt or randomly generated salt using either the PBKDF2 hashing algorithm or HMAC-SHA-256.
 * @param {string} password The password to be hashed.
 * @param {string} [salt] Optional salt to hash with. If undefined, a randomly generated salt is used.
 * @param {'pbkdf2' | 'hmac-sha256'} type The type of hashing to be happening.
 * @returns {{ hash: string, salt: string }} The hashed password and the salt used, in an object.
 */
const hash = (password, salt, type) => {
    const iterations = 100000;
    let salted;
    if (!salt) {
        salted = crypto.randomBytes(16);
    }
    else {
        salted = salt;
    }

    if (type === 'pbkdf2') {
        const digest = 'sha512';

        const buffer = crypto.pbkdf2Sync(password, salted, iterations, 64, digest);
        salted = convertBufferToString(salted);

        return {
            hash: convertBufferToString(buffer),
            salt: salted
        };
    }
    else if (type === 'hmac-sha256') {
        const hmac = crypto.createHmac('sha256', salted);
        hmac.update(password);
        const hash = hmac.digest();
        return {
            hash: convertBufferToString(hash),
            salt: salted
        };
    }
};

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
 * Checks if the IP of the request is banned, and adds the IP to the banlist if it exceeds a rate limit.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {Env} env
 * @returns {{ allow: boolean, response: Response | undefined }}
 */
const handleIPBan = async (pathname, request, env) => {
    let allow = true;
    let response;

    try {
        const ip = request.headers.get('cf-connecting-ip');
        if (!ip) {
            allow = false;
            log('warn', pathname, request, 'No IP address found');
            response = buildResponse('There was an unexpected error.', 403, normalHeader);
            throw new Error();
        }

        const ipBanned = await checkIPBanned(pathname, request, ip, env);
        if (!ipBanned.success) {
            allow = false;
            response = buildResponse('There was an unexpected error.', 500, normalHeader);
            throw new Error();
        }
        if (ipBanned.banned) {
            allow = false;
            response = buildResponse('You have been blocked from making further attempts.', 429, normalHeader);
            throw new Error();
        }

        const { success } = await env.ratelimiter.limit({ key: ip });
        if (!success) {
            allow = false;
            response = await banIP(pathname, request, ip, env);
            throw new Error();
        }
        
        throw new Error();
    }
    catch {
        return {
            allow: allow,
            response: response
        };
    }
};

/**
 * Checks the ipbans table in the database for the IP passed into the function.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} ip The IP address of the user.
 * @param {Env} env
 * @returns {{ success: boolean, banned: boolean | undefined }}
 */
const checkIPBanned = async (pathname, request, ip, env) => {
    let result;
    const statement = 'SELECT ip FROM ipbans';
    try {
        const query = env.blitz.prepare(statement);
        result = await query.all();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false
        };
    }

    const banList = result.results;
    for (let i of banList) {
        if (!Object.hasOwn(i, 'ip')) {
            log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch ip from ip ban records; statement: ${statement}`);
            return {
                success: false
            };
        }
        if (i.ip === ip) {
            log('warn', pathname, request, 'Attempt from a banned IP address was blocked');
            return {
                success: true,
                banned: true
            };
        }	
    }
    return {
        success: true,
        banned: false,
    };
};

/**
 * Bans an IP address by adding them to the ipbans table in the database.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} ip The IP address of the user.
 * @param {Env} env
 * @returns {Response}
 */
const banIP = async (pathname, request, ip, env) => {
    const currentDate = new Date().toISOString();
    const statement = 'INSERT INTO ipbans (ip, date_banned) VALUES (?, ?);';

    try {
        const insertion = env.blitz.prepare(statement).bind(ip, currentDate);
        await insertion.run();
        log('info', pathname, request, `Successfully banned IP: ${ip}`);
        return buildResponse('You have been blocked from making further attempts.', 429, normalHeader);
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return buildResponse('There was an unexpected error.', 500, normalHeader);
    }
};

/**
 * Checks if the entered password matches the password on file for that user, performing intermediary hashing.
 * @param {string} username The user's username.
 * @param {string} enteredPassword The password to be checked against the database record.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ allow: boolean, response: Response | undefined }}
 */
const authenticate = async (username, enteredPassword, env, pathname, request) => {
    const statement = 'SELECT password_hash, password_salt FROM users WHERE username = ?';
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
        log('warn', pathname, request, `No results were found during password fetch when executing the statement: ${statement}`);
        return {
            allow: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const expectedFields = ['password_hash', 'password_salt'];

    for (let i of expectedFields) {
        if (!Object.hasOwn(result, i)) {
            log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch password data for user ${username}; statement: ${statement}`);
            return {
                allow: false,
                response: buildResponse('There was an unexpected error.', 500, normalHeader)
            };
        }
    }
    
    const trueHash = result['password_hash'];
    const trueSalt = Buffer.from(result['password_salt'], 'hex');

    const hashAttempt = hash(enteredPassword, trueSalt, 'pbkdf2').hash;
    const hashesMatch = compare(trueHash, hashAttempt);

    if (hashesMatch) {
        return {
            allow: true
        };
    }
    else {
        return {
            allow: false,
            response: buildResponse('Invalid username or password', 401, normalHeader)
        };
    }
};

/**
 * Updates the user's password in the database.
 * @param {string} userid The user ID associated with the account.
 * @param {Env} env
 * @param {string} newPassword The new password to be associated with the account.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} username The user's username.
 * @returns {{ success: boolean, response: Response }}
 */
const updatePassword = async (userid, env, newPassword, pathname, request, username) => {
    const checkSame = await authenticate(username, newPassword, env, pathname, request);
    if (checkSame.allow) {
        return {
            success: false,
            response: buildResponse('Your new password must not be the same as your old password.', 400, normalHeader)
        };
    }
    const hashAndSalt = hash(newPassword, undefined, 'pbkdf2');
    const statement = 'UPDATE users SET password_hash = ?, password_salt = ?, force_password_change = ? WHERE userid = ?';

    try {
        const query = env.blitz.prepare(statement).bind(hashAndSalt.hash, hashAndSalt.salt, 0, userid);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    log('info', pathname, request, `Password successfully updated for user ${userid}`);
    return {
        success: true,
        response: buildResponse('Successfully changed password.', 200, normalHeader)
    };
};

/**
 * Checks the permissions of a user, given their userid.
 * @param {string} userid The user's user id.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @returns {{ allow: boolean, response: Response | undefined }} Whether to allow the user to continue, and if not an appropriate Response.
 */
const checkPerms = async (userid, request, pathname, env) => {
	const statement = 'SELECT permissions FROM users WHERE userid = ?';
	try {
		const selection = env.blitz.prepare(statement).bind(userid);
		const results = await selection.first();

		if (!results || !results.permissions) {
			return {
				allow: false,
				response: buildResponse('There was an unexpected error.', 500, normalHeader)
			};
		}
		else {
			if (results.permissions === 'read-only') {
				return {
					allow: false,
					response: buildResponse('You do not have sufficient permissions.', 403, normalHeader)
				};
			}
			else if (results.permissions === 'full') {
				return {
					allow: true
				};
			}
			else throw new Error('Incorrect permission style.');
		}
	}
	catch (error) {
		log('error', pathname, request, `D1 query failed when attempting to fetch permissions with statement ${statement}`, error);
		return {
			allow: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
	}
};

module.exports = {
    convertBufferToString,
    hash,
    compare,
    handleIPBan,
    banIP,
    checkIPBanned,
    authenticate,
    updatePassword,
    checkPerms
};

const { buildResponse, log } = require('./http.js');
const normalHeader = 'application/json; charset=UTF-8';
const crypto = require('node:crypto');