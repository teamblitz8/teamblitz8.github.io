const { buildResponse, log } = require('./http.js');
const normalHeader = 'application/json; charset=UTF-8';
const { fetchUserDataFromUserID } = require('./users.js');
const { fetchFromR2 } = require('./files.js');

/**
 * Fetches the metadata of a set of wheels via its iteration number.
 * @param {number} iterationNumber The iteration number of the wheels.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ success: boolean, response: Response | undefined, data: { wheelid: string, creatorid: string, wheel_name: string, factor_of_safety: number, moment_of_inertia: number, iteration: number, features: string, additional_notes: string, creatorName: string, creatorUsername: string, date_created: ISODateString } | undefined }} Whether or not the fetch succeeded, with a JavaScript Object of all the wheels' metadata if it did, and a sample error Response if it didn't.
 */
const pullWheelMetaDataWithIterationNumber = async (iterationNumber, env, pathname, request) => {
	let data;
	let response;
	let success = true;

	try {
		const wheelStatement = 'SELECT * FROM wheels WHERE iteration = ?';
		const expectedWheelFields = ['wheelid', 'creatorid', 'wheel_name', 'factor_of_safety', 'moment_of_inertia', 'iteration', 'features', 'additional_notes', 'date_created'];
		try {
			const query = env.blitz.prepare(wheelStatement).bind(iterationNumber);
			data = await query.first();
		}
		catch (error) {
			log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${wheelStatement}`, error);
			success = false;
			response = buildResponse('There was an unexpected error.', 500, normalHeader);
			throw new Error('', { cause: error });
		}

		if (!data) {
			log('warn', pathname, request, `D1 query returned no data when attempting to fetch metadata for iteration ${iterationNumber}; statement: ${wheelStatement}`);
			success = false;
			response = buildResponse('There was an unexpected error.', 400, normalHeader);
			throw new Error();
		}

		for (let i of expectedWheelFields) {
			if (!Object.hasOwn(data, i)) {
				log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch metadata for iteration ${iterationNumber}; statement: ${wheelStatement}`);
				response = buildResponse('There was an unexpected error.', 500, normalHeader);
				success = false;
				throw new Error();
			}
		}

		const creatorData = await fetchUserDataFromUserID(request, pathname, env, data.creatorid);
		if (!creatorData.success) {
			success = false;
			response = creatorData.response;
			throw new Error();
		}

		data.creatorName = creatorData.response.name;
		data.creatorUsername = creatorData.response.username;
		data.features = data.features.split('[BRK;]');
		
		throw new Error();
	}
	catch {
		return {
			success: success,
			response: response,
			data: data
		};
	}
};

/**
 * Fetches the metadata of a set of wheels via its `wheelid`.
 * @param {number} wheelid The wheels' wheel ID.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ success: boolean, response: Response | undefined, data: { wheelid: string, creatorid: string, wheel_name: string, factor_of_safety: number, moment_of_inertia: number, iteration: number, features: string, additional_notes: string, creatorName: string, creatorUsername: string, date_created: ISODateString } | undefined }} Whether or not the fetch succeeded, with a JavaScript Object of all the wheels' metadata if it did, and a sample error Response if it didn't.
 */
const pullWheelMetaDataWithWheelID = async (wheelid, env, pathname, request) => {
    let data;
    let response;
    let success = true;

    try {
        const wheelStatement = 'SELECT * FROM wheels WHERE wheelid = ?';
        const expectedWheelFields = ['wheelid', 'creatorid', 'wheel_name', 'factor_of_safety', 'moment_of_inertia', 'iteration', 'features', 'additional_notes', 'date_created'];
        try {
            const query = env.blitz.prepare(wheelStatement).bind(wheelid);
            data = await query.first();
        }
        catch (error) {
            log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${wheelStatement}`, error);
            success = false;
            response = buildResponse('There was an unexpected error.', 500, normalHeader);
            throw new Error('', { cause: error });
        }

        if (!data) {
            log('warn', pathname, request, `D1 query returned no data when attempting to fetch metadata for wheel id ${wheelid}; statement: ${wheelStatement}`);
            success = false;
            response = buildResponse('There was an unexpected error.', 400, normalHeader);
            throw new Error();
        }

        for (let i of expectedWheelFields) {
            if (!Object.hasOwn(data, i)) {
                log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch metadata for wheel id ${wheelid}; statement: ${wheelStatement}`);
                response = buildResponse('There was an unexpected error.', 500, normalHeader);
                success = false;
                throw new Error();
            }
        }

        const creatorData = await fetchUserDataFromUserID(request, pathname, env, data.creatorid);
        if (!creatorData.success) {
            success = false;
            response = creatorData.response;
            throw new Error();
        }

        data.creatorName = creatorData.response.name;
        data.creatorUsername = creatorData.response.username;
        data.features = data.features.split('[BRK;]');
        
        throw new Error();
    }
    catch {
        return {
            success: success,
            response: response,
            data: data
        };
    }
};

