const normalHeader = 'application/json; charset=UTF-8';

/**
 * Parses JSON sent by a POST request into a JavaScript object, ensuring it is not malformed and is of expected structure.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {Array<string>} requiredFields An Array of the expected property values within the Object once parsed.
 * @returns {Promise<{ success: boolean, response: Response | undefined, json: Object | undefined }>}
 */
const parseRequestJSON = async (pathname, request, requiredFields) => {
	let json;
	let success = true;
	let response;

	try {
		try {
			json = await request.json();
		}
		catch (error) {
			log('warn', pathname, request, 'Malformed request body received; completely unparsable.', error);
			response = buildResponse('There was an unexpected error.', 400, normalHeader);
			success = false;
			throw new Error('', { cause: error });
		}

		if (json === null) {
			log('warn', pathname, request, 'Malformed request body received; request body is null.');
			response = buildResponse('There was an unexpected error.', 400, normalHeader);
			success = false;
			throw new Error();
		}

		if (Array.isArray(json)) {
			log('warn', pathname, request, 'Malformed request body received; request body is an array.');
			response = buildResponse('There was an unexpected error.', 400, normalHeader);
			success = false;
			throw new Error();
		}
		
		for (let i of requiredFields) {
			if (!Object.hasOwn(json, i)) {
				log('warn', pathname, request, 'Malformed request body received; completely unparsable.');
				response = buildResponse('There was an unexpected error.', 400, normalHeader);
				success = false;
				throw new Error();
			}
		}

		throw new Error();
	}
	catch {
		return {
			success: success,
			response: response,
			json: json
		};
	}
};

/**
 * Parses a Blob sent by a POST or PUT request, ensuring that it does not exceed a maximum size.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {number} maxSize The maximum size (in bytes) of the blob.
 * @returns {Promise<{ success: Boolean, response: Response | undefined, blob: Blob | undefined }>}
 */
const parseRequestBlob = async (pathname, request, maxSize) => {
    let blob;
    try {
        blob = await request.blob();
    }
    catch (error) {
        log('error', pathname, request, 'Failed to perform blob() method on request', error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 400, normalHeader)
        };
    }

    if ((blob.size === 0) || (blob.size > maxSize)) {
        log('info', pathname, request, `Attempt to upload file with size ${blob.size} bytes blocked; exceeded maximum limit of ${maxSize} bytes`);
        return {
            success: false,
            response: buildResponse(`File uploaded exceeds maximum size of `, 400, normalHeader)
        };
    }
    
    return {
        success: true,
        blob: blob
    };
};

/**
 * A JavaScript object which bundles the parameters required for a database check during input validation.
 * @typedef {Object} dbCheck
 * @property {string} statement The SQL statement to be executed on the database.
 * @property {Array<string>} [vars] The bindings to be made onto the statement, to prevent SQL injection attacks.
 * @property {string | number | boolean | date} exclusion The specific exception which the input must match exactly where an SQL query is not to be carried out.
 */

/**
 * A JavaScript object which lists all requirements the input value must satisfy during input validation.
 * @typedef {Object} requirements
 * @property {'string' | 'boolean' | 'number' | 'date'} dataType The expected data type of the input value.
 * @property {number} [minLength] The minimum length the input must be (strings only).
 * @property {number} [maxLength] The maximum length the input must be (strings only).
 * @property {number} [minValue] The minimum value of the input (numbers only).
 * @property {number} [maxValue] The maximum value of the input (numbers only).
 * @property {boolean} [integer] Whether the input provided must be an integer (numbers only).
 * @property {Array<string>} [specificValues] The specific values that the input value must satisfy at least one of.
 * @property {dbCheck} [dbCheck] If applicable, the details of a database check to be conducted during validation.
 * @property {boolean} [symbolsNotAllowed] If symbols are not allowed (strings only).
 */

/**
 * A JavaScript Object which bundles a raw input and the requirements it must satisfy during input validation.
 * @typedef {Object} inputData
 * @property {string} name The name of the input (so it can be identified within logs if an error occurs).
 * @property {string | number | boolean | Date} input The input itself.
 * @property {requirements} requirements A JavaScript object which lists all requirements the input value must satisfy during input validation.
 */

/**
 * Performs input validation on data organised in a JavaScript object.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {Array<inputData>} inputs An Array of inputs and their requirements organised within their own JavaScript objects.
 * @param {Env} env
 * @param {boolean} delay Whether or not to delay with a hashing attempt (for defense against timing attacks). If `true` is passed, the function's output is delayed. If `false` is passed, the function runs without delay.
 * @returns {{ success: boolean, response: Response | undefined }}
 */
