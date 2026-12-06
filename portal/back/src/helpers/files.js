const normalHeader = 'application/json; charset=UTF-8';

/**
 * Fetches a file from R2, with built-in null-handling by sending a placeholder image.
 * @param {Request} request The Request object associated with it.
 * @param {string} pathname The API endpoint called by the client.
 * @param {Env} env
 * @param {string} filepath The location of the file in the R2 bucket.
 * @param {string} contentHeader The value of the 'Content-Type' HTTP header to be sent, varying based on the file type.
 * @param {string} disposition The filename to be sent within the 'Content-Disposition' header of a successful HTTP response.
 * @returns {{ success: boolean, response: Response }} Whether the fetch was successful, along with a Response with the data (or placeholder data) if it was, and a sample error Response if it wasn't.
 */
const fetchFromR2 = async (request, pathname, env, filepath, contentHeader, disposition) => {
    let file;

    try {
        file = await env.blitzr2.get(filepath);
    }
    catch (error) {
        log('error', pathname, request, `R2 query failed when attempting to fetch file at: ${filepath}`, error);
        return {
            success: false,
            response: buildResponse('There was an unexpected error.', 500, normalHeader)
        };
    }

    if (file === null) {
        log('warn', pathname, request, `File not found at path: ${filepath}; sending placeholder image`);

        const placeholderFetch = await fetchFromR2(request, pathname, env, `assets/profiles/placeholder.jpg`, 'image/jpeg');
        if (!placeholderFetch.success) {
            return {
                success: false,
                response: placeholderFetch.response
            };
        }
        else {
            return {
                success: true,
                response: placeholderFetch.response
            };
        }
    }
    else {
        let finalPayload;

        try {
            finalPayload = await file.blob();
        }
        catch (error) {
            log('error', pathname, request, `Failed to perform blob() method on file at: ${filepath}`, error);
            return {
                success: false,
                response: buildResponse('There was an unexpected error.', 500, normalHeader)
            };
        }

        return {
            success: true,
            response: buildResponse('File successfully fetched', 200, contentHeader, 'BLOB', finalPayload, `inline; filename=${disposition}`)
        };
    }
};

module.exports = {
    fetchFromR2
};

const { buildResponse, log } = require('./http.js');