/**
 * An Array with every metadata field required each corresponding to the wheel.
 * @typedef {[wheelid: string, wheel_name: string, creatorid: string, factor_of_safety: string, moment_of_inertia: string, iteration: number, features: string, additional_notes: string, date_created: ISODateString]} wheelArray
 */

/**
 * Uploads a new wheel's metadata into the database.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {wheelArray} wheelArray An Array with every metadata field required each corresponding to the wheels.
 * @returns { success: boolean, response: Response } Whether the upload was successful and the appropriate Response for it.
 */
const uploadWheelMetadata = async (request, pathname, env, wheelArray) => {
    const statement = 'INSERT INTO wheels (wheelid, wheel_name, creatorid, factor_of_safety, moment_of_inertia, iteration, features, additional_notes, date_created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
    const iterationUpdateStatement = 'UPDATE users SET wheel_iterations = wheel_iterations + 1 WHERE userid = ?';

    try {
        const query = env.blitz.prepare(statement).bind(...wheelArray);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const query = env.blitz.prepare(iterationUpdateStatement).bind(wheelArray[2]);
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
        response: buildResponse('Upload successful.', 200, normalHeader, { wheelid: wheelArray[0] })
    };
};

/**
 * Edits a wheel's metadata in the database.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {wheelArray} wheelArray An Array with every metadata field required each corresponding to the wheel.
 * @returns { success: boolean, response: Response } Whether the edit was successful and the appropriate Response for it.
 */
const editWheelMetadata = async (request, pathname, env, wheelArray) => {
	const statement = 'UPDATE wheels SET wheelid = ?, wheel_name = ?, creatorid = ?, factor_of_safety = ?, moment_of_inertia = ?, iteration = ?, features = ?, additional_notes = ?, date_created = ? WHERE wheelid = ?';

	try {
		const query = env.blitz.prepare(statement).bind(...wheelArray, wheelArray[0]);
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
		response: buildResponse('Edit successful.', 200, normalHeader, { wheelid: wheelArray[0] })
	};
};

/**
 * Fetches an FEA or preview file for a wheel via its iteration number.
 * @param {number} iterationNumber The car's iteration number.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ success: boolean, response: Response}} Whether the fetch succeeded, with the binary blob in a Response if it did, and a sample error Response if it didn't.
 */
