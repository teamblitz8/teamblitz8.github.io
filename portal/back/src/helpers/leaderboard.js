const normalHeader = 'application/json; charset=UTF-8';

/**
 * Fetches the metadata of all cars from a database.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{success: boolean, response: Response | Array<Object>}} Whether the fetch succeeded, with an appropriate Response object based on whether it did or not, or an array of Objects with each car as its own Object in the array.
 */
const fetchAllCars = async (env, pathname, request) => {
	let response;
	let success = true;
	const maxIteration = await identifyMaxIteration(request, pathname, env, 'cars');
	if (!maxIteration.success) {
		response = maxIteration.response;
		success = false;
	}
	else {
		const cars = [];

		for (let i = 1; i <= maxIteration.response; i++) {
			const metadata = await pullCarMetaDataWithIterationNumber(i, env, pathname, request, false);
			if (!metadata.success) {
				return {
					success: false,
					response: metadata.response
				};
			}
			else {
				if (pathname === '/api/all-cars') cars.push({ format: `${metadata.data['car_name']} by ${metadata.data.creatorName} (Iteration #${metadata.data.iteration})`, iteration: metadata.data.iteration });
				else cars.push(metadata.data);
			}
		}

		if (pathname === '/api/all-cars' && success) response = buildResponse('Fetched successfully.', 200, normalHeader, { cars: cars });
		else response = cars;
	}
	return {
		success: success,
		response: response
	};
};

/**
 * Fetches the metadata of all wheels from a database.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{success: boolean, response: Response | Array<Object>}} Whether the fetch succeeded, with an appropriate Response object based on whether it did or not, or an array of Objects with each car as its own Object in the array.
 */
const fetchAllWheels = async (env, pathname, request) => {
	let response;
	let success = true;
	const maxIteration = await identifyMaxIteration(request, pathname, env, 'wheels');
	if (!maxIteration.success) {
		response = maxIteration.response;
		success = false;
	}
	else {
		const wheels = [];

		for (let i = 1; i <= maxIteration.response; i++) {
			const metadata = await pullWheelMetaDataWithIterationNumber(i, env, pathname, request, false);
			if (!metadata.success) {
				return {
					success: false,
					response: metadata.response
				};
			}
			else {
				if (pathname === '/api/all-wheels') wheels.push(`${metadata.data['wheel_name']} by ${metadata.data.creatorName} (Iteration #${metadata.data.iteration})`);
				else wheels.push(metadata.data);
			}
		}

		if (pathname === '/api/all-wheels' && success) response = buildResponse('Fetched successfully.', 200, normalHeader, { wheels: wheels });
		else response = wheels;
	}
	return {
		success: success,
		response: response
	};
};

/**
 * Fetches the metadata of all users.
 * @param {Env} env
 * @param {string} pathname The API endpoint called by the client.
 * @param {Request} request The Request object associated with it.
 * @returns {{success: boolean, response: Response | Array<Object>}} Whether the fetch succeeded, with an appropriate Response object based on whether it did or not, or an array of Objects with each user as its own Object in the array.
 */
const fetchAllUsers = async (env, pathname, request) => {
    let response;
    let success = true;

    const users = [];

    for (let i of ['cheese', 'yashhasnolife', 'ihatedeodorant67', 'unc', 'healthyballhair', 'mrtwose']) {
        const userFetch = await fetchUserDataFromUsername(request, pathname, env, i);
        if (!userFetch.success) {
            success = false;
            response = userFetch.response;
            break;
        }
        else users.push(userFetch.response);
    }

    if (success) response = users;

    return {
        success: success,
        response: response
    };
};

module.exports = {
    fetchAllCars,
    fetchAllWheels,
    fetchAllUsers
};

const { buildResponse } = require('./http.js');
const { identifyMaxIteration } = require('./iterations.js');
const { pullCarMetaDataWithIterationNumber } = require('./cars.js');
const { pullWheelMetaDataWithIterationNumber } = require('./wheels.js');
const { fetchUserDataFromUsername } = require('./users.js');