const { convertBufferToString, hash, compare, handleIPBan, checkIPBanned, banIP, authenticate, updatePassword, checkPerms } = require('./helpers/auth.js');
const { buildResponse, log, checkRequest, parseCookies, processResponse } = require('./helpers/http.js');
const { parseRequestJSON, parseRequestBlob, validateInputs, checkFileMagicBytes, cleanHTML } = require('./helpers/validation.js');
const { checkUsername, updateLastLogin, checkIfActive, fetchUserData, fetchCurrentSessions } = require('./helpers/users.js');
const { addNewSessionToken, checkSessionToken, checkSession, deleteSessionTokenFromSessionToken, deleteSessionTokenFromTokenID, deleteAllSessionTokens, updateLastAccessed } = require('./helpers/sessions.js');
const { fetchFromR2 } = require('./helpers/files.js');
const { fetchCarMetadata, uploadCarMetadata, editCarMetadata, pullCarFile, uploadCarFile, deleteCar } = require('./helpers/cars.js');
const { pullWheelMetaDataWithIterationNumber, pullWheelMetaDataWithWheelID, uploadWheelMetadata, editWheelMetadata, pullWheelFile, uploadWheelFile, deleteWheel } = require('./helpers/wheels.js');
const { identifyMaxIteration } = require('./helpers/iterations.js');
const { fetchAllCars, fetchAllWheels, fetchAllUsers } = require('./helpers/leaderboard.js');

module.exports = {
    convertBufferToString,
    hash,
    compare,
    addNewSessionToken,
    checkIfActive,
    authenticate,
    checkUsername,
    banIP,
    checkIPBanned,
    updateLastLogin,
    handleIPBan,
    validateInputs,
    parseRequestJSON,
    checkRequest,
    checkSessionToken,
    parseCookies,
    checkSession,
    buildResponse,
    log,
    fetchFromR2,
    fetchUserData,
    fetchCarMetadata,
    uploadCarMetadata,
    identifyMaxIteration,
    pullCarFile,
    parseRequestBlob,
    uploadCarFile,
    deleteSessionTokenFromSessionToken,
	deleteSessionTokenFromTokenID,
    deleteAllSessionTokens,
	updatePassword,
	checkFileMagicBytes,
	fetchAllCars,
	fetchCurrentSessions,
	fetchAllUsers,
	editCarMetadata,
	deleteCar,
	checkPerms,
	pullWheelMetaDataWithIterationNumber,
	uploadWheelMetadata,
	pullWheelMetaDataWithWheelID,
	editWheelMetadata,
	processResponse,
	pullWheelFile,
	uploadWheelFile,
	fetchAllWheels,
	deleteWheel,
    cleanHTML,
    updateLastAccessed
};