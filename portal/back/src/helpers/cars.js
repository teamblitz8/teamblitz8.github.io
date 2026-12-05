const { buildResponse, log } = require('./http.js');
const { fetchUserDataFromUserID } = require('./users.js');
const { fetchFromR2 } = require('./files.js');
const normalHeader = 'application/json; charset=UTF-8';

/**
 * Fetches the metadata of a car via its iteration number.
 * @param {number} iterationNumber The iteration number of the car.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {boolean} findDerivations Whether or not to repeat this process for the derived car of this car.
 * @returns {{ success: boolean, response: Response | undefined, data: { creatorid: string, scrutineerid: string, carid: string, derived_carid: string, car_name: string, iteration: number, date_created: ISODateString, frontal_area: number, drag_coefficient: number, drag_force: number, changelog: Array<string>, additional_notes: string, creatorName: string, creatorUsername: string, scrutineerName: string, derivedCarName: string, derivedCarIteration: number, legal: number } | undefined }} Whether or not the fetch succeeded, with a JavaScript Object of all the car's metadata if it did, and a sample error Response if it didn't.
 */
const pullCarMetaDataWithIterationNumber = async (iterationNumber, env, pathname, request, findDerivations) => {
	let data;
	let response;
	let success = true;

	try {
		const carStatement = 'SELECT creatorid, scrutineerid, carid, derived_carid, car_name, iteration, date_created, frontal_area, drag_coefficient, drag_force, changelog, additional_notes, legal FROM cars WHERE iteration = ?';
		const expectedCarFields = ['creatorid', 'scrutineerid', 'carid', 'derived_carid', 'car_name', 'iteration', 'date_created', 'frontal_area', 'drag_coefficient', 'drag_force', 'changelog', 'additional_notes', 'legal'];
		try {
			const query = env.blitz.prepare(carStatement).bind(iterationNumber);
			data = await query.first();
		}
		catch (error) {
			log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${carStatement}`, error);
			success = false;
			response = buildResponse('There was an unexpected error.', 500, normalHeader);
			throw new Error('', { cause: error });
		}

		if (!data) {
			log('warn', pathname, request, `D1 query returned no data when attempting to fetch metadata for iteration ${iterationNumber}; statement: ${carStatement}`);
			success = false;
			response = buildResponse('There was an unexpected error.', 400, normalHeader);
			throw new Error();
		}

		for (let i of expectedCarFields) {
			if (!Object.hasOwn(data, i)) {
				log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch metadata for iteration ${iterationNumber}; statement: ${carStatement}`);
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
		const scrutineerData = await fetchUserDataFromUserID(request, pathname, env, data.scrutineerid);
		if (!scrutineerData.success) {
			success = false;
			response = scrutineerData.response;
			throw new Error();
		}

		data.creatorName = creatorData.response.name;
		data.creatorUsername = creatorData.response.username;
		data.scrutineerName = scrutineerData.response.name;
		data.scrutineerUsername = scrutineerData.response.username;
		data.changelog = data.changelog.split('[BRK;]');

		if ((data['derived_carid'] !== null) && (findDerivations)) {
			const derivedCar = await pullCarMetaDataWithCarID(data['derived_carid'], env, pathname, request, false);
			if (!derivedCar.success) {
				log('warn', pathname, request, `Fetching car metadata for derived car id ${data['derived_carid']} failed; see earlier error messages for more information`);
				success = false;
				response = derivedCar.response;
				throw new Error();
			}

			data.derivedCarName = derivedCar.data['car_name'];
			data.derivedCarIteration = derivedCar.data.iteration;
		}
		else {
			data.derivedCarName = '67';
			data.derivedCarIteration = '67';
		}
		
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
 * Fetches the metadata of a car via its car ID.
 * @param {number} carid The car ID of the car.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {boolean} findDerivations Whether or not to repeat this process for the derived car of this car.
 * @returns {{ success: boolean, response: Response | undefined, data: { creatorid: string, scrutineerid: string, carid: string, derived_carid: string, car_name: string, iteration: number, date_created: ISODateString, frontal_area: number, drag_coefficient: number, drag_force: number, changelog: Array<string>, additional_notes: string, creatorName: string, creatorUsername: string, scrutineerName: string, derivedCarName: string, derivedCarIteration: number, legal: number } | undefined }} Whether or not the fetch succeeded, with a JavaScript Object of all the car's metadata if it did, and a sample error Response if it didn't.
 */
const pullCarMetaDataWithCarID = async (carid, env, pathname, request, findDerivations) => {
	let data;
	let response;
	let success = true;

	try {
		const carStatement = 'SELECT creatorid, scrutineerid, carid, derived_carid, car_name, iteration, date_created, frontal_area, drag_coefficient, drag_force, changelog, additional_notes, legal FROM cars WHERE carid = ?';
		const expectedCarFields = ['creatorid', 'scrutineerid', 'carid', 'derived_carid', 'car_name', 'iteration', 'date_created', 'frontal_area', 'drag_coefficient', 'drag_force', 'changelog', 'additional_notes', 'legal'];
		try {
			const query = env.blitz.prepare(carStatement).bind(carid);
			data = await query.first();
		}
		catch (error) {
			log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${carStatement}`, error);
			success = false;
			response = buildResponse('There was an unexpected error.', 500, normalHeader);
			throw new Error('', { cause: error });
		}

		if (!data) {
			log('warn', pathname, request, `D1 query returned no data when attempting to fetch metadata for car id ${carid}; statement: ${carStatement}`);
			success = false;
			response = buildResponse('There was an unexpected error.', 500, normalHeader);
			throw new Error();
		}

		for (let i of expectedCarFields) {
			if (!Object.hasOwn(data, i)) {
				log('warn', pathname, request, `D1 query returned malformed data when attempting to fetch metadata for car id ${carid}; statement: ${carStatement}`);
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
		const scrutineerData = await fetchUserDataFromUserID(request, pathname, env, data.scrutineerid);
		if (!scrutineerData.success) {
			success = false;
			response = scrutineerData.response;
			throw new Error();
		}

		data.creatorName = creatorData.response.name;
		data.creatorUsername = creatorData.response.username;
		data.scrutineerName = scrutineerData.response.name;
		data.scrutineerUsername = scrutineerData.response.username;
		data.changelog = data.changelog.split('[BRK;]');

		if ((data['derived_carid'] !== null) && (findDerivations)) {
			const derivedCar = await pullCarMetaDataWithCarID(data['derived_carid'], env, pathname, request, false);
			if (!derivedCar.success) {
				log('warn', pathname, request, `Fetching car metadata for derived car id ${data['derived_carid']} failed; see earlier error messages for more information`);
				success = false;
				response = derivedCar.response;
				throw new Error();
			}

			data.derivedCarName = derivedCar.data['car_name'];
			data.derivedCarIteration = derivedCar.data.iteration;
		}
		else {
			data.derivedCarName = '67';
			data.derivedCarIteration = '67';
		}
		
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
 * An Array with every metadata field required each corresponding to the car.
 * @typedef {[creatorid: string, scrutineerid: string, carid: string, derived_carid: string, car_name: string, iteration: number, date_created: ISODateString, frontal_area: number, drag_coefficient: number, drag_force: number, changelog: string, additional_notes: string]} carArray
 */

/**
 * Uploads a new car's metadata into the database.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {carArray} carArray An Array with every metadata field required each corresponding to the car.
 * @returns { success: boolean, response: Response } Whether the upload was successful and the appropriate Response for it.
 */
const uploadCarMetadata = async (request, pathname, env, carArray) => {
    const statement = 'INSERT INTO cars (creatorid, scrutineerid, carid, derived_carid, car_name, iteration, date_created, frontal_area, drag_coefficient, drag_force, changelog, additional_notes, legal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
    const iterationUpdateStatement = 'UPDATE users SET iterations = iterations + 1 WHERE userid = ?';
    const scrutineerUpdateStatement = 'UPDATE users SET scrutineers = scrutineers + 1 WHERE userid = ?';

    try {
        const query = env.blitz.prepare(statement).bind(...carArray);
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
        const query = env.blitz.prepare(iterationUpdateStatement).bind(carArray[0]);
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
        const query = env.blitz.prepare(scrutineerUpdateStatement).bind(carArray[1]);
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
        response: buildResponse('Upload successful.', 200, normalHeader, { carid: carArray[2] })
    };
};

/**
 * Edits a car's metadata in the database.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {carArray} carArray An Array with every metadata field required each corresponding to the car.
 * @param {{ creatorid: string, scrutineerid: string, carid: string, derived_carid: string, car_name: string, iteration: number, date_created: ISODateString, frontal_area: number, drag_coefficient: number, drag_force: number, changelog: Array<string>, additional_notes: string, creatorName: string, creatorUsername: string, scrutineerName: string, derivedCarName: string, derivedCarIteration: number }} originalCar A JavaScript Object with all fields of the original car.
 * @returns { success: boolean, response: Response } Whether the edit was successful and the appropriate Response for it.
 */
const editCarMetadata = async (request, pathname, env, carArray, originalCar) => {
    const statement = 'UPDATE cars SET creatorid = ?, scrutineerid = ?, carid = ?, derived_carid = ?, car_name = ?, iteration = ?, date_created = ?, frontal_area = ?, drag_coefficient = ?, drag_force = ?, changelog = ?, additional_notes = ?, legal = ? WHERE carid = ?';
    const scrutineerUpdateStatement = 'UPDATE users SET scrutineers = scrutineers + 1 WHERE userid = ?';

    try {
        const query = env.blitz.prepare(statement).bind(...carArray, carArray[2]);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (originalCar.scrutineerid !== carArray[1]) {
        try {
            const query = env.blitz.prepare(scrutineerUpdateStatement).bind(carArray[1]);
            await query.run();
        }
        catch (error) {
            log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${scrutineerUpdateStatement}`, error);
            return {
                success: false,
                response: buildResponse('There was an unexpected error.', 500, normalHeader)
            };
        }

        const decrementScrutineerStatement = 'UPDATE users SET scrutineers = scrutineers - 1 WHERE userid = ?';

        try {
            const query = env.blitz.prepare(decrementScrutineerStatement).bind(originalCar.scrutineerid);
            await query.run();
        }
        catch (error) {
            log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${decrementScrutineerStatement}`, error);
            return {
                success: false,
                response: buildResponse('There was an unexpected error.', 500, normalHeader)
            };
        }
    }
    return {
        success: true,
        response: buildResponse('Edit successful.', 200, normalHeader, { carid: carArray[2] })
    };
};

/**
 * Fetches a file for a car via its iteration number using the API pathname to identify the type of file required.
 * @param {number} iterationNumber The car's iteration number.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{ success: boolean, response: Response}} Whether the fetch succeeded, with the binary blob in a Response if it did, and a sample error Response if it didn't.
 */
const pullCarFile = async (iterationNumber, env, pathname, request) => {
	const carid = await pullCarMetaDataWithIterationNumber(iterationNumber, env, pathname, request, false);
	if (!carid.success) {
		return {
			success: false,
			response: carid.response
		};
	}
	
	let potentialFiles;
	try {
		potentialFiles = await env.blitzr2.list({ prefix: `assets/${pathname.split('/').at(-1)}/${carid.data.carid}` });
	}
	catch (error) {
		log('error', pathname, request, `R2 query failed when attempting to fetch list of car model files for iteration ${iterationNumber}`, error);
		return {
			success: false,
			response: buildResponse('There was an unexpected error.', 500, normalHeader)
		};
	}

	if (potentialFiles.objects.length === 0) {
		log('warn', pathname, request, `No car model files were found for iteration ${iterationNumber}.`);
		return {
			success: false,
			response: buildResponse('Car model file not found.', 404, normalHeader)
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
 * Uploads a new file corresponding to a specific car, with built-in security to ensure another user cannot edit the car of another user.
 * @param {string} carid The car ID of the car.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @param {'png' | 'glb' | 'f3d' | 'f3z'} type The type of file it is.
 * @param {Blob} file The file blob to be uploaded.
 * @param {string} userid The user ID of the user attempting to upload this car file.
 * @returns {Response} The appropriate Response object based on whether the upload was successful or not.
 */
const uploadCarFile = async (carid, env, pathname, request, type, file, userid) => {
	const carData = await pullCarMetaDataWithCarID(carid, env, pathname, request, false);
	if (!carData.success) return carData.response;
	else {
		if (carData.data.creatorid === userid) {
			try {
				const object = await env.blitzr2.put(`assets/${pathname.split('/').at(-1)}/${carid}.${type.toLowerCase()}`, file);
				if (object === null) throw new Error('There was no error stack provided; object returned was null - the file already exists.');
				return buildResponse('File upload successful.', 200, normalHeader, { carid: carid });
			}
			catch (error) {
				log('error', pathname, request, `R2 query failed when attempting to upload car file of type ${type} with car id ${carid}`, error);
				return buildResponse('There was an unexpected error.', 500, normalHeader);
			}
		}
		else return buildResponse('You must be logged in to view this page.', 401, normalHeader);
	}
};

/**
 * Deletes a car from the database and its related files in R2.
 * @param {string} carid The ID of the car.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @returns { success: boolean, response: Response } Whether the deletion was successful and the appropriate Response for it.
 */
const deleteCar = async (carid, creatorUsername, request, pathname, env) => {
    const selectionStatement = 'SELECT scrutineerid, iteration FROM cars WHERE carid = ?';
    let oldInfo;
    try {
        const query = env.blitz.prepare(selectionStatement).bind(carid);
        oldInfo = await query.first();
        if (oldInfo === null) throw new Error(`No record available for car id ${carid}!`);
        if (!oldInfo.scrutineerid) throw new Error(`No scrutineerid available for car id ${carid}!`);
        if (!oldInfo.iteration) throw new Error(`No iteration available for car id ${carid}!`);
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${selectionStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const deletionStatement = 'DELETE FROM cars WHERE carid = ?';
    try {
        const query = env.blitz.prepare(deletionStatement).bind(carid);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${deletionStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    const decrementSubsequentIterationsStatement = 'UPDATE cars SET iteration = iteration - 1 WHERE iteration > ?';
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

    const decrementCreatorIterationsStatement = 'UPDATE users SET iterations = iterations - 1 WHERE username = ?';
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

    const decrementScrutineerIterationsStatement = 'UPDATE cars SET scrutineers = scrutineers - 1 WHERE userid = ?';
    try {
        const query = env.blitz.prepare(decrementScrutineerIterationsStatement).bind(oldInfo.scrutineerid);
        await query.run();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${decrementScrutineerIterationsStatement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    let f3dKey;
    let previewKey;

    try {
        const fetch = await env.blitzr2.list({ prefix: `assets/f3d/${carid}` });
        if (fetch.objects.length === 0) throw new Error(`No fusion files were found for the car ${carid}`);
        f3dKey = fetch.objects[0].key;
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to fetch list of car model files for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const fetch = await env.blitzr2.list({ prefix: `assets/previews/${carid}` });
        if (fetch.objects.length === 0) throw new Error(`No preview files were found for the car ${carid}`);
        previewKey = fetch.objects[0].key;
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to fetch list of preview files for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(f3dKey);
        if (!deletion) throw new Error(`No Fusion files were found for the car ${carid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete Fusion file for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(previewKey);
        if (!deletion) throw new Error(`No preview files were found for the car ${carid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete preview file for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(`assets/iso/${carid}`);
        if (!deletion) throw new Error(`No iso files were found for the car ${carid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete iso file for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    try {
        const deletion = await env.blitzr2.delete(`assets/planes/${carid}`);
        if (!deletion) throw new Error(`No planes files were found for the car ${carid} when trying to delete it`);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to delete planes file for car ID ${carid}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    return {
        success: true,
        response: buildResponse('Deleted car successfully.', 200, normalHeader)
    };
};

module.exports = {
    pullCarMetaDataWithIterationNumber,
    pullCarMetaDataWithCarID,
    uploadCarMetadata,
    editCarMetadata,
    pullCarFile,
    uploadCarFile,
    deleteCar
};