const normalHeader = 'application/json; charset=UTF-8';

/**
 * Finds the current maximum car or wheel iteration in the database.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {string} type Whether to find the maximum car, or the maximum wheel.
 * @returns {{ success: boolean, response: Response | number }} Whether the request succeeded, with the maximum iteration number if it did and a sample Error response if it didn't.
 */
const identifyMaxIteration = async (request, pathname, env, type) => {
    const statement = `SELECT max(iteration) as max_iteration FROM ${type}`;
    let selection;
    try {
        selection = await env.blitz.prepare(statement).first();
    }
    catch (error) {
        log('error', pathname, request, `D1 query failed when attempting to execute the statement: ${statement}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (selection === null) {
        log('warn', pathname, request, `Maximum iteration could not be found when executing the statement: ${statement}; expected an integer, received null`);
        return {
            success: false,
            response: buildResponse('There was an unexpected error', 500, normalHeader)
        };
    }
    else {
        return {
            success: true,
            response: selection['max_iteration']
        };
    }
};

module.exports = {
    identifyMaxIteration
};

const { buildResponse, log } = require('./http.js');