const pullWheelFile = async (iterationNumber, env, pathname, request) => {
	const wheelid = await pullWheelMetaDataWithIterationNumber(iterationNumber, env, pathname, request);
	if (!wheelid.success) {
		return {
			success: false,
			response: wheelid.response
		};
	}
	
	let potentialFiles;
	try {
		potentialFiles = await env.blitzr2.list({ prefix: `assets/${pathname.split('/').at(-1)}/${wheelid.data.wheelid}` });
	}
	catch (error) {
		log('error', pathname, request, `R2 query failed when attempting to fetch list of wheel files for iteration ${iterationNumber}`, error);
		return {
			success: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
	}

	if (potentialFiles.objects.length === 0) {
		log('warn', pathname, request, `No wheel files were found for iteration ${iterationNumber}.`);
		return {
			success: false,
			response: buildResponse('Wheel file not found.', 404, normalHeader)
		};
	}

    const fileName = potentialFiles.objects[0].key;
    let header;
    switch (fileName.split('.')[1]) {
        case 'png':
            header = 'image/png';
            break;
        case 'glb':
            header = 'model/gltf-binary';
            break;
        default:
            header = 'application/octet-stream';
    }

	const fetch = await fetchFromR2(request, pathname, env, potentialFiles.objects[0].key, header, fileName);
	if (!fetch.success) {
		return {
			success: false,
			response: fetch.response,
		};
	}
	else {
		return {
			success: true,
			response: fetch.response,
		};
	}
};

/**
 * Uploads a new file corresponding to a specific wheel, with built-in security to ensure another user cannot edit the wheel of another user.
 * @param {string} wheelid The wheel ID of the wheel.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {'png' | 'glb' | 'f3d' | 'f3z'} type The type of file it is.
 * @param {Blob} file The file blob to be uploaded.
 * @param {string} userid The user ID of the user attempting to upload this wheel file.
 * @returns {Response} The appropriate Response object based on whether the upload was successful or not.
 */
const uploadWheelFile = async (wheelid, env, pathname, request, type, file, userid) => {
	const wheelData = await pullWheelMetaDataWithWheelID(wheelid, env, pathname, request);
	if (!wheelData.success) return wheelData.response;
	else {
		if (wheelData.data.creatorid === userid) {
			try {
				const object = await env.blitzr2.put(`assets/${pathname.split('/').at(-1)}/${wheelid}.${type.toLowerCase()}`, file);
				if (object === null) throw new Error('There was no error stack provided; object returned was null - the file already exists.');
				return buildResponse('File upload successful.', 200, normalHeader, { wheelid: wheelid });
			}
			catch (error) {
				log('error', pathname, request, `R2 query failed when attempting to upload wheel file of type ${type} with wheel id ${wheelid}`, error);
				return buildResponse('There was an unexpected error.', 500, normalHeader);
			}
		}
		else return buildResponse('You must be logged in to view this page.', 401, normalHeader);
	}
};

/**
 * Deletes a wheel from the database and its related files in R2.
 * @param {string} wheelid The ID of the wheel.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @returns { success: boolean, response: Response } Whether the deletion was successful and the appropriate Response for it.
 */
const deleteWheel = async (wheelid, creatorUsername, request, pathname, env) => {
    const selectionStatement = 'SELECT iteration FROM wheels WHERE wheelid = ?';
    let oldInfo;
    try {
        const query = env.blitz.prepare(selectionStatement).bind(wheelid);
        oldInfo = await query.first();
        if (oldInfo === null) throw new Error(`No record available for wheel id ${wheelid}!`);
        if (!oldInfo.iteration) throw new Error(`No iteration available for wheel id ${wheelid}!`);
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${selectionStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const deletionStatement = 'DELETE FROM wheels WHERE wheelid = ?';
    try {
        const query = env.blitz.prepare(deletionStatement).bind(wheelid);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${deletionStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const decrementSubsequentIterationsStatement = 'UPDATE wheels SET iteration = iteration - 1 WHERE iteration > ?';
    try {
        const query = env.blitz.prepare(decrementSubsequentIterationsStatement).bind(oldInfo.iteration);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${decrementSubsequentIterationsStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const decrementCreatorIterationsStatement = 'UPDATE users SET wheel_iterations = wheel_iterations - 1 WHERE username = ?';
    try {
        const query = env.blitz.prepare(decrementCreatorIterationsStatement).bind(creatorUsername);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${decrementCreatorIterationsStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    let previewKey;

    try {
        const fetch = await env.blitzr2.list({ prefix: `assets/previews/${wheelid}` });
        if (fetch.objects.length === 0) throw new Error(`No preview files were found for the wheel ${wheelid}`);
        previewKey = fetch.objects[0].key;
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to fetch list of preview files for wheel ID ${wheelid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(previewKey);
        if (!deletion) throw new Error(`No preview files were found for the wheel ${wheelid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete preview file for wheel ID ${wheelid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    let f3dKey;

    try {
        const fetch = await env.blitzr2.list({ prefix: `assets/f3d/${wheelid}` });
        if (fetch.objects.length === 0) throw new Error(`No fusion files were found for the wheel ${wheelid}`);
        f3dKey = fetch.objects[0].key;
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to fetch list of fusion files for wheel ID ${wheelid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(f3dKey);
        if (!deletion) throw new Error(`No f3d files were found for the wheel ${wheelid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete fusion file for wheel ID ${wheelid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(`assets/fea/${wheelid}.png`);
        if (!deletion) throw new Error(`No FEA files were found for the wheel ${wheelid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete FEA file for wheel ID ${wheelid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    return {
        success: true,
        response: buildResponse('Deleted wheel successfully.', 200, normalHeader)
    };
};

module.exports = {
    pullWheelMetaDataWithIterationNumber,
    pullWheelMetaDataWithWheelID,
    uploadWheelMetadata,
    editWheelMetadata,
    pullWheelFile,
    uploadWheelFile,
    deleteWheel
};