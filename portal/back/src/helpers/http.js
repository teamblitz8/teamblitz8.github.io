const normalHeader = 'application/json; charset=UTF-8';

/**
 * Creates a timestamped HTTP response based on the HTTP status, message, and headers needed, with support for both JavaScript objects and binary blobs.
 * @param {string} message The message to be sent to the client.
 * @param {number} status The HTTP status code to be sent.
 * @param {string} contentType The value of the Content-Type header to be sent.
 * @param {object | string} object The JavaScript object to be sent, or an indication that a blob is to be sent.
 * @param {blob | undefined} blob The blob to be sent, if applicable.
 * @param {string | undefined} disposition The value of the Content-Disposition header to be sent, if a blob is to be sent.
 * @returns {Response} A Response object with the required parameters built.
 */
const buildResponse = (message, status, contentType, object, blob, disposition) => {
	let p;
	if (Array.isArray(object)) p = { array: object };
	else p = object;

    let finalObject = {...{ message: `${message} Timestamp: ${new Date().toISOString()}` }, ...p};
    if (object === 'BLOB') finalObject = blob;
    else finalObject = JSON.stringify(finalObject);

    return new Response(finalObject, {
        headers: {
            'Access-Control-Allow-Origin': 'https://teamblitz.pages.dev',
            'Content-Type': contentType,
			'Content-Disposition': disposition,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Vary': 'Origin',
            'Access-Control-Allow-Credentials': 'true',
			'Access-Control-Expose-Headers': 'Content-Disposition'
        },
        status: status
    });
};

/**
 * Logs something to the console, along with helpful information that may help with debugging.
 * @param {'error' | 'warn' | 'log'} type The log level - either `error`, `warn` or `log`.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {string} message The message to be sent along with the log.
 * @param {Error} [stack] The Error object if applicable.
 * @returns {void}
 */
const log = (type, pathname, request, message, stack) => {
    const errorStack = stack instanceof Error
        ? {
            name: stack.name,
            message: stack.message,
            stack: stack.stack
        }
        : stack;

    if (type === 'error') {
        console.error({
            timestamp: new Date().toISOString(),
            apiPath: pathname,
            message: message,
            originIP: request.headers.get('cf-connecting-ip'),
            originLocation: `${request.cf.city}, ${request.cf.country}`,
            errorStack: errorStack
        });
    }
    else if (type === 'warn') {
        console.warn({
            timestamp: new Date().toISOString(),
            apiPath: pathname,
            message: message,
            originIP: request.headers.get('cf-connecting-ip'),
            originLocation: `${request.cf.city}, ${request.cf.country}`
        });
    }
    else if (type === 'info') {
        console.log({
            timestamp: new Date().toISOString(),
            apiPath: pathname,
            message: message,
            originIP: request.headers.get('cf-connecting-ip'),
            originLocation: `${request.cf.city}, ${request.cf.country}`,
        });
    }
};

/**
 * Checks if the request is of the correct method and contains the correct Content-Type header.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {Array<'GET' | 'POST' | 'PUT' | 'HEAD' | 'OPTIONS' | 'QUERY' | 'DELETE' | 'CONNECT' | 'TRACE' | 'PATCH'>} expectedMethods An Array of the expected methods that are to be received by the endpoint.
 * @param {Array<string>} expectedContentHeaders An Array of the expected values of the Content-Type header on the request.
 * @returns {Promise<{ success: boolean, response: Response | undefined }>}
 */
const checkRequest = (pathname, request, expectedMethods, expectedContentHeaders) => {
    let response;
    let success = true;

    try {
        if (!expectedMethods.includes(request.method)) {
            log('warn', pathname, request, `Incorrect request method; expected ${expectedMethods}, received ${request.method}`);
            response = buildResponse('There was an unexpected error.', 405, normalHeader);
            success = false;
            throw new Error();
        }

        if (expectedContentHeaders) {
            const requestContentHeader = request.headers.get('Content-Type');
            if (requestContentHeader === null) {
                log('warn', pathname, request, 'No content header received.');
                response = buildResponse('There was an unexpected error.', 415, normalHeader);
                success = false;
                throw new Error();
            }

            const requestContentHeaders = requestContentHeader.split(';');
            if (!expectedContentHeaders.includes(requestContentHeaders[0].toLowerCase())) {
                log('warn', pathname, request, `Required content header not found; expected ${expectedContentHeaders}, received ${requestContentHeaders}`);
                response = buildResponse('There was an unexpected error.', 415, normalHeader);
                success = false;
                throw new Error();
            }
        }
        throw new Error();
    }
    catch {
        return {
            success: success,
            response: response
        };
    }
};

/**
 * Parses the cookie header into a comprehensible list.
 * @param {string} cookieHeader The cookie header sent by the client.
 * @returns {Array} An array of cookies.
 */
const parseCookies = (cookieHeader) => {
    const list = {};
    if (!cookieHeader) return list;

    cookieHeader.split(';').forEach((x) => {
        let [name, ...rest] = x.split('=');
        name = name?.trim();
        if (!name) return;
        const value = rest.join('=').trim();
        if (!value) return;
        list[name] = decodeURIComponent(value);
    });

    return list;
};

/**
 * Processes a HTTP response by parsing the JSON of a request body.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Response} response The Response object sent back by the host.
 * @returns {boolean | Object} Either `false` if the operation failed or a JavaScript object with all fields from the request body.
 */
const processResponse = async (request, pathname, response) => {
	let text;
	let value;

	try {
        if (response.headers.get('Content-Type') === null) throw new Error('Content-Type header is null');
        if (!response.headers.get('Content-Type').startsWith('application/json')) throw new Error('Content-Type header does not start with application/json');
        if (Number(response.headers.get('Content-Length')) > 25000000) throw new Error('Content-Length header exceeds 25MB');
        text = await response.json();
        if (text === null) throw new Error('No JSON found after parsing');
        if (typeof text !== 'object') throw new Error('Response body is not a JavaScript Object');
        if (Array.isArray(text)) throw new Error('Response body is an array');
        Object.keys(text).forEach(property => {
            if (text[property] === null && property !== 'derived_carid' && property !== 'additional_notes') throw new Error(`Response body returned null for property ${property}`);
            if (typeof text[property] === 'number') {
                if (text[property] > 1000000 || text[property] < 0) throw new Error('Response body has a numerical property that is either negative or exceeds 1 million');
            }
            else if (typeof text[property] === 'string') {
                if (text[property].length > 10000 || text[property].length === 0) throw new Error('Response body has a string property that exceeds 10000 characters or is an empty string.');
            }
            else if (Array.isArray(text[property])) {
                if (text[property].length > 100) throw new Error('Response body has an array property that exceeds 100 elements in length.');
                else {
                    for (let i of text[property]) {
                        if (typeof i === 'number') {
                            if (i > 1000000) throw new Error('Response body has an array property made up of numbers which exceed 1 million');
                        }
                        else if (typeof i === 'string') {
                            if (i.length > 10000 || i.length === 0) throw new Error('Response body has an array property made up of strings which exceed 10000 characters or are empty strings.');
                        }
                        else if (Array.isArray(i)) throw new Error('Response body contains nested arrays.');
                    }
                }
            }
        });
		value = text;
    }
    catch (error) {
		log('error', pathname, request, error.message, 'No stack available');
        return false;
    };

    return value;
};

module.exports = {
    buildResponse,
    log,
    checkRequest,
    parseCookies,
    processResponse
};