const validateInputs = async (pathname, request, inputs, env, delay) => {
	let success = true;
	let errorMsg = '';
	for (let i of inputs) {
		if (i.input === null) {
			success = false;
			errorMsg = `${i.name} is null`;
			break;
		}
        if (i.requirements.dataType === 'date') {
            if (!(i.input instanceof Date)) {
                success = false;
                errorMsg = `${i.name} does not match expected data type; expected ${i.requirements.dataType}, received ${typeof i.input}`;
                break;
            }
        }
        else {
            if (typeof i.input !== i.requirements.dataType) {
                success = false;
                errorMsg = `${i.name} does not match expected data type; expected ${i.requirements.dataType}, received ${typeof i.input}`;
                break;
            }
        }

        if (i.requirements.dataType === 'number') {
            if (!Number.isFinite(i.input)) {
                success = false;
                errorMsg = `${i.name} is not a safe number; expected a finite number, received ${i.input}`;
                break;
            }
            if ((i.input > i.requirements.maxValue) || (i.input < i.requirements.minValue)) {
                success = false;
                errorMsg = `${i.name} does not match expected value; expected at least ${i.requirements.minValue} and at most ${i.requirements.maxValue}, received ${i.input}`;
                break;
            }
            if (i.requirements.integer) {
                if (!Number.isInteger(i.input)) {
                    success = false;
                    errorMsg = `${i.name} is not an integer; received ${i.input}`;
                    break;
                }
            }
        }
        else if (i.requirements.dataType === 'string') {
            if ((i.input.trim().length > i.requirements.maxLength) || (i.input.trim().length < i.requirements.minLength)) {
                success = false;
                errorMsg = `${i.name} does not match expected length; expected at least ${i.requirements.minLength} and at most ${i.requirements.maxLength}, received ${i.input.length}`;
                break;
            }
            if (i.requirements.specificValues) {
                if (!i.requirements.specificValues.includes(i.input.trim())) {
                    success = false;
                    errorMsg = `${i.name} does not match expected values; expected one of ${i.requirements.specificValues}, received ${i.input}`;
                }
            }
			if (i.requirements.symbolsNotAllowed) {
				if (!/^[\p{L} '’-]+$/u.test(i.input.trim())) {
					success = false;
					errorMsg = `${i.name} contains symbols; symbols are not allowed, received ${i.input}`;
				}
			}
        }
        else if (i.requirements.dataType === 'date') {
            if (Number.isNaN(i.input.getTime())) {
                success = false;
                errorMsg = `${i.name} is not a valid date; received ${i.input}`;
                break;
            }
            if ((i.input > i.requirements.maxValue) || (i.input < i.requirements.minValue)) {
                success = false;
                errorMsg = `${i.name} does not match expected value; expected at least ${i.requirements.minValue} and at most ${i.requirements.maxValue}, received ${i.input}`;
                break;
            }
        }

        if (i.requirements.dbCheck) {
            if (i.input !== i.requirements.dbCheck.exclusion) {
                let results;

                try {
                    const selection = env.blitz.prepare(i.requirements.dbCheck.statement).bind(...i.requirements.dbCheck.vars);
                    results = await selection.first();
                }
                catch (error) {
                    log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${i.requirements.dbCheck.statement}`, error);
                    return {
                        success: false,
                        response: buildResponse('There was an unexpected error.', 500, normalHeader)
                    };
                }
                
                if (!results) {
                    success = false;
                    errorMsg = `Derived car not found for iteration ${i.input}`;
                    break;
                }
            }
        }
	}

	if (!success) {
		if (delay) {
			await checkUsername('67', env, pathname, request);
		}
		log('warn', pathname, request, errorMsg);
		const response = buildResponse('There was an unexpected error.', 400, normalHeader);
		return {
			success: false,
			response: response
		};
	}
	else {
		return {
			success: true
		};
	}
};

/**
 * Checks whether a file has the correct magic bytes its expected extension.
 * @param {Blob} file The file blob to be checked.
 * @param {string} expectedExtension The expected file type for this file, as a file extension.
 * @returns {Promise<Boolean>} Whether the file is safe or not.
 */
const checkFileMagicBytes = async (file, expectedExtension) => {
	const bytes = file instanceof Uint8Array
		? file
		: new Uint8Array(await file.arrayBuffer());
	if (expectedExtension === 'f3d/f3z') {
		if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return true;
		else return false;
	}
	else if (expectedExtension === 'glb') {
		if (bytes[0] === 0x67 && bytes[1] === 0x6C && bytes[2] === 0x54 && bytes[3] === 0x46) return true;
		else return false;
	}
	else if (expectedExtension === 'png') {
		if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) return true;
		else return false;
	}
	else if (expectedExtension === 'glb/png') {
		if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) return true;
		else if (bytes[0] === 0x67 && bytes[1] === 0x6C && bytes[2] === 0x54 && bytes[3] === 0x46) return true;
		else return false;
	}
	else return false;
};

/**
 * Cleans a string so that it is safe to pass into DOM.
 * @param {string} content The content to be cleaned.
 * @returns {string} Content that has been cleaned and is save to pass into DOM.
 */
const cleanHTML = async (content) => {
    return String(content).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
};

module.exports = {
    parseRequestJSON,
    parseRequestBlob,
    validateInputs,
    checkFileMagicBytes,
    cleanHTML
};

const { buildResponse, log } = require('./http.js');
const { checkUsername } = require('./users.js');