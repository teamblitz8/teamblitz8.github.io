const normalHeader = 'application/json; charset=UTF-8';
const { convertBufferToString, hash, compare, addNewSessionToken, checkIfActive, authenticate, checkUsername, banIP, checkIPBanned, updateLastLogin, handleIPBan, validateInputs, parseRequestJSON, checkRequest, log, buildResponse, checkSessionToken, parseCookies, checkSession, fetchUserDataFromUserID, fetchUserDataFromUsername, fetchFromR2, pullCarMetaDataWithIterationNumber, pullCarMetaDataWithCarID, identifyMaxIteration, uploadCarMetadata, pullCarFile, parseRequestBlob, uploadCarFile, deleteSessionTokenFromSessionToken, deleteSessionTokenFromTokenID, deleteAllSessionTokens, updatePassword, checkFileMagicBytes, fetchAllCars, fetchCurrentSessions, fetchAllUsers, editCarMetadata, deleteCar, checkPerms, pullWheelMetaDataWithIterationNumber, uploadWheelMetadata, pullWheelMetaDataWithWheelID, editWheelMetadata, processResponse, pullWheelFile, uploadWheelFile, fetchAllWheels, deleteWheel } = require('../helpers.js');

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);

		if (request.method === 'OPTIONS') {
			return new Response(null, { 
				status: 204,
				headers: {
					'Access-Control-Allow-Origin': 'https://teamblitz.pages.dev',
					'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type',
					'Access-Control-Allow-Credentials': 'true',
					'Access-Control-Max-Age': 600,
					'Vary': 'Origin'
				}
			});
		}

		try {
			if (url.pathname === '/api/auth') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/json'])
				if (!requestCheck.success) return requestCheck.response;

				const parseRequest = await parseRequestJSON(url.pathname, request, ['username', 'password', 'captcha']);
				if (!parseRequest.success) return parseRequest.response;

				const enteredUsername = parseRequest.json.username;
				const enteredPassword = parseRequest.json.password;
				const rememberMe = parseRequest.json.rememberMe;
				const captchaToken = parseRequest.json.captcha;
				const inputs = [{
					name: 'username',
					input: enteredUsername,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 25
					}
				}, {
					name: 'password',
					input: enteredPassword,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 128
					}
				}, {
					name: 'rememberMe',
					input: rememberMe,
					requirements: {
						dataType: 'boolean'
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
					body: JSON.stringify({
						event: {
							token: captchaToken,
							expectedAction: 'LOGIN',
							siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
							userAgent: request.headers.get('User-Agent'),
							userIpAddress: request.headers.get('cf-connecting-ip')
						}
					}),
					method: 'POST',
					headers: {
						'Content-Type': 'application/json; charset=UTF-8'
					}
				});
				const parsedResponse = await processResponse(request, url.pathname, response);
				if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
				else if (parsedResponse.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}
				
				const usernameExists = await checkUsername(enteredUsername, env, url.pathname, request);
				if (!usernameExists.allow) return usernameExists.response;

				const passwordCorrect = await authenticate(enteredUsername, enteredPassword, env, url.pathname, request);
				if (passwordCorrect.allow) {
					const active = await checkIfActive(enteredUsername, env, url.pathname, request);
					if (active.allow) {
						const sessionToken = crypto.randomUUID();

						const attempt = await addNewSessionToken(sessionToken, env, enteredUsername, url.pathname, request, rememberMe);
						if (attempt.success) return await updateLastLogin(url.pathname, request, env, enteredUsername, sessionToken, rememberMe);
						else return attempt.response;
					}
					else return active.response;
				}
				else return passwordCorrect.response;
			}

			else if (url.pathname === '/api/account') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const userid = sessionCheck.userid;
				const tokenid = sessionCheck.tokenid;
				let dataFetch = await fetchUserDataFromUserID(request, url.pathname, env, userid);
				if (!dataFetch.success) return dataFetch.response;

				if (dataFetch.response['force_password_change'] === 1) return buildResponse('Your password has expired. Please change your password.', 403, normalHeader);
				else {
					dataFetch.response.tokenid = tokenid;
					return buildResponse('Fetching user data..', 200, normalHeader, dataFetch.response);
				}
			}

			else if (url.pathname === '/api/profile') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const username = url.searchParams.get('username');
				const usernameInput = {
					name: 'username',
					input: username,
					requirements: {
						minLength: 3,
						maxLength: 25,
						dataType: 'string'
					}
				}
				const inputCheck = await validateInputs(url.pathname, request, [usernameInput], env);
				if (!inputCheck.success) return inputCheck.response;

				const userFetch = await fetchUserDataFromUsername(request, url.pathname, env, username);
				if (!userFetch.success) return userFetch.response;

				const finalFetch = await fetchFromR2(request, url.pathname, env, `assets/profiles/${userFetch.response.userid}.jpg`, 'image/jpeg');
				return finalFetch.response;
			}

			else if (url.pathname === '/api/dashboard/text') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const carData = await pullCarMetaDataWithIterationNumber(maxIteration.response, env, url.pathname, request, true);

						if (!carData.success) return carData.response;
						else return buildResponse('Fetched car data', 200, normalHeader, carData.data);
					}
					else {
						const carData = await pullCarMetaDataWithIterationNumber(iterationNumber, env, url.pathname, request, true);

						if (!carData.success) return carData.response;
						else return buildResponse('Fetched car data', 200, normalHeader, carData.data);
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/json']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const type = url.searchParams.get('type');
					const carid = url.searchParams.get('carid');
					let ogcar;
					if (type === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					else if (type === 'edit') {
						if (carid === null) return buildResponse('There was an unexpected error.', 400, normalHeader);

						ogcar = await pullCarMetaDataWithCarID(carid, env, url.pathname, request, false);
						if (!ogcar.success) return buildResponse('There was an unexpected error.', 400, normalHeader);
					}

					const parseRequest = await parseRequestJSON(url.pathname, request, ['carName', 'dateCreated', 'frontalArea', 'dragCoefficient', 'scrutineerer', 'derivedCar', 'changelog', 'addDetails', 'captcha', 'legal']);
					if (!parseRequest.success) return parseRequest.response;

					let data = parseRequest.json;
					data.dateCreated = new Date(data.dateCreated);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;

					const inputs = [{
						name: 'carName',
						input: data.carName,
						requirements: {
							dataType: 'string',
							minLength: 3,
							maxLength: 50,
						}
					}, {
						name: 'dateCreated',
						input: data.dateCreated,
						requirements: {
							dataType: 'date',
							minValue: new Date('2026-10-01'),
							maxValue: new Date('2028-01-01')
						}
					}, {
						name: 'frontalArea',
						input: data.frontalArea,
						requirements: {
							dataType: 'number',
							minValue: 1000,
							maxValue: 5000,
							integer: false
						}
					}, {
						name: 'dragCoefficient',
						input: data.dragCoefficient,
						requirements: {
							dataType: 'number',
							minValue: 0,
							maxValue: 2,
							integer: false
						}
					}, {
						name: 'scrutineerer',
						input: data.scrutineerer,
						requirements: {
							dataType: 'string',
							minLength: 4,
							maxLength: 6,
							specificValues: ['chen', 'yash', 'pranit', 'josh']
						}
					}, {
						name: 'changelog',
						input: data.changelog,
						requirements: {
							dataType: 'string',
							minLength: 10,
							maxLength: 1000
						}
					}, {
						name: 'addDetails',
						input: data.addDetails,
						requirements: {
							dataType: 'string',
							minLength: 0,
							maxLength: 1000,
						}
					}, {
						name: 'derivedCar',
						input: data.derivedCar,
						requirements: {
							dataType: 'number',
							integer: true,
							minValue: 0,
							maxValue: maxIteration.response,
							dbCheck: {
								statement: 'SELECT * FROM cars WHERE iteration = ?',
								vars: [data.derivedCar],
								exclusion: 0
							}
						}
					}, {
						name: 'legal',
						input: data.legal,
						requirements: {
							dataType: 'number',
							integer: true,
							minValue: 0,
							maxValue: 1
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
						body: JSON.stringify({
							event: {
								token: data.captcha,
								expectedAction: 'UPLOAD-CAR',
								siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
								userAgent: request.headers.get('User-Agent'),
								userIpAddress: request.headers.get('cf-connecting-ip')
							}
						}),
						method: 'POST',
						headers: {
							'Content-Type': 'application/json; charset=UTF-8'
						}
					});

					const parsedResponse = await processResponse(request, url.pathname, response);
					if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
					else if (parsedResponse.score < 0.7) {
						log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
						return buildResponse('CAPTCHA failed.', 401, normalHeader);
					}

					if (data.addDetails === '') data.addDetails = null;

					let derivedCarID = null;
					if (data.derivedCar !== 0) {
						const derivedCar = await pullCarMetaDataWithIterationNumber(data.derivedCar, env, url.pathname, request, false);
						if (!derivedCar.success) return derivedCar.response;
						else derivedCarID = derivedCar.data.carid;
					}

					const mapScrutineer = {
						chen: 'cheese',
						yash: 'yashhasnolife',
						josh: 'healthyballhair',
						pranit: 'ihatedeodorant67'
					}
					const scrutineer = await fetchUserDataFromUsername(request, url.pathname, env, mapScrutineer[data.scrutineerer]);
					if (!scrutineer.success) return scrutineer.response;

					if (type === 'new') {
						const carid = crypto.randomUUID();
						const carArray = [userid, scrutineer.response.userid, carid, derivedCarID, data.carName, maxIteration.response + 1, data.dateCreated.toISOString(), data.frontalArea, data.dragCoefficient, 0.5 * 1.196 * 225 * data.dragCoefficient * data.frontalArea / 1000000, data.changelog, data.addDetails, data.legal];
						const finalUpload = await uploadCarMetadata(request, url.pathname, env, carArray);
						return finalUpload.response;
					}
					else if (type === 'edit') {
						if (derivedCarID === carid) return buildResponse('There was an unexpected error.', 400, normalHeader);
						const carDetails = await pullCarMetaDataWithCarID(carid, env, url.pathname, request, false);
						if (!carDetails.success) return carDetails.response;
						
						if (carDetails.data.creatorid !== userid) return buildResponse('There was an unexpected error.', 403, normalHeader);
						const carArray = [userid, scrutineer.response.userid, carid, derivedCarID, data.carName, carDetails.data.iteration, data.dateCreated.toISOString(), data.frontalArea, data.dragCoefficient, 0.5 * 1.196 * 225 * data.dragCoefficient * data.frontalArea / 1000000, data.changelog, data.addDetails, data.legal];
						const finalUpload = await editCarMetadata(request, url.pathname, env, carArray, ogcar.data);
						return finalUpload.response;
					}
					else return buildResponse('There was an unexpected error.', 400, normalHeader);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/f3d') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullCarFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullCarFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/octet-stream']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 100000000);
					if (!parseRequest.success) return parseRequest.response;

					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;

					const carid = url.searchParams.get('carid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'carid',
						input: carid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM cars WHERE carid = ?',
								vars: [carid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['f3d', 'f3z']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'f3d/f3z');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					return await uploadCarFile(carid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/previews') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST', 'GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullCarFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullCarFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['model/gltf-binary', 'image/png']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 5000000);
					if (!parseRequest.success) return parseRequest.response;

					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;

					const carid = url.searchParams.get('carid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'carid',
						input: carid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM cars WHERE carid = ?',
								vars: [carid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['glb', 'png']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;
					
					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'glb/png');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					return await uploadCarFile(carid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/iso' || url.pathname === '/api/dashboard/planes') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST', 'GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullCarFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullCarFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['model/gltf-binary', 'image/png']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 5000000);
					if (!parseRequest.success) return parseRequest.response;

					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'png');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					const carid = url.searchParams.get('carid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'carid',
						input: carid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM cars WHERE carid = ?',
								vars: [carid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['png']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					return await uploadCarFile(carid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/wheels/metadata') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;

				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);

					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const wheelData = await pullWheelMetaDataWithIterationNumber(maxIteration.response, env, url.pathname, request, true);

						if (!wheelData.success) return wheelData.response;
						else return buildResponse('Fetched wheel data', 200, normalHeader, wheelData.data);
					}
					else {
						const wheelData = await pullWheelMetaDataWithIterationNumber(iterationNumber, env, url.pathname, request, true);

						if (!wheelData.success) return wheelData.response;
						else return buildResponse('Fetched wheel data', 200, normalHeader, wheelData.data);
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/json']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const type = url.searchParams.get('type');
					const wheelid = url.searchParams.get('wheelid');
					if (type === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					else if (type === 'edit') {
						if (wheelid === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					}

					const parseRequest = await parseRequestJSON(url.pathname, request, ['wheel_name', 'factor_of_safety', 'moment_of_inertia', 'features', 'additional_notes', 'date_created', 'captcha']);
					if (!parseRequest.success) return parseRequest.response;

					let data = parseRequest.json;
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;

					const inputs = [{
						name: 'wheelName',
						input: data['wheel_name'],
						requirements: {
							dataType: 'string',
							minLength: 3,
							maxLength: 50,
						}
					}, {
						name: 'factorOfSafety',
						input: data['factor_of_safety'],
						requirements: {
							dataType: 'number',
							minValue: 0,
							maxValue: 50
						}
					}, {
						name: 'momentOfInertia',
						input: data['moment_of_inertia'],
						requirements: {
							dataType: 'number',
							minValue: 1,
							maxValue: 1000
						}
					}, {
						name: 'features',
						input: data.features,
						requirements: {
							dataType: 'string',
							minLength: 10,
							maxLength: 1000
						}
					}, {
						name: 'addDetails',
						input: data['additional_notes'],
						requirements: {
							dataType: 'string',
							minLength: 0,
							maxLength: 1000,
						}
					}, {
						name: 'date_created',
						input: new Date(data['date_created']),
						requirements: {
							dataType: 'date',
							minValue: new Date('2026-10-01'),
							maxValue: new Date('2028-01-01')
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
						body: JSON.stringify({
							event: {
								token: data.captcha,
								expectedAction: 'UPLOAD-WHEEL',
								siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
								userAgent: request.headers.get('User-Agent'),
								userIpAddress: request.headers.get('cf-connecting-ip')
							}
						}),
						method: 'POST',
						headers: {
							'Content-Type': 'application/json; charset=UTF-8'
						}
					});

					const parsedResponse = await processResponse(request, url.pathname, response);
					if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
					else if (parsedResponse.score < 0.7) {
						log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
						return buildResponse('CAPTCHA failed.', 401, normalHeader);
					}

					if (data['additional_notes'] === '') data['additional_notes'] = null;

					if (type === 'new') {
						const wheelid = crypto.randomUUID();
						const wheelArray = [wheelid, data['wheel_name'], userid, data['factor_of_safety'], data['moment_of_inertia'], maxIteration.response + 1, data.features, data['additional_notes'], data['date_created']];
						const finalUpload = await uploadWheelMetadata(request, url.pathname, env, wheelArray);
						return finalUpload.response;
					}
					else if (type === 'edit') {
						const wheelDetails = await pullWheelMetaDataWithWheelID(wheelid, env, url.pathname, request, false);
						if (!wheelDetails.success) return wheelDetails.response;
						
						if (wheelDetails.data.creatorid !== userid) return buildResponse('There was an unexpected error.', 403, normalHeader);
						const wheelArray = [wheelDetails.data.wheelid, data['wheel_name'], userid, data['factor_of_safety'], data['moment_of_inertia'], wheelDetails.iteration, data.features, data['additional_notes'], data['date_created']];
						const finalUpload = await editWheelMetadata(request, url.pathname, env, wheelArray);
						return finalUpload.response;
					}
					else return buildResponse('There was an unexpected error.', 400, normalHeader);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/wheels/fea') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;

				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullWheelFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullWheelFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['image/png']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 5000000);
					if (!parseRequest.success) return parseRequest.response;

					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'png');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					const wheelid = url.searchParams.get('wheelid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'wheelid',
						input: wheelid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM wheels WHERE wheelid = ?',
								vars: [wheelid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['png']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					return await uploadWheelFile(wheelid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/wheels/previews') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST', 'GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullWheelFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullWheelFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['model/gltf-binary', 'image/png']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 5000000);
					if (!parseRequest.success) return parseRequest.response;

					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'cars');
					if (!maxIteration.success) return maxIteration.response;

					const wheelid = url.searchParams.get('wheelid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'wheelid',
						input: wheelid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM wheels WHERE wheelid = ?',
								vars: [wheelid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['glb', 'png']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;
					
					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'glb/png');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					return await uploadWheelFile(wheelid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/dashboard/wheels/f3d') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;
				const userid = sessionCheck.userid;
				
				if (request.method === 'GET') {
					const iterationNumberString = url.searchParams.get('iterationNumber');
					if (iterationNumberString === null) return buildResponse('There was an unexpected error.', 400, normalHeader);
					const iterationNumber = Number(iterationNumberString);
					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;
					const iterationInput = {
						name: 'iterationNumber',
						input: iterationNumber,
						requirements: {
							minValue: 0,
							maxValue: maxIteration.response,
							dataType: 'number',
							integer: true,
						}
					}

					const inputCheck = await validateInputs(url.pathname, request, [iterationInput], env);
					if (!inputCheck.success) return inputCheck.response;

					if (iterationNumber === 0) {
						const finalFetch = await pullWheelFile(maxIteration.response, env, url.pathname, request);
						return finalFetch.response;
					}
					else {
						const finalFetch = await pullWheelFile(iterationNumber, env, url.pathname, request);
						return finalFetch.response;
					}
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/octet-stream']);
					if (!requestCheck.success) return requestCheck.response;

					const permCheck = await checkPerms(userid, request, url.pathname, env);
					if (!permCheck.allow) return permCheck.response;

					const parseRequest = await parseRequestBlob(url.pathname, request, 100000000);
					if (!parseRequest.success) return parseRequest.response;

					const maxIteration = await identifyMaxIteration(request, url.pathname, env, 'wheels');
					if (!maxIteration.success) return maxIteration.response;

					const wheelid = url.searchParams.get('wheelid');
					const fileType = url.searchParams.get('fileType');

					const inputs = [{
						name: 'wheelid',
						input: wheelid,
						requirements: {
							dataType: 'string',
							minLength: 36,
							maxLength: 36,
							dbCheck: {
								statement: 'SELECT * FROM wheels WHERE wheelid = ?',
								vars: [wheelid],
							}
						}
					}, {
						name: 'fileType',
						input: fileType,
						requirements: {
							minLength: 3,
							maxLength: 3,
							dataType: 'string',
							specificValues: ['f3d', 'f3z']
						}
					}];

					const inputCheck = await validateInputs(url.pathname, request, inputs, env);
					if (!inputCheck.success) return inputCheck.response;

					const fileCheck = await checkFileMagicBytes(parseRequest.blob, 'f3d/f3z');
					if (!fileCheck) return buildResponse('There was an unexpected error.', 400, normalHeader);

					return await uploadWheelFile(wheelid, env, url.pathname, request, fileType, parseRequest.blob, userid);
				}
				else return buildResponse('There was an unexpected error.', 405, normalHeader);
			}

			else if (url.pathname === '/api/change-password') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/json']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const parseRequest = await parseRequestJSON(url.pathname, request, ['currentPassword', 'newPassword', 'captcha']);
				if (!parseRequest.success) return parseRequest.response;

				const currentPassword = parseRequest.json.currentPassword;
				const newPassword = parseRequest.json.newPassword;
				const captchaToken = parseRequest.json.captcha;

				const inputs = [{
					name: 'currentPassword',
					input: currentPassword,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 128
					}
				}, {
					name: 'newPassword',
					input: newPassword,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 128
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;

				const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
					body: JSON.stringify({
						event: {
							token: captchaToken,
							expectedAction: 'RESET-PASSWORD',
							siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
							userAgent: request.headers.get('User-Agent'),
							userIpAddress: request.headers.get('cf-connecting-ip')
						}
					}),
					method: 'POST',
					headers: {
						'Content-Type': 'application/json; charset=UTF-8'
					}
				});

				const parsedResponse = await processResponse(request, url.pathname, response);
				if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
				else if (parsedResponse.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				const userid = sessionCheck.userid;
				const userData = await fetchUserDataFromUserID(request, url.pathname, env, userid);
				if (!userData.success) return userData.response;

				const authentication = await authenticate(userData.response.username, currentPassword, env, url.pathname, request);
				if (authentication.allow) {
					const passwordChange = await updatePassword(userid, env, newPassword, url.pathname, request, userData.response.username);
					if (!passwordChange.success) return passwordChange.response;
					else {
						const deletion = await deleteAllSessionTokens(userid, env, url.pathname, request, sessionCheck.sessionToken);
						return deletion.response;
					}
				}
				else return authentication.response;
			}

			else if (url.pathname === '/api/all-cars') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const carFetch = await fetchAllCars(env, url.pathname, request);
				return carFetch.response;
			}

			else if (url.pathname === '/api/leaderboard') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const carFetch = await fetchAllCars(env, url.pathname, request);
				if (!carFetch.success) return carFetch.response;

				let dataset = carFetch.response;

				const usersFetch = await fetchAllUsers(env, url.pathname, request);
				if (!usersFetch.success) return usersFetch.response;

				const wheelsFetch = await fetchAllWheels(env, url.pathname, request);
				if (!wheelsFetch.success) return wheelsFetch.response;

				else {
					dataset = { cars: dataset, users: usersFetch.response, wheels: wheelsFetch.response };
					return buildResponse('Fetched successfully.', 200, 'application/json', dataset);
				}
			}

			else if (url.pathname === '/api/clear-all-sessions') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const userid = sessionCheck.userid;
				const sessionToken = sessionCheck.sessionToken;
				const deletion = await deleteAllSessionTokens(userid, env, url.pathname, request, sessionToken);
				return deletion.response;
			}

			else if (url.pathname === '/api/logout') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const sessionToken = sessionCheck.sessionToken;
				const deletion = await deleteSessionTokenFromSessionToken(sessionToken, env, url.pathname, request);
				return deletion.response;
			}

			else if (url.pathname === '/api/delete-car') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const parseRequest = await parseRequestJSON(url.pathname, request, ['username', 'password', 'captcha']);
				if (!parseRequest.success) return parseRequest.response;
				
				const carid = url.searchParams.get('carid');
				if (carid === null) return buildResponse('There was an unexpected error.', 400, normalHeader);

				const enteredUsername = parseRequest.json.username;
				const enteredPassword = parseRequest.json.password;
				const captchaToken = parseRequest.json.captcha;
				const inputs = [{
					name: 'username',
					input: enteredUsername,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 25
					}
				}, {
					name: 'password',
					input: enteredPassword,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 128
					}
				}, {
					name: 'carid',
					input: carid,
					requirements: {
						dataType: 'string',
						minLength: 36,
						maxLength: 36,
						dbCheck: {
							statement: 'SELECT * FROM cars WHERE carid = ?',
							vars: [carid],
							exclusion: false
						}
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;

				const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
					body: JSON.stringify({
						event: {
							token: captchaToken,
							expectedAction: 'DELETE-CAR',
							siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
							userAgent: request.headers.get('User-Agent'),
							userIpAddress: request.headers.get('cf-connecting-ip')
						}
					}),
					method: 'POST',
					headers: {
						'Content-Type': 'application/json; charset=UTF-8'
					}
				});

				const parsedResponse = await processResponse(request, url.pathname, response);
				if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
				else if (parsedResponse.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				const passwordCorrect = await authenticate(enteredUsername, enteredPassword, env, url.pathname, request);
				if (passwordCorrect.allow) {
					const carDetails = await pullCarMetaDataWithCarID(carid, env, url.pathname, request, false);
					if (!carDetails.success) return carDetails.response;
					
					if (carDetails.data.creatorUsername !== enteredUsername) return buildResponse('There was an unexpected error.', 403, normalHeader);
					const deletion = await deleteCar(carid, enteredUsername, request, url.pathname, env);
					return deletion.response;
				}
				else return passwordCorrect.response;
			}

			else if (url.pathname === '/api/delete-wheel') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				const parseRequest = await parseRequestJSON(url.pathname, request, ['username', 'password', 'captcha']);
				if (!parseRequest.success) return parseRequest.response;
				
				const wheelid = url.searchParams.get('wheelid');
				if (wheelid === null) return buildResponse('There was an unexpected error.', 400, normalHeader);

				const enteredUsername = parseRequest.json.username;
				const enteredPassword = parseRequest.json.password;
				const captchaToken = parseRequest.json.captcha;
				const inputs = [{
					name: 'username',
					input: enteredUsername,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 25
					}
				}, {
					name: 'password',
					input: enteredPassword,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 128
					}
				}, {
					name: 'wheelid',
					input: wheelid,
					requirements: {
						dataType: 'string',
						minLength: 36,
						maxLength: 36,
						dbCheck: {
							statement: 'SELECT * FROM wheels WHERE wheelid = ?',
							vars: [wheelid],
							exclusion: false
						}
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;

				const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
					body: JSON.stringify({
						event: {
							token: captchaToken,
							expectedAction: 'DELETE-WHEEL',
							siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
							userAgent: request.headers.get('User-Agent'),
							userIpAddress: request.headers.get('cf-connecting-ip')
						}
					}),
					method: 'POST',
					headers: {
						'Content-Type': 'application/json; charset=UTF-8'
					}
				});

				const parsedResponse = await processResponse(request, url.pathname, response);
				if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
				else if (parsedResponse.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				const passwordCorrect = await authenticate(enteredUsername, enteredPassword, env, url.pathname, request);
				if (passwordCorrect.allow) {
					const wheelDetails = await pullWheelMetaDataWithWheelID(wheelid, env, url.pathname, request, false);
					if (!wheelDetails.success) return wheelDetails.response;
					
					if (wheelDetails.data.creatorUsername !== enteredUsername) return buildResponse('There was an unexpected error.', 403, normalHeader);
					const deletion = await deleteWheel(wheelid, enteredUsername, request, url.pathname, env);
					return deletion.response;
				}
				else return passwordCorrect.response;
			}

			else if (url.pathname === '/api/sessions') {
				const requestCheck = await checkRequest(url.pathname, request, ['GET', 'POST']);
				if (!requestCheck.success) return requestCheck.response;

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const sessionCheck = await checkSession(request, url.pathname, env);
				if (!sessionCheck.allow) return sessionCheck.response;

				if (request.method === 'GET') {
					const fetchSessions = await fetchCurrentSessions(env, url.pathname, request, sessionCheck.userid);
					return fetchSessions.response;
				}
				else if (request.method === 'POST') {
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], 'application/json');
					if (!requestCheck.success) return requestCheck.response;

					const parseRequest = await parseRequestJSON(url.pathname, request, ['tokenID']);
					if (!parseRequest.success) return parseRequest.response;

					const tokenID = parseRequest.json.tokenID;
					const tokenInput = {
						name: 'tokenID',
						input: tokenID,
						requirements: {
							dataType: 'string',
							maxLength: 36,
							minLength: 36
						}
					}
					const inputCheck = await validateInputs(url.pathname, request, [tokenInput], env, false);
					if (!inputCheck.success) return inputCheck.response;

					const deletion = await deleteSessionTokenFromTokenID(tokenID, env, url.pathname, request);
					return deletion.response;
				}
			}

			else if (url.pathname === '/api/contact') {
				const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['application/json'])
				if (!requestCheck.success) return requestCheck.response;

				const parseRequest = await parseRequestJSON(url.pathname, request, ['firstName', 'lastName', 'email', 'company', 'message', 'captcha']);
				if (!parseRequest.success) return parseRequest.response;

				const firstName = parseRequest.json.firstName;
				const lastName = parseRequest.json.lastName;
				const email = parseRequest.json.email;
				const company = parseRequest.json.company;
				const message = parseRequest.json.message;
				const captchaToken = parseRequest.json.captcha;

				const inputs = [{
					name: 'firstName',
					input: firstName,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 40,
						symbolsNotAllowed: true
					}
				}, {
					name: 'lastName',
					input: lastName,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 40,
						symbolsNotAllowed: true
					}
				}, {
					name: 'email',
					input: email,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 255
					}
				}, {
					name: 'company',
					input: company,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 40,
					}
				}, {
					name: 'message',
					input: message,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 3000,
						symbolsNotAllowed: true
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;
				if (email.length > 254 || email.length < 3 || !email.includes('@') || !email.includes('.') || email.split('@')[0].length > 64 || !email.split('@')[1].includes('.') || (email.split('@')[1].split('.').length - 1) !== 1) return buildResponse('There was an unexpected error.', 400, normalHeader);

				const handleIP = await handleIPBan(url.pathname, request, env);
				if (!handleIP.allow) return handleIP.response;

				const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
					body: JSON.stringify({
						event: {
							token: captchaToken,
							expectedAction: 'CONTACT',
							siteKey: '6LfeETkuAAAAAGr0Y9-bJpIku4wjoV7QTQ9Kn9lD',
							userAgent: request.headers.get('User-Agent'),
							userIpAddress: request.headers.get('cf-connecting-ip')
						}
					}),
					method: 'POST',
					headers: {
						'Content-Type': 'application/json; charset=UTF-8'
					}
				});
				const parsedResponse = await processResponse(request, url.pathname, response);
				if (!parsedResponse) return buildResponse('There was an unexpected error.', 500, normalHeader);
				else if (parsedResponse.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				let formattedCompany = '';
				for (let i of company.split(' ')) {
					formattedCompany += `${i[0].toUpperCase()}${i.slice(1).toLowerCase()} `;
				}

				try {
					await env.blitzemail.send({
						to: 'business@teamblitz.uk',
						from: 'noreply@teamblitz.uk',
						subject: `New message from ${firstName[0].toUpperCase() + firstName.slice(1).toLowerCase()} ${lastName[0].toUpperCase() + lastName.slice(1).toLowerCase()} at ${formattedCompany.trim()}, sent from teamblitz.uk`,
						html: `<!DOCTYPE html><html><body><div id="header"><img src="cid:logo"></div><div id="title"><h1>There's been a new message from the website</h1></div><div id="main"><div id="main-content"><p>Hello all, someone has sent a message on the site.</p><p><span class="bold">Name:</span> ${firstName[0].toUpperCase() + firstName.slice(1).toLowerCase()} ${lastName[0].toUpperCase() + lastName.slice(1).toLowerCase()}</p><p><span class="bold">Email address:</span> ${email.toLowerCase()}</p><p><span class="bold">Company:</span> ${formattedCompany}</p><p><span class="bold">Message:</span></p><p class="italics">${message}</p></div><div id="signoff"><p>Follow up their message by sending an email to ${email.toLowerCase()}.</p><p><span class="bold">Remember to attach the sponsorship prospectus with your email.</span></p></div></div><div id="footer"><p>This is an automated email.</p><p>Replies to this email are not monitored.</p><br><p>Follow us on Instagram <a href="https://www.instagram.com/teamblitz.uk/">@teamblitz.uk</a></p><p>Visit our website <a href="https://teamblitz.uk">teamblitz.uk</a></p></div><div id="end"><img src="cid:logo"></div></body><style>* {margin: 0;padding: 0;border: 0;font-family: 'Dubai', -apple-system, 'Segoe UI', sans-serif;}html {font-size: 1vw;}#main, #header, #title, #footer, #end {text-align: center;width: 33%;margin: auto;padding: 1em 3em;}#title, #footer {background-color: #f5d53d;}#header, #end {background-color: #1f2121;}#main {text-align: left;display: flex;flex-direction: column;gap: 1em;}#header img, #end img {width: 15%;}span.bold {font-weight: 600;}h1 {font-size: 1.7em;}p {font-size: 1em;}p.italics {font-style: italic;}#signoff {margin-top: 1em;}</style></html>`,
						attachments: [{
							content: 'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHhtbG5zOnhsaW5rPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rIiB3aWR0aD0iNzIwIiBoZWlnaHQ9IjcyMCIgeG1sOnNwYWNlPSJwcmVzZXJ2ZSIgb3ZlcmZsb3c9ImhpZGRlbiI+CiAgPGRlZnM+CiAgICA8Y2xpcFBhdGggaWQ9ImNsaXAwIj4KICAgICAgPHJlY3QgeD0iMjgwIiB5PSIwIiB3aWR0aD0iNzIwIiBoZWlnaHQ9IjcyMCI+PC9yZWN0PgogICAgPC9jbGlwUGF0aD4KICAgIDxpbWFnZSB3aWR0aD0iMTE4MyIgaGVpZ2h0PSIxMTgzIiB4bGluazpocmVmPSJkYXRhOmltYWdlL3BuZztiYXNlNjQsaVZCT1J3MEtHZ29BQUFBTlNVaEVVZ0FBQko4QUFBU2ZDQVlBQUFDampWeHhBQUFBQVhOU1IwSUFyczRjNlFBQUFBUm5RVTFCQUFDeGp3djhZUVVBQUFBSmNFaFpjd0FBRHNNQUFBN0RBY2R2cUdRQUFQenRTVVJCVkhoZTdOMTl2QnhWZmZqeG0vQU1BcUxpRXlxdEJtYk8zandBRjBLUzNjbFZsSXI5YVd1dDJOcld0cjlmdGJVL3E2MzFvZjVhYmRTMjF0YWYrdFBXVnRUNmpIaG56aVloWUFvb1JrU1Vod2doTzN1RHNZcFNFQzFQSVROenptd2VkbjZ2RFZyaE96ZkpmZHE3TTdPZjkrdjErYXRXazkxenpwdzUyWjBkR1FFQUFLV1grV01uMjh0clMvWTAzVldwSG4ySjFlb1BVdTMrZVNkUTd6S0IrLytTUUgzS2F0Vk10Zk1WNnp2WFdlM2NaclFUcG9HNjAvcnFSOVozSHZydnRCT25XbVZUWlFLMS85SC8yVlE3UHp6dzN4R29WdSsvMDJybjY2bnZmTm42emdZYnVKOVB0ZnRScTkzM3Bkcjk2MVNyUCswRTd1K2xnZnJWUGV2ZDhVNXpkRVczdWV3WjkzNTIrUW55N3dNQVZaQnRHVDh5Q1J0L2FGcmVtanUzakI4ci8rOEFBQUFBVUFnUGJWangrTGpwbnBQcTBWODN2dk1tcTlVSGJOUDVZcXJWRGFudi9NQm9weU1QaWNxV0NaUk50YnJiYXVmV1ZLdXJiYUF1M2JPKzFwQ3ZCUUNVaVpsc2pFY3RyNXUwdlN4cWUzdVN0bmRiMVBZdU1aTnJmM2RYT0w1RS91Y0JBQUFBb0c4eXYzWjB1ckZXUzV1MWw2ZUIrdzdiVkpmYXdMM1phdWNCZVZBekRCbGZkVHROZDZsOG5RQ2dURXpiQzNvSFQ0Zm9KNmJkYUVidHhodWk3WTNsV1RheVNQNTNBQUFBQU1DTWRkZTdUN1JhdlNBTjFKdDdYMDB6Z2RNMnZyTlhIc0FNZGI3N245eUVBU2l6Wk9mNE0zNzZhU2Q1NEhUUTRyYjNRTnoyZ25peThacUh0bm0vS1A4N0FRQUFBQ0FuMnpwMjFKN202SG5XZDE3Zit5cFpHcmova1R0b29hbjZ1SHd0QWFCTTRwYjNkbm00Tk5QaWx2ZWR1Tlg0cDdqbHZiQzc4NkpqNVA4R0FBQUFnQ0dVZmVyMFk0MVdhNDFXZjVVRzZocmpPOGtVQnl0MCtGNHFYMXNBS0l2c3p2RmprM2I5WG5tWU5KZWlkajJPV3Q2R09QUitmL2V0alZQbC95WUFBQUNBaXNwR1JoYWw2MGRWMm5UL0xBM2NmN2RhbVNrT1VtZ0c5UjZnL3FELzdKUGxhdzBBWmJHN3RmWmw4dkJvUG92YTliMUp1MzV0RW5xdnkrNGNmNnI4M3djQUFBQlFjdDNOUzQ2eGdmdExhYUErWWdQbmgvTHdoT2JjRnZtYUEwQlo5UDVSSW03VnI1TUhSdjBxRHV2N2tyYTNKUTRicitFVFVRQUFBRUNKZFNkV0hkZjdKVHFyMVdWR3ExMVRISmpRZkJXNGZ5RmZmd0FvaTJoeWZHblVhdXlYaDBRTFVkejI5cGgyNC9LazVmMDZ6NGdDQUFBQVNxRDNDYWRVT3k5NTVNREppWEtISkRUdkdWOTFPMDEzcVh3dkFLQXM0bmJqbitXaDBJQjZNSjcwL2lYWjBSaVRmMFlBQUFBQUE5VDd1c1Nld0RrM0RkUS9wYjY2WHg2T1VKL3ozZi9Nc3BGRjhuMEJnRExJZnRnNEpXNDM0aWtPZ2daYnEvN3RaTEx4djdQdnZZRG42UUVBQUFDRHNtdWk5b1JVcXo4MTJnbHpCeUswa0gxTXZqY0FVQlpSNkwwdWQvQlRvQTc4WWw3YnU2UnpSMk81L0xNREFBQUE2Qk16NGE1T3RmcTAwY3BPY1JCQ0M1N3pFdmtlQVVBWlpObjRrWEhvZlVjZStCU3hxT1YxNDFiajYwblllSG1XWFh5RS9Mc0FBQUFBbUtQTXJ4M2QwYlhmc29GN1UvN3dnd1pWN3dDdys3a2xKOG4zQ3dES0lHbzNuaThQZWNwUTFLcmZHWVdOTjNaM1hzVDZDd0FBQU14VnRtSEY0MVB0dmkwTjFEM3k0SU1La085OFdiNW5BRkFXU1ZpL1VoN3NsS3FXOTNEVTh0NGJUM3BQazM4M0FBQUFBSWNSTjkybldlMit6d1RxNGR5QkJ4VW1vOTAvbCs4ZEFKU0JiVDN2T1hHN3ZqZDNvRlBDb2xZOWpkcU5qKzVxclhtTy9Ic0NBQUFBRURLLzlxeFUxLzdWYUtjakR6cW9XQm10OXFjVGppUGZRd0FvZ3lpcy82TTh4Q2w3VWR2Yms0VGV2ejNjWG51Ry9Qc0NBQUFBUXkvYnhLRlQ2ZkxWOStUN0NBQmxjUCtOSzArS3cvb3VlWGhUbGFLd3ZpOXVOeTU5ZUxKeHB2eTdBd0FBQUVObjk4U1NVMjJnUG1nQ2ZybXVkQVh1aCtYN0NRQmxFTGZyLzBzZTJGU3hSejRKVmYrNGFYblBsSzhCQUFBQVVIbmRqYzZKblVDOXkyb255aDFxVUNteUUrNkY4bjBGZ0tMTHNvdVBTRnBlS0E5cXFsenZtVkJ4MjN2LzdxM2pUNUt2QndBQUFGQTUyWmJ4STIyZ1htc0Q1OGZ5TUlQS2svWFY3dXhUcHg4cjMxOEFLTHJkMnh2alVjdnJ5Z09hNGFqK1VOeHF2RFc3YzV6MUd3QUFBTldUall3c3NoTzFpMHpnVHNxRERDcGZScnNiNVhzTUFHVVF0YndOK1VPWjRTcHFlejgwNGRyZnlyS1JSZkwxQVFBQUFFb3AxVXRkRTZncjVRRUdsVGZydTYrVzd6TUFGTjJ1N1kxblIrMzZYbmtZTTZ6Rjdmb05TZWl0bEs4VEFBQUFVQnFaWDN1YzlkVjcrUVc3YW1VQ3RUK1pPT00wK1g0RFFORkZMZSs5OGdCbTJJdGFqZjFKMi90a0hJNC9WYjVlQUFBQVFHSDFQc2JmOGQzZlRMVzZXeDVjVVBtejJybE52dWNBVUhUMzM3anlwRGlzNzVLSEwvU3o2Zzhsazk3cnRtd1pQMUsrZGdBQUFFQ2hwRnFka1dwMXRUeXdvT3BrQS9kdjVmc09BRVVYdDd4WDV3OWNLRmZvYlUwbXgxZkoxdzhBQUFBWXVEcy9kZnF4UnJ0L2JYeVZ5c01LcWs3R1Y5MDk2MnM4SHdSQXFXVFp4VWZFWVdOSDdxQ0ZwaXdLNi90TXUvRlAzUjFyVHBTdkpRQUFBREFRSmxCZVJ6dHRlVkJCRlN4d2ZwejVJMGZJTVFBQVJSYTFHOCtYQnl4MCtLTFF1enRwZTc4cVgwOEFBQUJnd1dUK3MwOU90ZnV2UnF2OXVVTUtxbXFmbHVNQUFJcHVkNnZ4Slhtd1F0TXZEcjNMc2p2R255UmZWd0FBQUtCdnNwR1JSYWtlZlFrUEZCL0NtdTZ2eWZFQUFFV1dUamJPN0gyTlRCNm8wSXo3U2RUeWZxUDNveUx5TlFZQUFBRG0xZTVMejN5U2JhcExUYUM2dVlNSnFuUzk1M2wxUDdma0pEa21BS0RJNHJEeHdTa09VbWlXeGUyNjNuMXI0MVQ1T2dNQUFBQnoxdnVYems2Z1htRzEraTk1S0VGRGt1OThXWTRMQUNpeVhkc2JwOFR0ZWlRUFVHaXVOWDZjN0ZqN0V2bDZBd0FBQUxNV05aYy8yUVp1a0R1TW9LSEtObXV2bDJNREFJb3NDUnV2engrYzBId1V0Ynh1MVBZdTZXNjc4QVQ1dWdNQUFBRFQ5ck5QTzZWYTNTY1BJbWk0NmoxVTNsNDIraHc1UmdDZ3FMS3dkblFVMXI4dkQwMW9mb3ZiamU4bXJiWG55ZGNmQUFBQU9Ddys3VVNQemdUdXBCd2pBRkJrY2F2eFlubFFRdjBwYW5zZDAvYmVrbVhyRnN2M0FRQUFBTWc1OEV0MlRmZlhVdC85aVR5QW9PSE5CczQveUxFQ0FFWFZ1NWJGb2ZjMWVVaENmUzVzWEJOUGVrK1Q3d2NBQUFEdzMvZ2xPNXFxM25nd0UrNXFPVjRBb0tqaWNNMVpVY3ZibnpzY29RV284ZU1vOUM2UTd3a0FBQUF3a21ybkpXbWc3cEVIRDBTOVh6amNzbTc4U0RsbUFLQ29rckR4aWZ5aENDMVVjYnUrTjU3MDNwSDVGeDhoM3hzQUFBQU1vZXpLWmFla1duMmFUenZSSWZxTUhEY0FVRlJ4T1A3VXVGVlA1WUVJTFh4eHkvdHlkMmZqVlBrZUFRQUFZSWpZaWRwRmFlRGNOY1ZoQTlHamNuNWRqaDBBS0txNDNmaExlUWhDZ3lzSzYzY2xvYmRTdms4QUFBQ291TXgvOXNtcFZoODNQcDkyb2tObnRUTGR6eTA1U1k0aEFDaWllN2FPSGQ5NzVwQThBS0hCZHVDVGFHSGpEN05zWkpGOHp3QUFBRkJCdHNtbm5XZ0dCZW9hT1lZQW9LaE11UGEzNU1FSEZhZW83VjJTaGJXajVmc0dBQUNBaXNqOE1UN3RSRFBPQnU3cjVGZ0NnQ0xLc25XTGs3WjNtenp3b0dJVnQrczN4SlBlMCtUN0J3QUFnSkpMOWVoTFVxM3VsZ2NMUklmS0JHcS8wZXAwT1o0QW9Jak1IZU9OcU9WMTVXRUhGYStvWGY5UG5nTUZBQUJRRWQzMTdoTnQ0SDZlWDdLajJXUjhkNXNjVXdCUVZGSEwyeUFQT2FpNHhXMHZNWk9OMzVUdkl3QUFBRXJFNnRFWHBvRzZSeDRvRUUwM3E5Vzc1YmdDZ0NLeU81LzNuQ2lzNzVNSEhGVHM0ckMrTHc0YmY1MWxJNHZsZXdvQUFJQUN1K2VTc2VQVHdQMncwV3EvUEV3Z21tNjlaNE4xbXU0NWNud0JRQkhGYmUvOThtQ0R5bFRqODNkOWM5Vng4bjBGQUFCQUFYVTIxTTdxYUtjdER4S0ladEhkMlRyK0pScEE4V1Yzamo4K2J0ZWovSUVHbGFtNDdYMWo5eDNqVDVMdkx3QUFBQW9pMnpKK1pLclZXNDEyT2xNY0loRE5JdmVqY3B3QlFCRWxZZVAxOGlDRHlsbmNibngzVnppK1JMN0hBQUFBR0xDdVZxZW5XbjB0ZjNoQU5QdDZ6d3lUWXcwQWlpWUxhMGZIWWYxT2VZaEJKUzcwL3N1MHZEWHl2UVlBQU1BQVpObklvbzVXcnpLQmVsZ2VIQkROSmVPcjNkbW5UajlXamprQUtKcmRiZTlYYzRjWFZQcWkwRXVTdHZlcjh2MEdBQURBQXVwTzFKNWdtODRYNWFFQjBYeGtmYVhsbUFPQW91bjlJMHpjOXE2WEJ4ZFVqYUt3dmplZTlGNHQzM2NBQUFBc0FEdmhYbWdEZFk4OE1DQ2FyNHhmKzIwNTdnQ2dhSklkamJFbzlQYkxRd3VxVGxITDY1cEo3eDI5ZzBiNS9nTUFBS0FQdWhQUE9NNXE5UUdqMVg1NVdFQTBYNW5BMmROZDd6NVJqajhBS0pvazlENGpEeXVvbXNWdDc4Tlp0bzVmWUFVQUFPaW5UckIwdWZGVlN4NFVFUFdocjhueEJ3QkZrM3puZ3RQaXRyZEhIbEpRZFl0RDczUFoxckdqNUZnQUFBREFIUG4reUJHcGR2L2NCaXFkNHBDQWFQNXJ1bjhteHlFQUZFM1M5dDRsRHllbytrVnRiMVAzcmxYSHlmRUFBQUNBV1VvbXpqZ3REZFExdWNNQm9qNWxBclhmNm1YUGxtTVJBSW9rQzhjZmw3UzlCK1RCQkExSGNkajQ2djAzcmp4Smpnc0FBQURNVUJLNEw3UGFlVUFlRGhEMU02UFZkamtXQWFCbzRyYjNCL0pBZ29hcmFIdjlwZ2UzdnVCa09UWUFBQUF3RGRtbXNlTlRYZnRYRTZpdVBCZ2c2bmMyY1A5V2pra0FLSkpzeS9pUlNidXhReDVHMEJEV3FuOTc5NjJOVStVWUFRQUF3Q0YwbXU1U281MVFIZ2dRTFVUR1Y5M0VkOGZrdUFTQUlyR1RheS9NSFVMUThCYld0M01BQlFBQU1BMVpOcktvRTZqL1piVXk4a0NBYUtHeXZ2dWYyYm9SZnNZYVFLRWxZZU9hM0FFRURYVnh5d3VUMjhlZkljY0tBQUFBZnFvN3NlcTRKSEErd2Rmc3FBQjlSSTVQQUNpU2FISjhhZFJxN0plSEQwUnh1L0ZkRHFBQUFBQ20wUHMxTzZ2ZG02WTRCQ0JhOEd5emRvRWNvd0JRSkZIYnUwUWVPaEQ5TEE2Z0FBQUFoRDNCMG5OVFgvMUlIZ0FRRFNJYk9BOW1mdTFvT1U0Qm9DaWk3ZWMvSldyVnJUeHdJSHAwSEVBQkFBRDhWTHJlZlpuaCtVNVVvR3lnTHBYakZBQ0t4RXg2YjVNSERVUlRGYmU4Ny9BUWNnQUFNTFI2RHhaUGRlMU5ScXQ5OHVhZmFLQ3RkMThteHlzQUZFWDNybFhISmUzR2orVWhBOUZCNDFmd0FBREFNTXEyamgyVkJ1b2p1WnQrb2dIWCt4UmU5M05MVHBKakZnQ0t3b1JyZnl0M3VFQjB1RGlBQWdBQXcrVCt6eTA1eVdoMWhienBKeXBDUnJ1YjVaZ0ZnS0xJc25XTGs3YTNMWGV3UURTTm9uYjlwZ2UzdnVCa09hNEFBQUFxeFZ3Mitremp1OXZrRFQ5UlViSmEvWUVjdHdCUUZLYnRyWTFhWGxjZUtoQk50N2p0WFo5dEhUdGVqaTBBQUlCSzJMUEJIZU1YN2FqSUdkL1pHMzFoNlZQazJBV0Fvb2phamN2bFlRTFJqR3Q1WDhuQ2kvbFZWd0FBVUMwSGZ0SE9keEo1czA5VXJOenI1ZGdGZ0tKNGVMSnhaaFRXOStVT0VvaG1VZHoyL0N3YldTekhHUUFBUU9sazYwWVdwMXE5MVFScWYvNUduNmhvdVg4dXh6QUFGSVVKR3grVUJ3aEVjeXBzdkY2T013QUFnRkxKUG5YNnNXblQrVVQrQnArb2VQVU9TTzFsbzgrUjR4Z0FpdURoeWZPZUdJWDFPSGQ0UURTSDRyQnU0MG52SERuZUFBQUFTbUgzeEpKVFU5KzVUdDdnRXhVMW85VjJPWTRCb0NpU1NlL1A1TUVCMFh3VXR4dmZ2WC9ueXBQa21BTUFBQ2kwZEtKV1MzMzFQWGx6VDFUa2JLRGVKY2N5QUJSQmQrZEZ4MFR0K2wzeTBJQm8zZ3E5ejhoeEJ3QUFVRmpwaFBzL2pLOTJ5eHQ3b2lKbmZOWHRCR2N1bCtNWkFJcGdkOHY3OWR4aEFkRThGclc4L1VtNzhWSTU5Z0FBQUFxbDkyQnhFNmczRzYzMnlSdDdvcUtYYVBYOUxCdFpKTWMxQUF4YWIyMksydldiNUdFQjBmelgrSEcwYmZXVDVSZ0VBQUFvaEd6TDZjZW0ydjAzZVVOUFZKYXNWaCtRNHhvQWlpQnBOODZQV2w0M2YxQkFOUDlGcmZwRy9qRUdBQUFVVHV6WG5tcDk5UTE1TTA5VWxucGZ1VE9CczBhT2JRQW9nbml5OFVWNVFFRFVyM29IbmIydmVjcHhDQUFBTURCeG9NNU90Zk5EZVROUFZLNmNlek4vNUFnNXZnRmcwRXo3ZWFkSDdmcGVlVUJBMU5kYTlSL3QydDQ0Ulk1SEFBQ0FCV2NDOVFyak8wbitScDZvWkFYcUVqbStBYUFJb25iajczTUhBMFFMVXYxVGNqd0NBQUFzbU15LytJaE9vTjdWKzZwUzdpYWVxSVRacG51aEhPY0FNR2dQYm4zQnlVblkySlUvRkNEcWYxRlkzMmZhM2xvNUxnRUFBUHF1dTlFNTBXclZsRGZ2UkdYTitzNUQzYzFManBGakhRQUdMV2w3cjVVSEFrUUxXbGpmbm1WalI4bXhDUUFBMERlWlgzdXFDZFIyZWZOT1ZPWnNvQzZWWXgwQUJpM2JPblpVM0c1OE4zY1lRTFRBUldIampYSjhBZ0FBOU1XOW4xMStRcXFkRytXTk8xRUZlcWtjN3dBd2FIRjc3Uy9MUXdDaVFSU0g5VjF4T1A1VU9VWUJBQURtVmViWGpqWmFYVEhGVFR0UnFUUGFpWHRmSlpWakhnQUdLUnNaV1pTMHZTM3lFSUJvWUlYZVorUTRCUUFBbURlOWd5ZXIzUWw1MDA1VWhhenZiSkJqSGdBR3JmT2Qrb3FvNWUzUEhRQVFEYWlvN2UySncvR3o1RmdGQUFDWXMrN0VxdU5zb05iTEczYWlxbVFDOVR0eTNBUEFvQ1dUM3IvSm0zK2lRUmVIM3BaMTYwWVd5L0VLQUFBd2E5M05TMDVLQXZkYWViTk9WSldNcjlKZGx5NDdSWTU5QUJpa2VOSjdXdFQyT3ZMR24yalFSUzJ2bTRScmYwV09XUUFBZ0ZtSi9kcFRyYSsrTFcvV2lTcVZyNjZTWXg4QUJpME92WGZJbTM2aUF0WHUvUktqSExjQUFBQXprbXAxUnFyVjkzTTM2a1FWeXdidWErVDRCNEJCeXU1NThmRkpxMzdmRkRmOFJJVXBEcjNmbDJNWEFBQmcydUpBblowR3pvL2xUVHBSMWJMYTZYU2J5NThzNXdBQURKS1pYUHU3OGthZnFHaEZyZnFkMlozang4cnhDd0FBY0ZoR2o5YU5yM2JMbTNTaUttWUQ5M281QndCZ2tMTHM0aU9Tc0w1ZDN1Z1RGYkVvYkx4UmptRUFBSUJEc2szM1FxT2RXTjZnRTFXMUpGQnZrUE1BQUFiSjdsajd2QU1QZEo3aVJwK29lTlh2N1c2NzhBUTVqZ0VBQUtaa0EvWDgzcTkreVp0em9xcG10TnBuL05xejVGd0FnRUZLMnQ0VitSdDhvdUlXdDd5M3lIRU1BQUNRWXdKbmpRbjR4Qk1OVjFZN044cTVBQUNEOVBEdGE1d29yTytUTi9kRXhZNVBQd0VBZ01Qb05OMmxWanNQeWh0em9zb1h1SDhoNXdNQURGTGM5ajZjdjdFbktuNTgrZ2tBQUJ4VXQ3bnNHVFpROStSdXlva3FYdThyZDFZdmU3YWNFd0F3S0E5UFB2K0pjZHRMNUUwOVVTbHExWC9FTDk4QkFJQ2M3dVlsSjFudDNDWnZ5b21HSWFQVjdYSk9BTUFnSlpPTk4rWnU2SWxLVmVPUDViZ0dBQUJETEZzM2ZtUkhxNmE4SVNjYW1wcnVPK1M4QUlCQjZlNjg2SmlvWGI4cmZ6TlBWSjdpdHZjZjJkYXhvK1Q0QmdBQVE4b0U3anR5TitORVE1TFJhbjk2MmFpUzh3SUFCaVZwZWI4dWIrU0p5bGdVTmw0cHh6Y0FBQmhDVm8rK3NQZThHM2xEVGpRc0dhM3VrUE1DQUFZbHkwWVdSZTM2VGZJbW5xaU14YUYzZTVhdFd5ekhPUUFBR0NMZEsxYWNsZ2JxUG5relRqUk1kYlI2dDV3YkFEQW9TYnR4ZnRUeXV2SW1ucWlNOWNaeUZIb1h5SEVPQUFDR1JIYkoyRkdKVmx2a2pUalJNTlg3eWwxblErMHNPVDhBWUZEaXR2Y0ZlUU5QVk80YVY4dHhEZ0FBaG9UUjd0dmtqVGpSMEJXNC85SDdpb3VjSHdBd0NDYXNQeXRxMS9mbWI5Nkp5bHNVMXZlbWQ0eTdjcndEQUlDSzZ6VGRjMHpnN01uZGlCTU5XVmFyOThyNUFRQ0Rrb1RlMzhrYmQ2SktOTm40aEJ6dkFBQ2d3dTZhZU1aeHhsY3RlUk5PTkd3WlgzWDNORWZQazNNRUFBYmh2aDFyVGt6QytxN2NUVHRSRldwNXUzZHRiNXdpeHowQUFLZ29HN2gvSzIvQ2lZWXkzL2xCdG02RVgrQUJVQWh4MkhoTjdvYWRxRUxGYmU4dGN0d0RBSUFLaWdOMXR2R2R2Ym1iY0tJaHpHcjFBVGxIQUdBUXNtejh5TGpsZlVmZXJCTlZxYmpkK0c1dnJNdnhEd0FBS2lUemEwZGJyVzZSTitCRXc5Z2pYN2x6VjhsNUFnQ0RFTGU4RjhvYmRhSXFGcmZYdmtpT2Z3QUFVQ0Zwb040Z2I4Q0pocmk3TTMva0NEbFBBR0FRa3JCeGpieEpKNnBpdThQNlZYTDhBd0NBaXVnMmx6M0RCRTQ4eFEwNDBYQVdxSCtTOHdRQUJpSGF0bnBwMUdyc2x6ZnBSRlVzYW5zZDAvS2VLZWNCQUFBb3VTd2JXV1MxTzVHNytTWWEwbnBmdVRONnRDN25DZ0FNUWhRMi9sWGVvQk5WdWtudmIrVThBQUFBSldmMTZQT3NWdnZsRFRqUjBCWTRQK1lyZHdDS1lQZk94cWxScTI1ek4rZEVGUzVxMSsvS3d0clJjajRBQUlDUzJ2bWhKY2NZWDdWeU45OUVRNTM3VVRsWEFHQVE0bGJqcmZMR25HZ1lpaWNiTDViekFRQUFsSlFOMUd2ek45NUV3NXNKVk5jR3puUGxYQUdBaFpiZE9YNXNGSHIzeUp0eW9xRW9yRjhwNXdRQUFDaWhYUk8xSjFqdFBDQnZ2b21HdXQ1WDdpNFpPMHJPRndCWWFGRjc3U3R5TitSRVExTHY2NmJSOWd1ZUl1Y0ZBQUFvbVU3VCtZZmNqVGZSc0Jmd2xUc0FnN2R1M2NqaXFOMjRXZDZRRXcxVGNjdDdpNXdiQUFDZ1JPekVtYjlvZkpYbWJyeUpoanlybmVmSitRSUFDKzNoN1d0WFJ5MnZLMi9HaVlhcVZxT1ZaU09MNWZ3QUFBQWxZUU4xcWJ6cEppSjFYK2J6NnpvQUJpK2ViSHd4ZHlOT05HUkZMVzkvM0Y1N3Rwd2ZBQUNnQk9KQW5XMjAyamZGalRmUmtPZCtVczRYQUZob3B2MjgwK04yZmErOEVTY2F4a3piKzdDY0l3QUFvT0N5YkdSUjZxdXI4amZkUk1PZDdmM0tuVll2a0hNR0FCWmEwbTY4Ujk2QUV3MXRyZnFQc3ZCaVBwVU1BRUNaR0wvV01MN3F5aHR2SXVJcmR3QUc3NzRkYTA1TXd2cXUzQTA0MFJCbjJ3MytjUWdBZ0xMSTFvMHNUbjMxalNsdXVvbUd2aVRnSzNjQUJpOE9HNitSTjk1RXcxNGNlcGZKdVFJQUFBcktCdXI1Zk9xSktCOWZ1UU5RQk5tVzhTT1QwTHREM25nVERYMWhZMWQzMjRVbnlEa0RBQUFLSnZNdlBzSUdhcXU4NlNhaUEvR1ZPd0FERjdlOFg4cmRkQlBSZ1hadnIvK2FuRE1BQUtCZzBrQzlhSW9iYmlMaUszY0FDaUpwTjY2V045eEU5RWltVmQ4bzV3d0FBQ2dRUHZWRWRQRDR5aDJBSWtqRFJpMXFOZmJMRzI0aStta3RiM2QzeDVvVDVkd0JBQUFGd2FlZWlBNFpYN2tETUhCeDZIMGtkN05OUkk4cGFqVitVODRkQUFCUUFMMWZ1TE5hM1RERkRUY1I4WlU3QUFXdys0N3hKMFd0dXBVMzJrVDAyS0oyNDNJNWZ3QUFRQUhZaWRvRi9NSWQwZFR4bFRzQVJSQ0ZhOThrYjdLSktGL2M4bmIvSkJ4L25KeERBQUJnZ0xKc1pGR3ExUlo1dzAxRS94MWZ1UU13VU4yZEZ4MFRoZDdkOGlhYmlBNFN2M29IQUVDeG1NQlp3NmVlaUE0ZVg3a0RNR2hKeS92MTNNMDFFUjIwT0d4OFVjNGpBQUF3UU1aM3ZpUnZ0b25va1F4ZnVRTXdZTDFQS01kaDQ1dnk1cHFJRHRrRGQzMXoxWEZ5UGdFQWdBR0lnak9YRzYzMnlSdHVJbm9reTFmdUFBeFljc2ZhODZLVzE1M2k1cHFJRHBFTnZRdmtmQUlBQUFPUWF2ZHo4bWFiaUg0ZVg3a0RNR2h4NkgxTzNsUVQwZUdMMm1zL0t1Y1RBQUJZWUhhRDh3c21jUGJJbTIwaWVpUytjZ2RnMEpMdlhIQmExSzd2bFRmVlJIVDRvcGIzZ3l5NytBZzVyd0FBd0FLeWdYcS92Tmttb3A5bkE3NXlCMkN3a3JiM1RubERUVVRUSzJwNSs2TWRhNWZKZVFVQUFCWklkNzM3Ukt1ZFdONXNFOUhQNHl0M0FBYnAzbTBYbnBDRTlmdmtEVFVSemFoM3lya0ZBQUFXU0tyVlcrU05OaEg5UEw1eUIyRFE0c20xdnp2RmpUUVJ6YUNvM2JoWnppMEFBTEFBdWhPcmpyT0JjNis4MlNhaW44ZFg3Z0FNa3RYTG5wMXNyMitYTjlKRU5MT2lWajNkdmJOeHFweGpBQUNnejR4ZisyMTVvMDFFb3NEbEYzSUFESXoxbFRZYlJydkpMYXR5TjlORU5MT2lkdU4zNUJ3REFBQjlsUGtYSDJHMHVqMTNvMDFFLzUzeFZkZXNkOGZsL0FHQWhXQXZQL01YalZiN0RxeEpUWldacjQxbFNaaS9vU2FpNlJXSGpRazV6d0FBUUIvdFdlK085MjZzNWMwMkVmMDhHemcvemk0Wk8wck9Id0JZQ0ZiWDNwZGJsNzYwTEV0dVc1TzdxU2FpNmRUNGNiYVY2em9BQUF2R1RLZ3I1SWFXaUVSODVRN0FnR1FiVmp6ZUJBZjVOZHIxdGN6Y3NIS0tHMnNpT2xSUnkrdkc0WnF6NUh3REFBQjlrSzUzenpTQnN6ZTNtU1dpLys3QVYrNG0rTW9kZ01Hd2Z1MzFjbDJTMmF0WFpNbnQ5ZHdOTmhFZHZManR2VjNPTndBQTBBZFdxdy9JRFN3UlBUYStjZ2RnVUhxL3NKbjZ6Zy9rdWpSbEcwY3pjOVA1dVJ0c0lwcTZ1TzFkTCtjY0FBQ1laN3N1WFhhSzlkWHUzT2FWaUdUL0xPY1BBQ3lFVkt1WFRyRW1IVEw3bGJPenBOWEkzV2dUMFdPTDIvWDQvcDByVDVMekRnQUF6Q1BiZFArMzNMQVMwV003OEpXN3dGa2o1dzhBOUZ1V2pTeEt0YnBCcmt2VHlXNWFtcG10cTNNMzIwVDAyS0oyNHdWeTdnRUFnSG5TK3dwUkdyai9JVGVyUkpUcjdzeS8rQWc1aHdDZzM1S0oyc281L1JwdFUyWG1hMk5aRXVadnVJbm9rZUx0M2dmazNBTUFBUFBFYXZXQzNDYVZpSEtaUVAyVG5EOEFzQkNzVmwrUWE5SnNzbGN1eTVMYjF1UnV1b25vUUxmSnVRY0FBT2FKMGU1bXVUa2xvc2ZXKzhSQkVxano1ZndCZ0g0eldwMXV0THRQcmt1emJuMHRNemVjSjIrNmlZYSt1RlczRDArZTkwUTVCd0VBd0J6WjlhUFBNYjZ6TjdjeEphTEg1anMveU5hTkxKWnpDQUQ2cmROVTc4bXRTZk9RdlhwRmxteXY1MjdBaVlhNWRMTHhZamtIQVFEQUhGbXQzaXMzbzBTVXJ4T285OHY1QXdEOTlxRC83Sk90VnJ2a21qUnZiUnpOekMycmNqZmdSTU5hM1BZK0xPY2hBQUNZZzh5dlBjNEd6b081alNnUlBhYmVWKzcyQk02NWNnNEJRTDlacmY1WXJrbnpIZzhqSjNwMDIrUThCQUFBYzlCcDFuNDd0d0Vsb255KytoNWZ1UU93MExiMmZvMVdPOS9OclVsOXltNWVuaVczOHpVOEd1NmkwRE83dGpkT2tmTVJBQURNUXU5RzJtcDFpOXg0RWxHK1RxRCtYczRoQU9pM09IQmZMTmVqdnNmWDhJaXl1T1c5VU01SEFBQXdDNTFBblcyMDJwL2JkQkxSWStyTms5aXZuU1huRUFEMFcrbzcxOGsxYVVIcWZRM3Yrbk56TitSRVE5Ujc1WHdFQUFDemtEYlZKYm5OSmhIbE1yN2FrV1VqaStRY0FvQitPdkNQUkw3cXlqVnBJYlBYbkpVbHJZYThLU2VxZkhHcjhYVTVKd0VBd0F6dG1xZzl3ZmhPSWplWlJKVFBhdlZ1T1ljQW9OOXNvRDRqMTZOQlpLOWN4bk9nYVBnSzY3dTYzMXgxbkp5WEFBQmdCcXhmK3lPNXVTU2lmTDJ2M0hVQ05Tcm5FQUQwVS9lS00wNHpnYk5IcmtrRGErTm9sbng3ZGY0R25haWlSUzJ2RzRmamZPVWVBSURaeXZ5Ukk0eFcyM01iU3lMSzFac3JjZzRCUUw5MUF2VXV1UjROdlBXMXpOeDRmdTRtbmFpeVRYcC9KdWNtQUFDWXBxVHByaHIwTXlTSXlwSUozSGZJT1FRQS9aVDV0Y2RaN1R3ZzE2TkMxSHNRK1RmT3k5K2tFMVd3T0d4TXlQa0pBQUNtS1FtY1QrUTJrMFNVeTJpMUw3M01QVlBPSVFEb0o5dDBYeTNYbzZKbHZqYVd1MUVucWxweFdQOCtQemdDQU1BczhLQnhvdWxuQS9WdE9ZY0FvSisyckJzLzBtaDFoMXlQaXBpOTl1emN6VHBSbFlyYWpjN3VuWTFUNVR3RkFBQ0h3WVBHaWFhZkNkeS9rSE1JQVBySmF1ZUZjaTBxY3ZiTFoyZEptTDlwSjZwSzlvN0dSWEtlQWdDQVErQkI0MFRUei9qTzNxNVdwOHQ1QkFEOWxQck9sK1Y2VlBUczFXZHhBRVVWcnZGdU9VOEJBTUFoSkw0N3hvUEdpYVpab0w0bDV4QUE5Rk1uT0hPNTBXcC9iajBxUVJ4QVVXVnJOYjRrNXlvQUFEaUVWS3VQeU0waUVSMjBQNVZ6Q0FENktkWHE0MU9zUmFYSlhzTUJGRld3VnYxSFdUYXlXTTVYQUFBd2hlN25scHhrZkxWYmJoU0pLSjhKbkQxeDAzMmFuRWNBMEMvZHB2czBvNTJPWEkvS2x2MEtEeUduYWhXMXZUM3hwTWVlQUFDQTZUQmF2VXB1RUlub1lEbGZsM01JQVBySjZOcTYvRnBVenN4WHo4bmR3Qk9WT1R2cC9aS2Nzd0FBUU1oR1JoYWxXdDBnTjRkRU5IVld1MzhvNXhFQTlFdjM2dVVuV0YvZEw5ZWlNbWV1T3pkM0EwOVUxdUsyOTNZNWJ3RUFnSkJ1ZEJ5ajFUNjVNU1NpZkRaUWFkUmMvbVE1andDZ1h6cE45OVZ5TGFwQzVwc3JjemZ4UkdVc2J0ZTFuTGNBQUVEbzZOcmZ5UTBoRVIyMHErVWNBb0IreWJhTUgybTB1bU9LdGFqOE5XdVp1WGxWN2thZXFHekY3Y1ozNWR3RkFBQ1BrbjNxOUdOdDRQdzR0eUVrb2ltenV2YjdjaDRCUUwra2dYcVJYSWNxMWZwYWx0eTZKbmN6VDFTbTRyYVhaTjk3d2NseS9nSUFnSit5emRwRnVZMGdFVTJaOFowazI3RGk4WEllQVVDL3BMNzZxbHlMS3RmbFM3TmtleU4zUTA5VXBqcVQ0MHZsL0FVQUFEOWxBN1UrdHdra29pbnIrR3FUbkVNQTBDK2RRSjF0Zk5XVmExRVZzNXVYWjBtWXY2RW5La3VtM1hpVm5NTUFBR0JrWkNUMmEwODEydW5JRFNBUkhhUm03ZVZ5SGdGQXY5aEFmU2EzRGxVNGUrM1p1UnQ2b3JJVXQ3MzN5emtNQUFCNm0xcnQvb25jK0JIUjFCbnRSTjJOem9seUhnRkFQM1FuempqTkJNNGV1UlpWUFhNRHY0QkhKUzFzOElNa0FBQkkyYnFSeFVhcjdYTFRSMFJUWndQbmkzSWVBVUMvZEFMM2IrVTZOQlQxSGtEKzdkWDVHM3VpZ2hlMXZSL0tlUXdBd05Eck5FZFhHSzMyNXpaOVJEUjF6ZHF2eUhrRUFQM1ErNVNsMFdwWGJoMGFsbmdBT1pXd3FPMGwzWjByVDVMekdRQ0FvV1lEOWY3Y1pvK0lwc3hxNTRGc3krbkh5bmtFQVAxZ0EvVmF1UTROVy9icUZibWJlNklpRjdXOGJqclpPRlBPWndBQWhsWjNZdFZ4cVZiM3lZMGVFVTJkMWVvemNoNEJRRDlrbDR3ZGxXcm51M0lkR3NiTTllZm1idkNKQ2wzWTRJZEpBQUQ0bVRSd1h5dzNlRVEwZFNaUVhSdW81OHQ1QkFEOWtFN1Vma1d1UTBOYmsrYy9VYm1LMjk3YjVad0dBR0JvZFh4blEyNkRSMFJUWmdQbnh6cy90T1FZT1k4QVlMNWwyY2lpVkR0ZmwrdlFNR2V2V0pvbExaNy9ST1ZvZDlqZ2s5SUFBUFJFbHk5OWl0Rk9SMjd1aUdqcVRPQitWTTRqQU9pSHBEbDZudkZWVjY1RHc1Nzl5dG01bTN5aUloYTN2ZXZsdkFZQVlDanhFRk9pNmRlN0NkeXozbDB0NXhFQTlJUFY2Z3R5SGFKSE1qZWRuN3ZSSnlwY3JmcVBlcDlnbEhNYkFJQ2gwcnNZV3EyMnlnMGRFUjJrd0xrcjh5OCtRczRsQUpodlJxdlRqWGIzNWRZaGVxU05vMW15bmEvZlViR0xRaSs1LzhhVko4bjVEUURBVUVuWGp5b1RxUDI1RFIwUlRaa04xUHZsUEFLQWZyQmF2VmV1UWZUWTdOVXJjamY3UkVVcWFubjdUZnQ1cDh2NURRREFVTEcrZXJmY3lCSFIxQm10OXNlQk9sdk9Jd0NZYnc5dFdQRjQ0NnZkY2gyaWZPWmJLM00zL0VSRmF2ZjJ4cmljNHdBQURJM1FyeDF0QTNXMzNNUVIwY0Z5dnN0ekd3QXNCTnVzdlQ2L0J0R1ViZWg5L2E2ZXUrRW5La3B4eTN1MW5PTUFBQXlOUGV0cmpkd0dqb2dPbXRYcTNYSWVBY0I4eTNyL09PUTdQNUJyRUIwOGU4MVp1UnQrb3VMVVlQOEFBQmhlcVZZZmw1czNJcG82bzlXK1ZDOTE1VHdDZ1BtV0JPN0w1QnBFaDg5c1hUM0ZUVDlSQVFvYm41RHpIQUNBb1pENXRjZnhMQW1pNldlMDJpN25FUURNdDk1WGUxUHQzQ2pYSURwODlrdkw4amY5UkVXbzVXMldjeDBBZ0tHUWFPZlg1YWFOaUE2ZUNkeS9rUE1JQU9hYm1YQlhHMTkxNVJwRTA0dUhqMU1oQyt2OEF4WUFZRGlaUUYwcE4yeEVOSFhHZC9ZYXJmaVpaQUI5WjdYcnl6V0lwcCs5WW1tV2hGUGMvQk1Oc2xiOVIzS3VBd0JRZWRIbFM1OWl0Tk9SR3pZaW1qcnJxMi9KZVFRQTg4MnVIMzNPSTgrWHk2OUROUDNNRFh6NmlRcFd5OXQ5MXpkWEhTZm5QQUFBbFdhMSs0ZHlvMFpFQjg5cTkwL2tQQUtBK1dZRDlVRzUvdERNczV2NDlCTVZxNmhWVDNmZk1mNGtPZWNCQUtpc2JHUmtrZVZCcGtUVHp2Z3FqYjZ3OUNseUxnSEFmT3F1ZDU5b3RCUExOWWhtRjU5K29pSVZ0Yno5SnF3L1M4NTdBQUFxeTA3VWx2Q1JmcUtaNUh4RnppTUFtRytwVm0vSnJ6ODAyL2owRXhXdGFNZmFaWExlQXdCUVdVYTdiNU1iTkNJNmVGYlhmbC9PSXdDWVQ5bVcwNCsxMnJsWHJqODB0L2psT3lwU1VlaGRJT2MrQUFDVmxQa2pSeGpmMlNrM1owUTBkY1oza216RGlzZkx1UVFBODZuVHJQMjJYSDlvN3RrcmwrVU9BSWdHVmRSdVhDem5QZ0FBbGRUWlVEdkwrS29yTjJkRU5IVkd1eHZsUEFLQStkVDdoeUVidU52aytrUHprN2w1VmU0UWdHZ1F4V0hqZjhyNUR3QkFKVm10M2lzM1pVUjA4SklKNStWeUhnSEFmTExOMmdVbTRCK0crcFhkdkR4M0NFQTBtQnB2a1BNZkFJREt5ZnphMFR4UGdtajZHYTEyM2Z2WjVTZkl1UVFBOHluMTFWVnkvYUg1eld4ZFBjVkJBTkhDWnRyZTIrWDhCd0NnY294V2ErVm1qSWdPbnRYdTUrUThBb0Q1MUpsd2xobXQ5c3YxaCtZM2UvV0szRUVBMFVJWFQ2NWRKOWNBQUFBcUp3M2NmNUdiTVNLYXV0NVhZS3dlZmFHY1J3QXduMUt0UGk3WEgrcER6VnFXYkZ1VE93d2dXc2ppdHZjQnVRWUFBRkFwM1lsVngxbmZlU2kzR1NPaXFmUGRuK3o4MEpKajVGd0NnUG1TYkhTZWJyWFR5YTAvMUpmc3RXZm5EZ09JRnJJNGJIeFFyZ01BQUZTS2JkWXVrcHN3SWpwNEpuQS9LdWNSQU15blRxRGVLZGNlNm1QcmExbXl2WkU3RUNCYXFLSzI5MG01RGdBQVVDbTJxUzdOYmNLSWFNcU1yN3Btd2wwdDV4RUF6SmY3TmpvbjhvbmtoYzljTjVZN0VDQmF3RGg4QWdCVVYrWS8rMlNyblZodXdJaG82cXp2L0NEekx6NUN6aVVBbUM4MlVLK1Zhdzh0UUplUFprbVlPeEFnV3FnNGZBSUFWRmVxblYvUGJiNkk2S0JaN2I1UHppTUFtQy9aSldOSHBkcjVybHg3YUdFeTMxd3BEd1NJRnFTNDdRVnlQUUFBb0RJNjJ0MG9OMTVFTkhXOW56enZCRXVYeTNrRUFQTWxDZFN2eXJXSEZpNzdwV1c1UXdHaWhTZ0t2ZlZ5UFFBQW9CSzZWOVdlWUh5VnlvMFhFVTJkQ2R4Sk9ZOEFZTDVrMmNnaTY2dHZ5TFdIRmphemRYWHVZSUNvMzNINEJBQ29MT083dnlzM1hFUjA4RXpndmtQT0l3Q1lMMG1nenUvOXFJRmNlMmhoczllY2xUc1lJT3AzSEQ0QkFDb3IxZXBxdWVFaW9xa3p2clBYVHB6NWkzSWVBY0I4c2RxZGtHc1BEYUJtTFV0dXIrY09CNGo2R1lkUEFJQks2azZzT281ZnVTT2FmdFozYjViekNBRG1TKzl3MjJpMVQ2NDlOSmpNbHJIYzRRQlJQK1B3Q1FCUVNYYUQ4d3U5aHlmTHpSWVJIYlEvbGZNSUFPYUwxZW9EVTZ3N05LZzJqbVpKbUQ4Z0lPcFhIRDRCQUNySkJ1NHY1VFphUkRSbFJqdWR1T2srVGM0akFKZ1AzWW5hRXd5ZlJpNWM1cHNyY3djRVJQMHFEcjNMNU5vQUFFRHBwWUY2Zzl4a0VkSFVKWUY3clp4REFEQmZVbDE3azF4M2FQRFpMeTNQSFJBUTliRlB5clVCQUlEU000RzZSRzZ5aUdqcXJLNzl2cHhEQURBZnNrK2RmbXdhcUh2a3VrUEZLTGwxdFR3Z0lPcFhIRDRCQUtySGF1ZEd1Y0Vpb255OUIvTm4vdGpKY2c0QndIem9CTzRyNWJwRHhjbCsrV3g1UUVEVWw2SjI0Nk55ZlFBQW9OU3lTOGFPc3I3YUxUZFlSSlRQK3M0R09ZY0FZRDVrNjBZV1c5L2RKdGNkS2xEcmExblNhdVFPQ29qbU85UDJQaURYQ0FBQVNpMlpPT00wbzExK3pwbG9lcjFVemlFQW1BOTJvbmFCQ1ZSM2luV0hDcFM1L3R6Y1FRSFJmTGM3Ykx4UHJoRUFBSlRhbnZXMWh0eFlFVkUrcTUwSHNrMWp4OHM1QkFEeklRM2NmNWZyRGhVdmU4WFMzRUVCMFh3WGg0Mi9sbXNFQUFDbFpyWDdoM0pqUlVUNWJLQStJK2NQQU15SHpvU3p6R2kxWDY0N1ZNek1MYXR5aHdWRTgxbmM5dDRzMXdrQUFFck5hdlVCdWFraW9zZG1mTlh0ZlNWR3poOEFtQStwVmgrWDZ3NFZOM3YxV2JuREFxSjViZEo3blZ3bkFBQW90ZFJYWDVXYktpSjZiTlpYUCtvOW5GL09Id0NZcXdQUFhneWNQWExkb1FMWGUvRDRkaDQ4VHYzTGhHdC9TNjRWQUFDVVZwYU5MTGFCdWkrM3FTS2l4MlFDOThOeS9nREFmT2dFNmwxeXphSGlaNzdPZzhlcGY4WHQrb3ZrV2dFQVFHbEZ6ZVZQTnBwL2JTVTZWTDNuc0hTYTdqbHkvZ0RBWE4zL3VTVW5HYTEyeVhXSGlwL2R4SVBIcVo4MXpwZnJCUUFBcFpVRXpybHlNMFZFTXVlN1dUYXlTTTRmQUpncnE5VWY1OWNjS2tzOGVKejYxY08zcjNIa2VnRUFRR2wxQXZVN2NpTkZSSS9OYXZWdU9YY0FZSzR5djNaMHF0WDM1WnBENWNsZXc0UEhhZjZMd3ZxKzVMWlZwOGsxQXdDQTByS0Jlby9jU0JIUnp6UGEzWmRxZFlhY093QXdWK21FKzJ0eXphR1N4WVBIcVE5RnJicmRGYTU2Z2x3ekFBQW9MUk80bCtjMlVrVDAzMWxmZlZ2T0d3Q1lxOTVYZVZQdDNDalhIQ3BmNW5vZVBFN3pXOXp5ZHQ5NTUvaXhjdDBBQUtDVXNwSGV4bGZkTFRkUlJQU29BdmVOY3U0QXdGd1pQVm8zZ2VybTFod3FYZmFLWmJuREE2SzUxZml4WERNQUFDaXRiTU9LeHh0ZnBYSVRSVVNQWkxUVFNUWTZUNWR6QndEbXFoT285WExOb2ZKbXZyMTZpZ01Fb2xuVzhrSzVaZ0FBVUZxZHBydFVicDZJNk9jbFdtMlI4d1lBNWlxZGNCeWoxWDY1NWxCNXMxODVPMytBUURUckdsK1Y2d1lBQUtXVjZ0RmZsNXNuSXZwNVZ0ZCtYODRiQUppclZLdC9sdXNObGJ3TnRTd0plZkE0elU5eDJQaWlYRGNBQUNpdFZLdTM1elpQUkhRZ3E1MjQ5OVZVT1c4QVlDNjZ6ZVZQdGxwWnVlWlErVFBmWEprN1JDQ2FUWEhvZlVpdUhRQUFsSllObkMvS2pSTVJQWkwxblExeXpnREFYS1dCK2t1NTNsQTFzcHVYNXc0UmlHWlRISzc5QzdsMkFBQlFXaVpRMzVFYkp5TDZhYzNhcjhnNUF3QnprVzBhT3o3VjZyN2Nla1BWcUtteVpGczlkNUJBTk5PaTBQdHR1WDRBQUZCS21WOTduTkhLNURaT1JOVDd5dDBEM1lsVng4bDVBd0J6MFFuVS81THJEVlVyODdXeDNFRUMwVXd6azJ0WHkvVURBSUJTc3V0SG4yTjgxWldiSmlKU1dSS29UOGs1QXdCemtXMFpQOUpvZFlkY2I2aGEyVTFMY3djSlJETXBhalgybTViM1RMbUdBQUJRU25IZ3ZsaHVtSWhJWmIxRFdhUFZXamxuQUdBdVVxMStXYTQzVk0zTTF0VzVBd1dpNlJhRlhuTC96cFVueVRVRUFJQlNTblh0VFhLelJFUXFTMzMzUDN1ZlVKQnpCZ0JtSzh0R0ZsbmZ1UzYzM2xBbHMxODVPM2VnUURUdFF1OG52VFZEcmlNQUFKUlNFcmlmbEpzbEl1bzk3MGw5UU00WEFKaUxKSERPNWF2dVE5U0cwU3dKRy9sREJhSnBGTFViTjhzMUJBQ0EwckxhdVMyM1dTSWE4b3hXK3p2QjB1Vnl2Z0RBWEZpdExwUHJEVlU3YytQNXVVTUZvdWxrMnA0djF4QUFBRXFwdTNuSk1TWndZcmxSSWhyMmpLOTI4RkYzQVBQSlRwejVpMGFyZlhLOW9XcG5yMTZSTzFRZ21sYWg5dzl5SFFFQW9KU01YM3VXQ2RSK3VWRWlHdlpNNEw1RHpoY0FtQXZiVlA5WHJqVTBCSzJ2WlVtTHI5N1J6SXNudlZmTGRRUUFnRkt5ZXZSNXVVMFMwWkJuZkdkdjd4TUtjcjRBd0d4MUoycFA0SlBHdzV1NTRiemN3UUxSNFRJN3ZEVnlMUUVBb0pSczRMNU9icENJaGozcnEyL0p1UUlBYzhFdnl3NTNkdlB5M01FQzBhR0sydlc5eVk0MVQ1ZHJDUUFBcFpRRzZwL2tCb2xvMk9zZHlzcTVBZ0N6bFgzcTlHTlRYLzFJcmpVMFJEVnJXYks5bmp0Z0lEcDQ5WWV5OE9LajVYb0NBRUFwV1Y5OUk3ZEJJaHJpakZhMk83SGtWRGxYQUdDMk9vSDZIYm5XMFBCbHJ1ZXJkelNqYnBkckNRQUFwWlJ0R1QvUytzNURjbk5FTk5RRjdyL0x1UUlBcytYN0kwZFlyVzdQclRVMGRQSFZPNXBKY2RzTDVIb0NBRUFweFg3dHFiMEhLOHZORWRFd1p3TDNsWEt1QU1CczJhWjdvVnhuYUVqcmZmWHVkcjU2UjlPczFYaTNYRThBQUNpbFBldmQxYm1ORWRFUVo3WGFkZDlHNTBRNVZ3Qmd0aExmK2JKY2EyaDRNOWVmbXo5a0lKcXF5YlV2aytzSkFBQ2xaUDNhLzVTYklxSmh6Z2JxVWpsUEFHQzI0a0NkYlh6VmxXc05EVzk4OVk2bVV4UjYrM2VGNDB2a21nSUFRQ2xaN2I1UGJvcUloalVUcUc3djZ6RnluZ0RBYktWYWZWcXVOVFRrOGF0M05JM2lkajNxYnJ2d0JMbW1BQUJRU3IwSEsrYzJSVVJEbTNQdnpzMUxqcEh6QkFCbXcxdzIra3lqM1gzNXRZYUdQZk1OZnZXT0RsdGJyaWtBQUpSU2xvMHNzcjc3RTdraElocmkvbG5PRXdDWUxhdlZlNmRZWjRneSsrOHI1RUVEMFdPS3c4WVg1Wm9DQUVBcGRkZTdUelRhNmNnTkVkRXdaclRhdnlkd3pwWHpCQUJtSTl1dzR2SEdWN3ZsV2tOMG9QVzEzaStaNVE0Y2lINVdISHIvUjY0ckFBQ1VVdXpYenNwdGhvaUdOT003TzdOMUk0dmxQQUdBMlVoOTk4L2tPa1AwNk15TjUrY09ISWgrVnRSdXZFQ3VLd0FBbEZJbmNGOHBOMEpFdzVyVjZ0MXlqZ0RBYkhRM0x6a21EWnk3NURwRDlPanNsOC9LSFRnUTlZcmFYaWY2ajlWUGxtc0xBQUNsMUdtcWQ4cU5FTkV3MW5zZ3NKMm84WFBHQU9aRnArbitwbHhuaUhKdEhNMlNNSC93UUJTMXZIdXlqRTlqQXdBcXdnWnFmVzRqUkRTRTJVQnRsZk1EQUdhajkvVmRxNTFiNVRwRE5GWEpyV3R5Qnc5RVNkdjdkN20yQUFCUVdtbWc3cFNiSUtJaDdVL2wvQUNBMmJETjJnVlRyREZFVTJhdUc1T0hEa1M5M2luWEZnQUFTdWxCLzlrbkc2MnMzQVFSRFZ2R1YybjBoYVZQa1hNRUFHYkQrT29xdWM0UUhTeTdlYms4ZENESzdBN3ZoWEp0QVFDZ2xGSzkxRFdCNnNwTkVOSFFGYWhyNVB3QWdObm9URGpMakZiN2Mrc00wY0ZhWDh1U3NKRTdmS0RoTGU0OWJIejdCZnlqR0FDZ0d0TDE2bGR6R3lDaUljejR0ZCtXOHdNQVppUFY3ci9KTllib2NKbGJWdVVPSUdoNGk5cmVEN05zWkpGY1h3QUFLS1ZVMS82UDNQd1FEVnZHVjd1N0c1MFQ1ZndBZ0psS0pzNDR6UVRPSHJuT0VCMHVudnRFank1dTE3VmNYd0FBS0sxVXE4L0l6US9Sc0dXMXVrek9EUUNZRGF2ZHY1TnJETkYwc2xldHlCMUEwUEJtMnQ2YjVmb0NBRUJwbWNDZGxKc2ZvbUdxOTh3enEwZDVvQ2VBT2V0dVhuS1MwV3FYWEdlSXB0WGxvN2tEQ0JyaXRxODVWNjR4QUFDVVVuZGkxWEhXZDVMYzVvZG9pTEtCOCtPZG01Y2NJK2NIQU15VTFlNmZ5RFdHYU5vMVZaWnM1NkhqNUdWSnk5dmQzWGJoQ1hLTkFRQ2dsS3hlOW14K2pZZUd2a0I5Uk00TkFKaXAwSzhkbmZyT0QzSnJETkVNU3JhdXpoOUUwTkFWdGVzM3lUVUdBSURTaXJYelFybnBJUnFtZW9ldmU1cWo1OG01QVFBelpRTDFDcm5HRU0wMGM4TjV1WU1JR3I3aXR2ZCt1Y1lBQUZCYXFWWi9LamM5Uk1PVThaMmQyYnFSeFhKdUFNQk05TllScTlVdGNvMGhtbWwyeXptNWd3Z2F2dUpXNDhWeW5RRUFvTFRTUUYwaU56MUV3MVFuVU8rUzh3SUFabXFQVm10N1AxNGcxeGlpbVdhdjVoZnZocjJvVlU5MzM5bzRWYTR6QUFDVWx0WHVUWExUUXpRc0dkL1phOWVQUGtmT0N3Q1lLZU9yVFhLTklacE45b3FsdWNNSUdyWWFPK1FhQXdCQWFmVWVqR3EwRThsTkQ5R3cxUHVLakp3WEFEQlRuVUNOOHVNZE5HOXRHTTJTVUI1RzBKRDFNYm5PQUFCUVdzbkVHYWNacmZibE5qMUV3MUtnM2lEbkJRRE1WS3JWeDNMckM5RWNTclkzNUdFRURWRm1zdkdiY3AwQkFLQzBlcytua0pzZG9tSEphbVc3emVWUGx2TUNBR1lpOW10UE5kcnB5RFdHYUM0bFcxZm5EaVJvT0lyYTNwNDRISCtxWEdzQUFDZ3RxMnQvS0RjN1JFT1RyNjZTY3dJQVpxb1RxSGZtMWhlaU9XWnVPQzkzS0VIRFVkeHVmRmV1TXdBQWxKb04xQWZsWm9kb1dPbzBYVDdTRG1CTzd0dm9uR2g5NXlHNXZoRE5OZk8xc2R5aEJBMUhVZHU3Uks0MUFBQ1VXdXFycjhyTkR0RXdaTFRhMWJ0cGxITUNBR2JDYXZYSGNuMGhtby9zTldmbERpVm9PTm9kTmw0dTF4b0FBRW9yeTBZV1crMDhJRGM3Uk1PUURkU2xjazRBd0V4a1c4ZU9Tclg2dmx4ZmlPWWorNlhsdVVNSnFuNVJ1OUdKdHEzbWVaUUFnT3FJdnJEMEtVWTdlK1JtaDZqcW1VQjFyVll2a0hNQ0FHWWliYnEvSnRjWG9ubnI4dEhjd1FSVnY3alZhTW0xQmdDQVV0dlRIRDB2dDlFaEdvS3NyMzdVKzhTQ25CTUFNRjFaTnJMSWF1ZEd1YjRRelZ2cmExblNhdVFPSjZqYW1iRHhRYm5lQUFCUWFoM2YvZDNjUm9kb0dBcmNEOHY1QUFBellmeGFvL2NweXR6NlFqU1BKYmZYYzRjVFZPMml5YlVYeXZVR0FJQlNzMDMxSHJuSklhcDZKbEQ3T3h0cVo4bjVBQUF6WWJTN1VhNHZSUE9kMmJvNmR6aEIxUzF1MTZQdWpqWDhHQW9Bb0ZwTW9LNlVteHlpcW1lMHVpTmJON0pZemdjQW1LNTBvK01ZcmZiTDlZVm92alBmWEprN29LRHFGcmZxMThuMUJnQ0FVdXM5cXlMVjZtNjV5U0dxZklIN0Rqa2ZBR0FtVE9CK05MZTJFUFVoYzkxWTdvQ0NxbHZjYnZ5bFhHOEFBQ2kxN05KbHA5aEFwWEtUUTFUbGpPL3N0WmM1dnlEbkF3Qk0xNEZmaXZXNWZ0TENaSzg5TzNkQVFkVXNDcjM5blIxcmw4azFCd0NBVW9zbW5HVnlnME0wQk4wZzV3SUF6SVRSN2w5UHNiWVE5U1Y3MVlyY0lRVlZ0RmI5UjFrMmZxUmNjd0FBS0xWT1VMdFlibkNJcXA0TjFHdmxYQUNBNmZxSlgzdGNxdFY5Y20waDZsZjJ5bVg1UXdxcVpIRzdjYWxjY3dBQUtMMlVmN21sSWNzR1R2THdldmVKY2k0QXdIUlp2L1pIY20waDZtdVhqK1lPS2FpYW1iRHhTcm5tQUFCUWVqWnd2cGpiNEJCVk9PT3JUWEllQU1CMGJiMWs3S2hVTzkrVmF3dFJYOXRReTVLd2tUdW9vR29WaDNXNys0N3hKOGwxQndDQTBtTURUY05XRXJndmsvTUFBS1lyMGVxbGNsMGg2bnZOV3BhME9IeXFlbEc3ZnBOY2N3QUFLTDNNcnozT0JNcm1OamhFRmMxcTU0RnMwOWp4Y2k0QXdIUmsyY2lpM2c4V3lMV0ZhQ0ZLYnEvbkRpdW9jcjFUcmpzQUFKUmVxdFVaeGxkZHVia2hxbXBKb0Q0bDV3RUFUSmNKbkRVbTRMcEpneW41OW1wNVVFRVZLZ3E5L1hHcnZrS3VPd0FBbEY0YXVDK1dHeHVpcXRZN2FEV0I4dVE4QUlEcHNyN1NjbTBoV3FqTVRlZm5EaXlvT2tVdDc1NHNHejlTcmpzQUFKUmVxdFZiNU1hR3FMbzVQOXl5amswZGdObEpMM1BQTklIYW4xOWJpQlltYzhONXVRTUxxbEtOVDh0MUJ3Q0FTdWg5QlVsdWJJaXFtZzNjZjVSekFBQ21LOVhxbitXNlFyU1FtZXZQbmVMQWdxcFQ0NlZ5M1FFQW9CS3M3MjZUR3h1aUttYTAycGRPMUdweURnREFkRVRONVU4Mm1oL29vTUZtdmpZMnhZRUZWYUc0WFkrNk8xZWVKTmNlQUFCSzc4NVBuWDZzMVU0c056WkVWY3hvZFhzMk1ySkl6Z01BbUE3anE3ZkxkWVZvb2JOZlBTZDNhRUVWcWVWOVdhNDdBQUJVUXJhcDlpeWVYVUZEVTFPOVdjNEJBSmlPYk5QWThUWlE5K1hXRmFJRnpuN2w3UHloQlZXaXFOMTRnMXg3QUFDb0JCdW81OHRORFZFVk05cnBkRGM2VDVkekFBQ213L3J1cStXNlFqU0k3TlZuNVE0dHFQekZiVytQYVhuUGxHc1BBQUNWWUxYN0ozSlRRMVRKZlBWVk9mNEJZRHF5TGVOSG1rQjlKN2V1RUEwZ2UvV0szTUVGVmFCV295WFhIZ0FBS2lNTjFFZmtwb2FvaXBuQS9UMDUvZ0ZnT2xMdHZFU3VLVVNEeW01ZW5qKzRvUElYZW44bjF4NEFBQ29qYmFwdnlFME5VZFV5dnRyZDNieUVYNDhCTUdOWk5ySW85WjNyNUxwQ05LZzRmS3BlVWVqdGoxdjFGWEw5QVFDZ0VuNzZOWUtINWFhR3FHcFo3ZnB5L0FQQWRDU0JPdDhFcWl2WEZhSkJaYTljbGp1OG9ISVh0ZXQzWmRuNGtYTDlBUUNnRXVLbSt6VGpPM3ZscG9hb2F0bUoya1Z5L0FQQWRGanRUc2cxaFdpUWNmaFV2YUsyZDRsY2V3QUFxSXc5NjkzVmNrTkRWTDJjZTd1Ymx4d2p4ejhBSEk1ZFAvb2NvOVcrL0xwQ05MZzRmS3BlVWJ2eGZMbitBQUJRR1ZhclA1QWJHcUxLRmFpUHlMRVBBTk5oQS9YQjNKcENOT0E0ZktwY0Q5ejF6VlhIeWZVSEFJREtzSUg2djNKRFExU2xqRmI3OTJ4d3grVFlCNERENmE1M24yZ0RONUhyQ3RHZzQvQ3BXcG0yeDNNcEFRRFZsZ2JxR3JtaElhcFN4bmQyWnV0R0ZzdXhEd0NIWTdUN05ybW1FQlVoRHArcWxXazNMcGJyRHdBQWxkRzdJVTk5OXlkeVEwTlVwV3lnM2luSFBnQWNUbmZpR2NlbGdmTmp1YVlRRlNFT242cFQxSzdIMmZkZWNMSmNnd0FBcUl4czA1bFBNb0d6UjI1b2lLcFM3NWNjclQ3ajJYTHNBOERobU1EOVBibW1FQlVsdTNsNTdoQ0RTbHJZdUZxdVB3QUFWRW9jcUxQbFpvYW9TbG50M0NqSFBRQWNUdVpmZklUUlRsdXVLVVJGaWNPbmFoUzF2RzdTOW41VnJrRUFBRlJLUjlkK1MyNW1pS3FVOWQzL0xjYzlBQnhPR3FnWHlmV0VxRWpacTFma0RqS29sTFd6TGVOSHlqVUlBSUJLc1lIN04zSXpRMVNWakZhbTkwdFZjdHdEd09Fa2dYdXRYRk9JaXBUOThsbnlFSU5LV0J4NnZ5ZlhId0FBS3NjR2FyM2N6QkJWcFk2dk5za3hEd0NIMDJtNjV4aGZkZVdhUWxTazdMVm41dzR5cUZ4RnJmcWRZVmc3V3E1QkFBQlVUcXFkSDhyTkRGRmxDdHlYeVRFUEFJZGpBM1ZwYmowaEtsaG15em01d3d3cVdaUGU2K1Q2QXdCQTVUem9QL3RrNDZ0VWJtYUlxcERWemdQWnBySGo1YmdIZ0VNeFdwMXV0THRQcmlsRVJjdDgvZHo4WVFhVnFQcTkyVmIyS1FDQUlaQ3VIMVZ5STBOVW5keFB5akVQQUlmVENkeC96SzhuVk9Wc29IYW52dk1EbzlWMm81M1FhdWRlNHp0NzVYK3VhSmtienB2aVFJUEtVdHp5M2k3WEh3QUFLaW5WNnFWeUkwTlVoWHJQYWpHQjh1U1lCNEJEMlhYcHNsT01kaUs1cGxDMU1vR3p4L2lxWlhYdGZXYkNYZDM5N1BJVHNteGswYy9HUWVaZmZFUjNvL04wbzkyLzduMktWdjcvRnlWejg2cmNnUWFWcGdjZnVtMzg4WTlkZ1FBQXFLZzBVSDhwTnpKRVZjajZ6Zyt5ZGZ4c01ZQ1pNWDd0VFhJOW9XcGtBK2RCNDZ0Tk5sQ3Y3VGJkcHozNnNPbFFrbzNPMDIyZ3ZpMy8rNHBRY3RzYWVhQkJaV2x5N2Z2a1dBTUFvTEtzZGo4dk56SkVWY2dHN2ovSzhRNEFoOUxkdk9TWVZLdTc1WHBDNWN4b3RjOW9kVWNhdUIrMmdmUGN1eWFlY1p4OHo2Y3I5bXRQdGI2NlgvNXZETHFrMWNnZmFsRGhpOXYxT0E3SG55ckhHUUFBbFdVQ2QxSnVaSWpLWHUrR0k5VkxYVG5lQWVCUWpGLzdiYm1lVUxuNjZiT2J2cHdFN2h0N0Q0N1AxbzBzbHUvemJGbnQvb244M3h0b0cycFpFbkw0Vk1yQ3hpZmsrQUlBb0xKNnZ3Sm10REs1elF4UnlUTyt1eTBibWQ3WEtRQ2dwM2RJWWJTNlhhNG5WT3lNVnZ0N0R3cFB0ZnA0cXAyWC9NU3ZQVTYrdC9PbE83SGsxTjZ6b3VTZllXQmR2alIvcUVHRkwybzNPbmJubXVmSThRVUFRR1ZadmV6WkJ6WnRjak5EVlByY1A1ZmpIUUFPeFdyMWd2eGFRa1hNQk1wYVgzMHIxZXF2ZXIvYTIzczR1SHcvKzhYNHprNzU1eGxVZHZQeTNNRUdGYjg0ckdzNXJnQUFxTFEwVUMrU0d4bWlzbWQ4bGZZZUpDdkhPd0FjU2pLaHJwYnJDUlVqRTZpdURad2YyOEQ1WWllb3ZiTDNpNFR5L1Zzb1Jxc3I1Sjl2VU5tdm5KMDcyS0JpRjdYcmUrUDIyclBsdUFJQW9OTFNwdnRuY2lORFZQNmNyOGl4RGdDSEVqZEhWeGhmZGZQckNRMnEzdGZiaks5YW5hYnpEOGxFYldYbTE0Nlc3OXNnMkVDdGwzL1dRV1crZm03dWNJTUtYc3Y3c2h4VEFBQlVYcXJWeCtSR2hxanNtVUQ5amh6ckFIQW9WcXRQeTdXRUZqN3J1dzhaMy9tU0RkUnJreTg0VDgreTRqMjdMOVhPMStXZmUxQ1pHOC9QSDI1UVlZdGEzdjZvVlgrdUhGTUFBRlNlMWVvV3VaRWhLbk5HcTRlN0c1MFQ1VmdIZ0lQcFRweHhtdEVGZW9qMEVHV0Mzc1BDMWZkUzdmNnJiYm9YM25QSjJQSHkvU21TTEJ0WmJMWDZML24zR0ZUSnRqVzVBdzRxYmxHN2Z0Tjgvdm9pQUFDbGtHMGRPOHBxSjVJYkdhSXlaN1g2Z2h6ckFIQW9ObEIvTDljUzZsL0dkNUpVdTllbjJuMWJxdFVabVQreVlBOExuNnRrNG96VGJPRHNsWCtuZ2JTK2xpVmhJM2ZBUWNVc2FubmRwTzM5cWh4VEFBQlVYcmU1N0JsR3EzMjV6UXhSU1h2a2diVHVMOG14RGdBSDA5Mjg1Q1NqMVM2NW50RDhkV0J0MXM2OXRxa3U3UVRxRlprL2RySjhIOHFpOTdCeitmY2JWSGJUMHR3QkJ4VzZkclpsL0VnNXBnQUFxRHlqMVZxNWtTRXFjOVpYUHlyS0Eya0JsRU1hcURmSXRZVG0zb0dIaFd0MWUrOVRaWW52anZVK2JTMWYrekl5dnRvay82NkR5bDU5bGp6Y29BSVhoOTd2eS9FRUFNQlFzRnI5c2R6SUVKVzZ3UDJ3SE9jQWNERFpKV05IcGI3emc5eGFRclBLYXVkQkU2Z3JldzhMai8zYVU3T1I0ajBzZkM3c1JHMUo3MUJOL3IwSGxibHVMSGZBUWNVc2Juay82TzY4NkJnNXBnQUFHQW9tY1ArZjNNZ1FsYlhlUTJzN2Z1MHNPYzRCNEdCTW9GNGgxeEthZnJiMzFmM0EvWTlVcTQvWVFEMi9PN0hxT1BrYVYwWHZWL2VNZGpmSzEyQ1FtWnY0cGJ2U05PbjltUnhUQUFBTURlczcxOG1OREZGWk00RTd5Uy9JQUppdTNtR0M5ZDJiNVZwQ2grN0F3OEo5NXpvVHVIOWgxNDgrcC9mcmIvSzFyYUxlNFpyeFZWZStIZ09ycWJKa093OGJMMFdoOTVQdXRndFBrR01LQUlDaDBQdGxHYXVkQjNLYkdhTHk5bGR5bkFQQXdmRGN3K2wxNE1BbFVQZWtUZWV6SnFoZGZQL25scHdrWDh1cTIvbWhKY2ZZUUxYa2F6UFFObzcyRGpYeUJ4MVV1T0t3c1U2T0tRQUFoa2IwaGFWUE1YNUJmaXFZYUk0ZGVMQ3RYM3VXSE9jQWNEQkYrd3BWa1RMYTZkaEFmZHNHN3Q5MkFuVjI3OWxZOHZVYkpuYWllTS9JdEZldHlCMXlVQUVMNjd1eU84Y2ZMOGNVQUFCREl3blUrWElqUTFUZTNPdmxHQWVBZzBuMW1hN1JhbjkrTFJuZXJLL3V0NzZ6d1dyMUIxRnorWk9yOXJEdzJjbzJuZm1rSW41UzNIeU5oNDJYb2JqdHZWK09LUUFBaGtxbjZmNnUzTWdRbGJXT1ZuOGd4emdBSEV5cWEvOHExNUZocS9mcForT3JIYjBmSCtsOUJmSE9UNTErckh5ZDBQdUVYTzFEOHJVclF1Ym1WYm1ERGlwV1Vic2V4K0g0VStXWUFnQmdxTmpBK1FlNWtTRXFZMFk3Y1hibHNsUGtHQWVBcVhTYnk1OXNmSlhLdFdRWU1vRjZPTlhxNmpSUWIraDlWYm4zMEhYNSt1RG5PazEzcWRYT0h2azZEcnhtTFV0YVBHeThCSDFNamlrQUFJYU8wZXFLM0dhR3FJVFpRSzJYNHhzQURzWm85Ni9sT2xMVmpGYjdra0I5UDlYdVIyMnpkbEgzczh2NXhhMXA2djE2Nm9HRHVpbGUxMEZucjFncUR6bW9ZRVd0ZW1yYXp6dGRqaXNBQUlaSzd6a09xWGJ1bFpzWm9uSTIraEk1eGdGZ0t0bW1zZU50b083THJ5UFZ5UVJPbkdyMXRUUncvOEt1SDMxTzc5ZHQ1ZXVBdzBzRDk4VW1VRjM1K2hZaCsrV3pjNGNkVkxCQzczTnlUQUVBTUhSMlRkU2UwUHNsRzdtWklTcGR2dnVUYkF2UEtRRXdQVFp3WDVOYlIwcmVJdzlPZDM2WUJPNG5VNjFlZXQ5RzUwVDU5OGJNM0hQSjJQRnA0UDZIZksyTGtybmh2UHhoQnhXbXFPM3QyYjE5M0pYakNnQ0FvUk5OT012a1JvYW9sQVhxRWptK0FXQXFtWC94RVVhck8zTHJTQW16dXZmcEp1ZnJxYTc5bjFRdmRYdC9OL24zeGV5bHV2Ym44alV2VXNtMmV1N0FnNHBUM1BZQ09hWUFBQmhLblVDOVFtNWtpTXFXOFZVM0NkVDVjbndEd0ZSNlg2T1M2MGhaZXN5bm01cnVyOTMvdVNVbnliOGY1a2ZjZEo5bXRSUEo5NkF3YlJ6dGZhVXJkK0JCeFNocTEvZkc0ZmhaY2x3QkFEQ1UwaUY2MkNwVnR5UncvNE5ubVFDWWprZWVkYWkrSnRlUkl2ZklzNXQrL3VtbUxldkdqNVIvTDh5L05IQStJZCtMSW1XdlhwRTc4S0FDRlhwWHlERUZBTURRc3JybXk4ME1VZG5xTk4yL2tXTWJBS2FTVE5SV0Z2WGgwVCtyOTh0MHFlNzlNcDM2V05xcy9RclBibHA0ZTVxajUvMzBmY2k5UDBYSlhIOXUvc0NEQ2xFVTF2ZkY3YlZueTNFRkFNRFFTclh6WGJtWklTcFR4bmYyOW43RlNZNXRBSmlLRFp3dnluV2tDQm10ZHFWYVhaMXE5OCt0WHZac1BzMDVPTm1XOFNPdHI3NGwzNk9pbGR5NkpuZm9RUVVwYkZ5VFpTT0w1TmdDQUdBb2RUYzZKMXF0ck56TUVKVXBHN2czeTdFTkFGUEpOamkvVUpSUHMvUithZFpxSjdSYWZXQnY0RHczMnpSMnZQenpZakNNWC90dCtYNFZMcDczVk5oNm4zcEtKdXVyNUxnQ0FHQm9wZXZkTTNzUGFzNXRhSWhLVk9MWFhpL0hOZ0JNeFFicS9YSU5XYWdPWEc5OTlTUGJkTDdZQ2R6Zmk3Nnc5Q2w4TXFKNEh2U2ZmWEtxblh2bCsxZTA3RlU4NzZtdzhha25BQUFlSzlYT1MrUm1ocWhNR2EzTTdva2xwOHF4RFFCU2R1V3lVeGI2bDh1c1ZnK25nWHR0cXQyM3BSTzFXbmJKMkZIeXo0VmlzWUY2ajN3Zmk1ajVPczk3S21KODZna0FnQ21rV3IxVmJtYUl5cFR4blMvSmNRMEFVekZhdlVXdUlmT2RDWlMxMnJtMW8ydnZzNEh6M0hzL3Uvd0UrZWRBY2FWYW5kSDdPcVI4WDRzWXozc3FhSHpxQ1FDQXZDUlFuNUtiR2FJeTFRblVLK1M0QmdDcHUzbkpNV21nN3BGcnlGd3pnYlBIK0dwSHF0MlBwazMzMTNxZnJwTC8yeWlIM29HQkNkU1Y4ajB1WkR6dnFaRHhxU2NBQUE3Q0JHcDdia05EVkpKczREeklwd29BVEljSjFPL0lOV1EyR2Uzc1NZUGVyOFM2LzliUnRkL3FYczV6bTZvaURkU0x5dkljVEhzMXozc3FaSHpxQ1FDQXZONi9BaHZmU2VTR2hxaEVmVnFPYXdDUXNuVWppNDN2YnB0aURUbHN4bGZwSTU5c1VoL25zS202c2kybkgyc0M5UjM1L2hjMWN6M1BleXBhVWJ1KzkrRjI0M3c1dGdBQUdIcjJzZ00vTjcxZmJtaUl5bER2WDZlTlZtdmx1QVlBeVFicStYSU5tU29USEZoWGRsbGZmY3MyMWY5TkEvZkYzWW5hRXpoc3FyNDBjTjhveDBPUlMyN2plVStGSy9TdWtPTUtBQUQwTnVOYXZVQnVab2pLa2cyY3U3SXQ0MGZLY1EwQVV1cXJxK1FhY3VDZ3lWZTdiYUJhTmxDZnNjM2E2enROZDJsM1l0Vng4djhmMVJZMzNhY3Q5SzhnemltZTkxUzRvcmEzcC9PZCtnbzV0Z0FBUU8vd3FWbDdmVzVEUTFTU3JIYmZKOGMwQUVqR3J6M0xhdWUyVktzdFZydWZ0NEg3Tnlad1g1bE9PRTczYXA0Wmh3T2ZldnFrdk1ZVU9YdjFXYm5ERHhwc2Nkc0w1TGdDQUFBL2xRYnV2OGdORFZFWk1scnQ2d1JxVkk1cEFBQm1ZaytnenU5ZFUrUjFwc2laYjV5WE8veWd3UlcxNm1tNlk0MGp4eFlBQVBncHE5VU5ja05EVklhTVZyZnpEQllBd0Z6MHZycHR0WHVUdk1ZVXZXUmJQWGNBUW9Pcy9pazV0Z0FBd0UvMU5seEdxNGZsaG9hb0ZEWFZtK1dZQmdCZ0premcvbDd1K2xMMExsODZ4ZUVIRGFvbzlCTFQ4cDRweHhZQUFQaXBidS9obW9Hek43ZXBJU3A0TmxCcDhnWG42WEpNQXdBd1hkbVZ5MDVKdGZvdmVZMHBldmJMUE8rcFNNV2g5eUU1dGdBQXdLTVl2OWFRR3hxaVVoUzQxOHJ4REFEQVROaEFmVEIzZlNsQjVwc3Jjd2NnTkpqaXNQNVFkL0w1VDVSakN3QUFQSXIxM1ZmTERRMVJHZXBvOVNvNW5nRUFtSzVPMDExcS9CSisrcnVwc3VSMm52ZFVsT0xRZTRjY1d3QUFRTENCZW45dVUwTlU4SHJQS2J2L2MwdE9rdU1aQUlEcHlMS1J4YjFQME1yclN4bXltM2plVTFHS1F1L3VlN2RkZUlJY1h3QUFRRWg4NTh0eVUwTlU5R3pUK2FJY3l3QUFURmVxblYrM2dlcks2MHNac2w4NU8zY0lRb01wbnZSZUxjY1dBQUFRZWo5UmJ3TjFuOXpVRUJXNTNzMkNEZHhma3VNWkFJRHB1RytqYzJJYU9IZko2MHRaTXQvaWVVK0ZLR3kwc216OFNEbStBQUNBc0h0aXlhbEdPM3ZrcG9hbzBQbnFSenMzTHpsR2ptY0FBS2FqRTZoMzVhNHRaYWxaeTVMdGpmeEJDQzFvVWVqdGo5dHJYeVRIRmdBQW1FSW5VR2ZuTmpWRUJjOEU2cC9rV0FZQVlEcnNSRzJKOFZVcXJ5MWx5VjdCODU2S1VMeTlmbTN2R3dSeWZBRUFnQ21ZUVAyTzNOUVFGVG1qMWY0NFVHZkxzUXdBd09IMERndE00RjR1cnkxbHlsN0w4NTRHWGRUMk90SDJ4bkk1dmdBQXdFSFl3UDFidWFraEtuTEdWenV5ZFNPTDVWZ0dBT0J3N0VUdEl1T1g4eUhqUDh2Y2VIN3VNSVFXdUxEK2NUbTJBQURBSVZqZjJTQTNOVVNGcnVtK1E0NWpBQUFPcHp2eGpPT003K3pNWFZmS0ZNOTdLa0lQN3I2MWNhb2NYd0FBNEJCUzdmd3d0N0VoS21pOWgrTm5tMnJQa3VNWUFJRERTYlY2aTd5dWxDMTd4VEo1RUVJTFhOejIzaXpIRmdBQU9JVE1IenU1ekEvY3BDR3NxYjRoeHpFQUFJZGpMaHQ5cHRGT25MdXVsQ3o3MVhOeWh5RzBrRFYyN054NUViKzJDd0RBVEtRYmF6VVRsUHU1QnpSY1dWMzdRem1PQVFBNGxONUR4cTFXbDhsclNoa3pOL0c4cDBFVnRiejljWHZ0aStUNEFnQUFoNUVHN3N2a3BvYW9xUFgreFhyWFJPMEpjaHdEQUhBb05uQ2VXL2FIakIrbzk3eW5Gczk3R2xSUjI5dlVPOGlVNHdzQUFCeEdxdFZmNVRZMlJBV3RvOTJOY2d3REFIQW8zYzFMampHK2FzbHJTaG5qZVUrREsyclg0NGR1Ry84Rk9iNEFBTUEwMkVCZEtqYzJSSVV0VUw4cXh6QUFBSWVTYXZXbnVldEpTVXV1UGFjakQwVm9ZWXJEdGV2azJBSUFBTk5rdExwRGJteUlDdHA5MlpiVGo1VmpHQUNBZzRtYjd0T3NkcUlwcmltbExObTZhcGM4RktIK0Y3ZnFPN003eDltREFBQXdHOW1tc2VOTm9LemMyQkFWdEkvTE1Rd0F3S0hZUUgxbWl1dEpLVE9iUnZkRUxhOHJEMGFvdjhWaGZWKzh3M3VoSEZzQUFHQ2E3R1dqejZuRXd6ZXA4dlhHcVFtY05YSU1Bd0J3TUNaUW50RnF2N3ltbExYNGhwWDc1Y0VJOWI5NHN2RkZIaklPQU1BY3BJRjZrZHpZRUJXMDcyZit4VWZJTVF3QXdGU3lyV05IR2ExdW4rSjZVc3JzNVV1ekpNd2ZqRkIvaTl2ZWc5SDI4NThpeHhjQUFKaUJWTHQvTGpjM1JFWE1CdW85Y3Z3Q0FIQXdWcXMvbHRlU01tZXVQemQzTUVJTDBtdmwyQUlBQURPVUJNNG41T2FHcUdnWjM5bWJybmZQbE9NWEFJQ3BkQzlmK2hTcjFTNTVQU2x0RzBlenBOV1FoeUxVNStMdDN2Vlp4cWV1QVFDWU02dlZMYmtORGxIQnNyNzZkamJDc3hZQUFOT1RWdXdmMTh6WHhuSUhJOVRmNHJhWHBEdldPSEpzQVFDQUdjcjgydEVtY0dLNXdTRXFYRTMzeitUNEJRQmdLc2tYM1ZWR3EzMjVhMGxaVzEvTGt1MTg2bW1oaTBQdkhYSnNBUUNBV1RBYlJwOVpxYzBaVlRLamxZMmF5NThzeHk4QUFGSjJ5ZGhSVmZ0VXQ3MzI3TnpCQ1BXNVZ2M1dNS3dkTGNjWEFBQ1lCUnM0ejVVYkhLSUNkclVjdXdBQVRLVVR1SytaNGpwUzNwcTFMTmxXengrT1VOK0tXblVidCtvcjVOZ0NBQUN6VkxWZmdhRnFaZ0wzbFhMc0FnQWdkU2VXbkdwOTV5RjVIU2x6OXBxemNvY2oxUGZlS2NjV0FBQ1lnelJ3UHl3M09VUkZxbmNUa2ZtMXg4bXhDd0NBWkFMMWNYa2RLWFZObFNXM3JwWUhJOVRQK0xvZEFBRHp6L3JPZGJtTkRsR0JzdHI5dkJ5M0FBQklld0oxZnRXZVkybi9mVVgrY0lUNlZoUjZKcnA5N1RJNXRnQUF3QnhrL3NnUlZmdG9PbFVyRTZpdURkVHo1ZGdGQU9EUnF2aVE4VjdtNWxXNUF4THFYNmJkZUtzY1d3QUFZSTVpdi9aVTR6dDc1VWFIcUVEZG5XMGRPMHFPWFFBQUhxMXlEeG52ZmVycHltVzV3eEhxWDNHcjhmVnN5L2lSY213QkFJQTVTZ0oxdnR6b0VCVXBHNmdQeW5FTEFNQ2pWZkVoNDczTXQxYm1Ea2lvWDlVZk11M25uUzdIRmdBQW1BY2RYZnQ5dWRFaEtrb21VUHM3d2RMbGN0d0NBUEJvcVZZZms5ZVFzbWMzTGMyU1VCNlFVRCtLUW05L3RMM3hPM0pjQVFDQWVXSUQ1eC9rWm9lb0tKbkFuY3pXalN5VzR4WUFnSi9wUFdUY1Z1d2g0NzNNOWVmbURrbW9QOFZoNDR0Wk5ySklqaTBBQURCUGpPOThTVzUyaUFyVVg4a3hDd0RBejFUMUllUHBodEVzYVRWeWh5UTAvOFZ0NzN2ZG5TdFBrbU1MQUFETWsyeGtaSkhWenIyNURROVJBYkxhNlpnTm84K1U0eFlBZ0oreEZYekllQyt6WlN4M1NFTHpYOVNxMjJSeWZKVWNWd0FBWUI0OXZONTlZdThHWDI1NGlJcVE5ZFUzNUpnRkFPQm5xdnFROFhSOUxVdHVyK2NPU21oK2kxcGUxN1FiYjVYakNnQUF6TE80T2JvaXQrRWhLa2k5ZjgyV1l4WUFnSitwNGtQR2U5a3ZuNTA3S0tHKzlPOVp0bzduU2dJQTBHK2RRTDFDYm5pSWlwQUpuSGpYcGN0T2tXTVdBSUFlTStHdXJ1SkR4dE9teXBMYjFzaERFcHJuNHJiM3c0Y25uLzlFT2E0QUFFQWZkQUwxenR5bWg2Z0FkWHhuZ3h5dkFBRDBaRnQ3RHhsM2JwWFhqaXBrcjFxUk95aWgrYTMzbkNjenVYYTFIRmNBQUtCUE9ycm15MDBQVVNFSzFLL0s4UW9BUUkvVjZvOXoxNDJLWkc1WmxUc3NvZm1yOTV5blpOTDdNem1tQUFCQUg2VmFmVjl1ZW9nSzBIM1psdE9QbGVNVkFJQzQ2VDdOYXJWcmltdEg2Yk5YTHNzZGx0RDhGb2VOaVd6ZENNOTVBZ0Jnb1hRM09pY2FYNlZ5NDBOVWdENHV4eXNBQUQycFZwK2U0cnBSaWN5M1Z1WU9TMmdlQyt2Yjc5MTI0UWx5VEFFQWdENUtKeHpIK0tvck56NUVnNnczSmszZ3JKSGpGUUNBUGV0ckRhdlZmbm50cUVMMjhxVlpFazV4WUVMejFRTTJIRjhpeHhRQUFPaXp0Rm43RmJueElTcEEzOCsyakI4cHh5c0FZTGgxTnk4NXhtcTFmWXJyUmlVeVh6OVhIcGJRUEJXMXZUM3hkdTkveURFRkFBQVdRTnAwLzBKdWZJZ0duUTNVMzh1eENnQkEybFJ2a05lTXlyU2hsaVd0UnU3UWhPWmU3d0hqY2VpOVRZNG5BQUN3UUt4V244bHRmb2dHbU5IdXZ0N1hRZVZZQlFBTXQyVGlqTk9zZGlKNTNhaEs5cXZuNUE1TmFKNmE5RDdIQThZQkFCZ2dvOVh0Y3ZORE5NaXNkbTdOUmtZV3liRUtBQmhlV1RheXlHcDFtYnhtVktabUxVdTIxZk9ISmpUbm9wWjNZM2JuT0wrZUN3REFvTncxOFl6ampGWW10d0VpR21ER3I3MUpqbFVBd0hEYnEwZWZWK1VmU0xGWG41VTdOS0c1RjdXOUg4YmgrRlBsZUFJQUFBdklibkIrd1ZUMDEyS29uQmxmcGJGZlk1TUlBUGh2Qi82eExIQW41VFdqU3BtdHEzTUhKelMzNHJDK3E3Tmo3VEk1bmdBQXdBS3pUZmRDdWZraEdtek9WK1E0QlFBTXQxU3J0K1N2RjlYSmZtbDU3dUNFNWxiVWJuVGk3V3QvV1k0bEFBQXdBR2xRNFYrTW9WTFcwZXBWY3B3Q0FJYVg4V3ZQTXI2VHlPdEZsVEkzbnA4N1BLSFpGN1c4L1Vub3ZVNk9KUUFBTUNBbWNEOHFOMEJFZzhwbzlYQjNvM09pSEtjQWdPRjA0Q0hqZ1ZvdnJ4ZFZ5bDYrTkV2Qy9BRUt6YTZvNVhXVDBQc0hmcmdFQUlBQ3NiNzZsdHdFRVEwcXE5MEpPVVlCQU1NckRkU0xxdnlROFY3bTYrZm1EbEJvOXNYdHh1ZXpkU09MNVZnQ0FBQURrbTBaUDlKb0o1S2JJS0pCWmZYb0MrVTRCUUFNcDJ6VDJQR3ByNzRucnhXVmFrTXRTMXFOM0FFS3piS3djVTBXMW82V1l3a0FBQXhRTW5IR2FVYXJmYm1ORU5FQXN0cTV0N3Q1eVRGeW5BSUFobE9xM2IrVzE0cXFaYTg5TzMrQVFyUEt0TDFiN3R1eGhxL3VBd0JRTkh2MGFGMXVnb2dHMkVma0dBVUFES2YwTXZkTTQ2dDBpbXRGZFdxcUxObTJKbmVJUWpNdkRyMDdIcDU4L2hQbE9BSUFBQVZndGZ1SHVZMFEwUUF5V3UzZkV5dzlWNDVSQU1EdzZUMWtQQTNjZjVmWGlxcGxyMXFSTzBTaG1SZTF2UjhtMzduZ05EbU9BQUJBUVZpdFBpQTNRa1NEeVBqT3pzd2ZPVUtPVVFEQThFa0Q5MlVtcVBaRHhudVpXMWJsRGxKb3BqVit2THUxVnNreEJBQUFDaVRSemxma1JvaG9FSFcwZXJjY253Q0E0ZFBkNkp5WSt1NS95dXRFMWJKWExwdmlJSVZtVXR6MkhveTJONWJMTVFRQUFBcWs5eE8wTmxEM3ljMFEwVUpuZkdldnZXejBPWEtNQWdDR2p3MmNmNURYaVNwbWJqZ3ZkNWhDTStyQkpQUld5dkVEQUFBS0ptb3VmN0xSemg2NUdTSmE2R3pnM2l6SEp3QmcrSFNhN3RLaDJKdHNITTJTc0NFUFUyaWF4ZTE2RkxYcXo1WGpCd0FBRk5DZURlNVliak5FTklnQzlRWTVQZ0VBd3lYTFJoYW5XbjB0ZDQyb1lHYkxPYmtERlpwMkQrd082dzA1ZmdBQVFFRjFtclhmbHBzaG9vWE9CTXAySjVhY0tzY25BR0M0bUVEOWpyeEdWTEptTFV0dXI4c0RGWnBHY2J0K1Y2ZGRINVZqQndBQUZKZ04xSHR5R3lLaWhlOXFPVFlCQU1ObDEwVHRDYW52L21TS2EwVGxzbGVmbFR0VW9lblUyR0crNnoxVGpoMEFBRkJ3UnJzYjVZYUlhS0hyQkxWWHlyRUpBQmd1YWFEK1NWNGZxcHJadW5xS2d4VTZWRkhMdS9IaHllYy9VWTRiQUFCUUFxbFdkOHNORWRGQ1pyVGFsZm0xeDhteENRQVlIbnNDNTF5ajNYM3lHbEhGN0pYTGNnY3JkSmhhM3VidXRndFBrT01HQUFDVXdFTWJWanplYUtjak4wVkVDNW5WNmd0eWJBSUFoa2QyeWRoUjFuZHZsdGVIcW1adU9DOS91RUpURnJXOGJqTHBmVFlMYTBmTGNRTUFBRXFpRTZoUnVTRWlXdWoyTnQwTDVkZ0VBQXdQMjZ6OWtidzJWTFlObzFrU05uS0hMSlR2d01GVHUvRi9zM1VqaStXWUFRQUFKWkxxMFYvUGJZcUlGakRycXgvdC9OQ1NZK1RZQkFBTWgranlwVS9wZmYxYVhoK3FtdGx5VHU2UWhmSkY3ZnJldU9XOUpjdEdGc2t4QXdBQVNzYjQ2dTF5VTBTMHdQMnpISmNBZ09HUWpZd3NTclg2OUJUWGhtcldyR1hKdG5ydW9JVWVXOVNxcC9IazJ0K1Y0d1VBQUpTVTFlcXkzTWFJYUlFeVd1MVBmSGRNamtzQXdIQXdFKzY0OFZWWFhoK3FtcjFxUmU2Z2hSNWIzUEoyeDJIaklqbFdBQUJBaVJsZjdaQWJJNktGeWdUcU8xbkdjeHdBWUJoMU55ODVwcU9kdHJ3MlZEbHo4NnJjWVFzOXBwOGtkNnc5VDQ0VkFBQlFZdDJybDU5Z3RiSnlZMFMwVUZtdDNpM0hKUUJnT0tTQmVyTzhMbFE1dTJtcFBHaWhSeFcxdmUvWmNIeUpIQ2NBQUtEazdFUnR5VEI5MUoyS2xmR2R2Vll2ZTdZY2x3Q0E2ak5hblc1OEo1SFhoaXBucmo4M2QrQkNQNjFWdnpVT3g1OHF4d2tBQUtpQVZLdGZsaHNqb29YS0J1N052UWZOeW5FSkFLaTIzcStYZGJScXl1dENwVnRmeTVKV0kzL29RbG5TOHI3UzNiSG1SRGxPQUFCQVJhUzY5cWJjNW9obzRmcFRPU1lCQU5VWFQ3ai93d1REOWNscisrV3o4NGN1bE1XaGQxa1dYbnkwSENNQUFLQkNrc0Q1aE53Y0VTMUVSaXNiTlpjL1dZNUpBRUMxZFQrNy9JUTBVSGZLNjBMVk05OWVuVHQ0R2VhaWx0ZU53OFlITS8vaUkrUVlBUUFBRldPMWM2dmNIQkV0U0lHNlJvNUhBRUQxOVg1b0luZE5xSGoyUzh0eWh5L0RYTlN1NzQxRDcyMjlyMS9LOFFFQUFDb204MnRIRyszRWNvTkV0QkFadi9iYmNrd0NBS290MVV0ZG81Mk92Q1pVUFhQRGVia0RtR0V0YXRYVE9QUitYNDROQUFCUVVjYXZQY3NFYXIvY0lCSDFPNnZWcnZzMk9qeFlGQUNHU0xadVpIR3FuYS9JYTBMbDJ6Q2FKU0VQR2o5UXk5c2R0OWYrc2h3YkFBQ2d3dllHem5Oekd5U2lCY2hxZDBLT1J3QkF0Um5mL1UxNVBSaUc3TFhuNUE5aGhySFErNitrM1RoZmpnc0FBRkJ4Tm5CZkp6ZElSQXVSMWFNdmxPTVJBRkJkdXk1ZGRrb2FPRCtXMTRQSzExUlpjdHVhL0VITWtCVzN2QitrZDR5N2Nsd0FBSUFoa0FicW4zS2JKS0orRnpnLzdtNWVjb3djandDQTZqSzY5cUhjOVdBSXNwdVg1dzVpaHE2dzBVcDJySG02SEJNQUFHQklXTis1VG02U2lQcWRDZHlQeXJFSUFLaXVQUnZjTWFQZGZmSjZNQXlaYjY3TUg4WU1VVkhZK09hdWNOVVQ1SmdBQUFCREl2TXZQc0lFYXBmY0pCSDFNK09yYmpKUld5bkhJd0NnbXJKTHhvNnl2bnV6dkI0TVJSdUgrMEhqdTF2ZTVudTJqaDB2eHdRQUFCZ2lzVjk3cXZHZHZibU5FbEUvODlYM2VnZWZjandDQUtySityVS95bDBMaGlUNzFXRiswSGpqODJGWU8xcU9Cd0FBTUdUTWhMdGFicEtJK3AwTjFIdmtXQVFBVk5PQmYralN3L3NwNjJGODBIalU4cnFtN1gyWWYyZ0NBQUFIZEhUdDkrVW1pYWlmSFhqZXg0VGp5TEVJQUtpbU5IQStLNjhGdzVMOTB2QTlhRHhxZWZ2anNMRXV5MFlXeWJFQUFBQ0dsTlh1KytSR2lhaWZXZTNjeG9ZVUFJYUREWnpuOXA3eko2OEZ3NUs1WWJnZU5CNjE2M3VUOXRvM3lIRUFBQUNHbk5IdVpybFJJdXB6YjVIakVBQlFQZG1XMDQ4MWdUczV4WFZnT05vd1hBOGFqOXBleDdRYnI1TGpBQUFBRExsc1pHUlJxcDE3YzVzbG9qNWxBNVVtWDNDZUxzY2lBS0I2VE9EK2hid09ERlAySzJmbkRtaXFXaFI2U1JLdS9SVTVCZ0FBQUVhNjY5MG5HdTNza1pzbG9uNWxmZWM2T1E0QkFOVmpKODc4UmFPVmtkZUJZY3A4ZTNYdWtLYUt4V0g5SWJ0ai9MbHlEQUFBQUJ6UWFZNnVrQnNsb241bWZmZlZjaHdDQUtxbDkxdy9NNkd1a05lQVljcGVzU3gzU0ZQRjR0RDdTZEphZTU0Y0F3QUFBUC9OQk80cjVXYUpxRitad0ltekRTc2VMOGNoQUtCYTBtYnRWMHd3dkE4WjcyV3VQemQzVUZPMW9yYjN3OTFob3liZmZ3QUFnTWV3Z1hxWDNDd1I5U3NUdUpmTE1RZ0FxSmJ1UnVmRU5IRHVrdGVBb2FwWnk1THQxWDdRZUJ4NjN6SHQ1NTB1MzM4QUFJQ2NqcTkwYnNORTFLZVN3SDJaSElNQWdHcXhnZnA3dWY0UFcvYXFGYm5EbW9xMUxkcCt3VlBrZXc4QUFEQ2xKRkRmbHhzbW9yN2txL3V6VFdQSHl6RUlBS2lPYU1KWnhnK1pxTXpjZUw0OHJLbE1VZGo0Wm5ibk9GK2hCd0FBMDNQLzU1YWNaSHlWeWcwVFVUK3lnZnFNSElNQWdPckkvSXVQU0xYemRibitEMTBiUjdNa3pCL2FWS0t3Y2MyOTJ5NDhRYjczQUFBQUI1WHFwYTd4aC90aG9MUXc5UjQ2dXpjWTVTZVlBYURDT2szM2QrWDZQNHpaYTgvSkg5cFVvQ2owMW1maHhVZkw5eDBBQU9DUWVyOUVJemRNUkgzcTdtenIyRkZ5REFJQXFtSDNwV2MreWZycS9pblcvNkVydVhWTjd1Q216RVV0cjV1RTNtZXlMZU5IeXZjZEFBRGdzSXp2L2grNVlTTHFTNEg3WVRuK0FBRFZZYlQ2V0c3dEg4THNGY3R5aHpkbHJuZndGTGU5RDJmclJoYkw5eHdBQUdCYVVxMCtJemROUlBPZDBXcC9aMFB0TERuK0FBRFZzQ2R3MXZUV2VybitEMlBtdW5OekJ6aGxMV3A1KzVQUSs5c3NHMWtrMzNNQUFJQnBNNzVxeVUwVDBYeG5BdlVkL3NVVUFLb3A4MnRIRzkvZEp0ZitvYXlwc3VUMmV1NFFwNHhGWVgxZjNHcThWYjdmQUFBQU01SnRPZjFZbzVYSmJaeUk1cm1PVnUrVzR3OEFVQTJwVm44cTEvMWh6VzVlbmp2RUtXTlIyOXRqZDNoL0pOOXJBQUNBR2JNVFovNGlINUduZm1kOFo2OWRQL29jT2Y0QUFPVm5MaHQ5cGdtY1dLNzl3NXI1eG5tNWc1eXlGYmZyMGU2dzhYTDVYZ01BQU15S0RkeGZrcHNtb3ZuT2FyV1ZaMFVBUVBWa0l5T0xPb0VieUhWL2FGdGZ5NUpXSTNlWVU2YWkwTHM3YWEwOVQ3N1hBQUFBczhiSDVHbGhjdjljamowQVFQbWxnWHFSOFZVM3YrNFBaL2FxRmJuRG5ESVZ0YjFia2gxcm5pN2Zad0FBZ0RreGdicEVicHlJNWpQanE3VGJkSjhteHg0QW9OenUvZXp5RTFLdHZpL1gvV0hPZkhObDdrQ25ERVV0cnh1M0c1ZG1kNDRmSzk5bkFBQ0FPYk8rK3BiY09CSE5aelpRWDVQakRnQlFmdFpYNzVaci9sQlgwcS9jeFcydlk5cmVtL2w2UEFBQTZJdXRsNHdkWmJRVDVUWlBSUE9ZOWQxWHk3RUhBQ2kzVkovcEd1MTA1Sm8vek5tcno4b2Q3QlM5T1BUK0syNTV2eVRmWHdBQWdIbVROSmM5dzJpMVQyNmVpT1lybzUxNDE2WExUcEZqRHdCUVh0bTZrY1ZKNEY0cjEveGh6M3lyWEYrNU0rMzZUYWJsUFZPK3Z3QUFBUFBLQk1xVEd5ZWkrY3o0YXBNY2R3Q0FjdXNFN2l2bGVqLzBsZWdyZDFHcnNUOE92WTkwZDE1MGpIeHZBUUFBNXAzVnRUL01iWjZJNXJObTdlVnkzQUVBeWl1N2N0a3AxbmQva2x2dmg3enkvTXBkL2FFb2JMeFN2cThBQUFCOVl3UDFRYmw1SXBxdmJPQThtRzBhTzE2T093QkFlYVZOOVU5eXZhZVMvTXBkcTM2ckRjZVh5UGNVQUFDZ3IxS2UxMEI5ekdyMzgzTE1BUURLSzVtb3JUU0IyaS9YKzZHdjRGKzVpOEw2UGhNMlBzalg3QUFBd0lMclBTelUrdXIrM0FhS2FKNnlXcjFBampzQVFEbGxsNHdkWlFPMVZhNzFwREs3ZVhudXdLY3d0ZW8vaXR0cmYxbStud0FBQUFzaWFpNS9zdkdkdlhJRFJUUXYrZXBIT3orMGhIOWhCWUNLc0UzM2YrZldlanFRdWY3Yy9LSFBnSXRhWGpkcWU1dDI3MnljS3Q5TEFBQ0FCYk1uY002Vm15ZWkrY3Y5VnpubUFBRGxsR3gwbm01OHRUdS8xbFBhVkZteXJaNDcvQmxvb2ZkdzNQYitJTXRHRnNuM0VnQUFZRUdaQ2ZXcTNBYUthQjR5dnVyMm5nc2l4eHdBb0pRV1dhMitJTmQ2ZWlSN3hiTDg0YzhBaTBOdmk5MHgvZ3Z5VFFRQUFCZ0lHNmozeUEwVTBYeVVCT3I3VzlhTkh5bkhIQUNnZkhyUDcrdjlvNEpjNittUjdKWnpjZ2RBQXluMEhrN2FqVGRrMmJyRjhqMEVBQUFZbUU3Z1hpNDNVRVR6VVNkdy8xR09Od0JBK2R5emFleDQ0enM3NVRwUFA4L2NzaXAvRUxTQTlaN3RsTFRyMS9KcEp3QUFVRWhXcTd2bEJvcG9yaG10OW5VQ05TckhHd0NnZkZLdC9rcXU4L1NvTm96MlBuR1VPeEJhd0I3ZzJVNEFBS0N3ZGwyNjdCU2puVTV1RTBVMHg0eDIybXlDQWFEOFVxM09NTDVLNVRwUFA4OWV0VUllQmkxSVVjdmJINGVOaWVoN0Z6eEZ2bThBQUFDRjBXbTZTK1VHaW1pZWVyc2Nid0NBY3NuV2pTdzJ2cnBxaWpXZUhwVzUvdHpjd1ZDL2k5dmU5K0wyMmhmSjl3d0FBS0J3MG1idDVYSURSVFRYakhiMjJJa3pmMUdPTndCQXVTUVQ3Qk9tVTNMYm10emhVTCtLV25VYnRSdnZ5ZTU1OGZIeS9RSUFBQ2lrdE9tK1EyNmdpT2FhRGRUV2JJU3YzQUZBbVdYKzJNbHBvTzZSYXp5Sk5pN004NTU2RHhTUHc4WlhINzU5alNQZkt3QUFnRUt6V2wyVzIwUVJ6YlhBZmFNY2F3Q0FjckZhZlNDM3ZsTXVlM1gvbi9jVXRiMGZSaTN2TjNpV0lnQUFLQ1VUcU8vSVRSVFJYT285bExaNytWSWVmQW9BSmRZSjFObEd1L3ZrR2svNXpOZjc5N3luT1BSTTBtNjhwM3Z2aFNmSTl3Z0FBS0FVdXA5ZGZnSy9Ya1B6blEzVTErUllBd0NVUjdabC9FaXJuUnZsK2s1VGwyeGRuVHMwbW10eDZPMVBRdStLWGEwMXo1SHZEd0FBUUtuODlLZVR1M0lUUlRTWGJPQytSbzQxQUVCNWRKcnVxK1hhVGdkcGZTMUx3a2J1OEdndXhXRmpoNzJqY1JIUFRnUUFBSldRTnQzL2tkdEVFYzBocTUwNDI3RGk4WEtzQVFES29kdGMvbVRydXcvSjlaMm16bDY1TEhkNE5Odml0dmRnTXRsNFk1YU5IU1hmRndBQWdOSktBL1ZtdVlraW1rdWRRRjBweHhrQW9EeFNyVDR0MTNZNmVQYkxaK1VPa1daYTFQYjJKTnU5aiszZTJUaFZ2aDhBQUFDbGx3VHVKK1VtaW1ndWRRTDNsWEtjQVFES1lZOVdhL2s2L3N5YXk4UEdvNWJYalZ1TnIzZStVMThoM3dzQUFJREtzSUg2dHR4RUVjMDJxOVd1N3RYTCtUVWVBQ2loN0ZPbkgydTAwNVpyT3gwNmM5UDV1VU9sNlJTMTZuY21ZZVBsV2Naem5RQUFRSVYxTnk4NXh2aE9JamRSUkxQTkJxNHZ4eGtBb0J4U3JkNGkxM1U2Zk1tMmV1NWc2VkRGN1hvY2g0MTEyVDFqeDh2M0FBQUFvSEt5VGJWbkdhMzJ5MDBVMGV4elhpTEhHUUNnK093RzV4ZU1WaWEvcnRNaGEwNy9sKzZpME5zZnQ3M0FoUFZueWRjZkFBQ2dzbXl6ZGtGdUUwVTB5MnlnN3V0OVpVT09Nd0JBc2ZXKzltVUM5M0s1cnRNMDJqaWFKV0grb0dtSzJqYjBMcEN2UFFBQVFPWFp3SDFkYmhORk5NdXNWcCtXWXd3QVVIekpSTzFYVE1CRHhtZlZwcVh5a09teHRieUg0N2IzNWl3Yk8wcSs3Z0FBQUVNaERkUkhjcHNvb2xsbTllano1QmdEQUJUYmZSdWRFMVBmK1lGYzAybDYyU3VtUG56cWZjWE90RDAvMmJIbTZmSTFCd0FBR0NvMmNLK1hteWlpMldRRGRVL20xNDZXWXd3QVVHeWRwbnFQWE5OcCt0a3ZMY3NmUExXOTc4Vmg0eUw1V2dNQUFBeWR6TC80Q0tQVkxybUpJcHBOUnJ2L0tzY1lBS0RZT29FYU5kclpJOWQwbWtHUCt0cGQxUFk2U2J2eDkvZHM1VmZzQUFBQUR1ZzIzYWNaN2U3TGJhS0lacGp4VlRlWnFLMlVZd3dBVUZ5WlAzS0U5WjNyNUpwT004dHNITjBmdGJ4dTFQWnVpVnYxRmZKMUJnQUFHR3Btd2wwdE4xQkVzeXBRZDJaYnhvK1VZd3dBVUZ5ZFFQMU9iajJubWRkVVdiemw3QjkyTjY4OFNiN0dBQUFBUTg4RzZuL2xObEJFczhnRzZ2MXlmQUVBaXF1NzNuMmlEZFI5Y2oybjJXZDk5VzA3VVZzaVgyc0FBSUNoWm4zM2ZYTGpSRFRUVEtEMmQ0S2x5K1g0QWdBVVY2cmRmNVhyT2MwOTQ2dmRObkJmeDZlQkFRQUFmaXIxMVZWeTAwUTAwMHlndnBObEk0dmwrQUlBRk5PZVFKMXZ0Tm92MTNPYXY2eFdXMDNnck1sR1JoYkoxeDhBQUdCb1pObklvalJ3Zml3M1MwUXpyZE4wLzBhT0x3QkFNV1ZieDQ2eWdYT2JYTXRwL3VzZDhObkFEZEwxN3BueWZRQUFBQmdLdXk4OTgwbjh0RExOTmFQVnZuVENjZVQ0QWdBVWs5WHVuOGkxblBxYjBVNG5DZHhQR3ExT2wrOEhBQUJBcFhVQ2RiYmNIQkhOTktQVjdiMVAwY254QlFBb25tVGlqTk9zcjNiTHRad1dKaE1vbXdicUVxdVhQVnUrTndBQUFKWFVhYnEvS1RkRlJMUG83WEpzQVFDS3lXcjFoU25XY1ZyZ2VwK0Vzb0h6MmQwVHRSclBoQUlBQUpWbUEvZHY1R2FJYUNiMXZyYkpWd2dBb0J5c1ZpOHdnZXJLdFp3R1YrK3I2OFpYbTR3ZXJXZnIrT0VPQUFCUVFkWlhXbTZDaUdaUzc1ZDgrQmRiQUNpK3V5YWVjVnp2bDBubE9rN0Z5V3JueGlSd1g3YjFrckdqNVBzSEFBQlFXdFozZmlBM1BrUXpxL2JuY2x3QkFJb25iYXEveksvaFZOQytuemJkUDh2OHNaUGwrd2dBQUZBcTkzOXV5VW05NXcxTXNlRWhtbFlIZnJsbm8vTjBPYllBQU1WaTE0OCs1OENEcnFkWXk2bTRtZDZENFFQMVQrbGw3cG44c0FjQUFDaWxkUDJvNHJrUE5NZHVrT01LQUZBc3ZhOUdHOS81MGhSck9KV2szbk9oMGtCZGsycjF5OW1XOFNQbGV3d0FBRkJZcVZZdmxac2JvcGxrQS9kMWNsd0JBSW9sYmJxL0p0ZHZLblhmVHdQMTVtVGlqTk40UURrQUFDaThWTHR2bTJKRFF6U3RqRlkyYWk1L3NoeFhBSURpNkc1MFRrd0Q1eTY1aGxQNU03N3FHcTN1U0FQM1gzb0hqTjJKMmhQNGFoNEFBQ2djRzdpZmx4c1pvbWtYdU5mS01RVUFLQmJiZFA0aHQzNVRKVE8rczlkcTUxWWJxTCszZ1hwK2QyTFZjWEk4QUFBQUxEampxNWJjdUJCTk42dmRQNVJqQ2dCUUhOR0VzNngzSUNIWGJ4cU9qSGJpMUhlK25BYnVHenROZCttV2RUd3JDZ0FBTExEZXY0WVpYNlZ5bzBJMG5ZeFdwdmZ4ZmptdUFBREZrR1VqaTFQZnVVNnUzelRVM1owRTZsT2RRTDJpdTk1OUlsL1JBd0FBZldmMXNtY2JyZlpQc1RFaE9ueSt1a3FPS1FCQWNSamYvZDNjMmszMDA2eDI5dlIrc1RadHFyL3NORWRYWlA3RlI4Z3hCQUFBTUdkV2o3NVFia1NJcGxzbmNIOVBqaWtBUURIMFB0V1NhdlZmY3UwbU9saldkLzh6RGR5UHBscjljclpwN0hnNXBnQUFBR1lsYmJwL0pqY2VSTlBKYWlmSy9MR1Q1WmdDQUJTRDZmMzYyUlRyTjlGMDZsM25POXJkMk5IcVZic3ZQZk5KMlFoZnp3TUFBTE9VQnVvU3Vka2dtazdHVjV2a2VBSUFGRU15VVZ2SjErcHB2akxCZ2EvbmJiR0JlbTB5Y2NacFBDY0tBQURNaU5YdVRYS0RRVFNkekVUdHQrUjRBZ0FNWHJabC9FaXIxVmE1YmhQTlIwYXJmVmFyRzZ5dS9jbUJneWcrRVFVQUFBNmx0emsxMm9ua3BvTG9jRm10SHU1dWRFNlVZd29BTUhoV3F6K1c2elpSUCtvZFJCMzRSRlN6OWtlOXIrYkpzUWdBQURCaUxodDlwbjFrMDVEYlRCQWRLcXRWVTQ0bkFNRGdkUzlmK2hTajFTNjViaFAxTzZPZGpnblVsU2FvWGN6RHlnRUF3SDh6V3EyVkd3ZWk2WlEwYXkrWDR3bm9sOTZ6UlV4WWYxYmM5dDRTVDNybnlQODdnSit6Z2ZOWnVXWVRMWFEvUFFEOW1KbHdWMmZaeUdJNVRnRUF3QkRwZlVSYWJoYUlEcGZWYWxmM3M4dFBrT01KbUcvWkR4dW54QzN2RCtKVy9ib29yTytMMnZXOTBmWUxuaUwvY3dBZVlRUG51Y1pYWGJsdUV3MHlFNmp2cEUzM0wrS20relE1WmdFQXdCQXdnZnYvNUFhQjZIRHhsVHYwVS9ldVZjZnRicTE5V2RUeU5zU2haNUsybC8yc09HenNrUDk1QUkvb2JsNXlqTkZPVzY3WlJFWHB3TmZ5dEx2UjZ0RVg5cDQ3S3Njd0FBQ29xRFJ3cjVVYkE2TEQ1N3hFamlWZ0xyTHM0aU9pVnYyNXllVGFUOFJoL2FGSEh6ZzlwckQrY2ZuL0MrQVJxYTY5S2I5ZUV4VzBRTjJaYXZYVzNSTkxUcFZqR1FBQVZFaTJibVN4MWM0RHVjMEEwU0d5Z2ZOZ2QyTFZjWEk4QVRQVlc0UGlWbjFGRk5iL01Xclg3OG9kTkUyUm1Xejhwdnp2QVRBeWttMnFQY3RvWmVTYVRWVDBEb3picHZQWlBZRnpidS81Zm5Kc0F3Q0Frb3VheTU5c2ZHZXYzQVFRSFNvYk9GK1VZd21ZcmdNUERtK3ZQajBPdmJmRkxTK1VoMHVIcXZlOHAzalM0M2tod0JSNlg0ZVc2elZSbVhya1dXWHU5V25UL1RXK2tnY0FRSVhzV1Y5YktTLzhSSWVQcjl4aDVycmhMejBoRGh1dmlkdmU5VkhMMnk4UGxxWVR6M3NDcHBZRzZrWDV0WnFvMUgzZk5tdXZ6L3phNCtSNEJ3QUFKZFBSNmxWVFhPeUpEaHBmdWNOTVpGdkhqay9DeHN1anRyY3BhdFZUZVpnMDA2S3c4YS95ZndNWWR0bW1zZU5UWDMxUHJ0ZEVsY2hYOTl0QXZYUDNwV2MrU1k1OUFBQlFFbGFyOStZdThrU0h5R3IzODNJY0FZKzJkZXZZVVZIb1haQzA2NStLdy9vdWVZQTBsM1p2ci8rYS9OOERobDBhdU8rUWF6VlIxVEsrazloQXZUL1o2RHhkemdFQUFGQnd4bGViNU1XZDZGRDFmaHBaamlNZ3kwWVd4KzIxWjhmYnZROUVvWGUzUERTYWo2SzJ0K2ZoeWVjL1VmNXZBOE1zMWVvTTQ2dFVydFZFVmMxb1pVM2cvb3ZaTVBwTU9SOEFBRUJCcFZyZExTL3FSQWZMQnVxKzdGT25IeXZIRVlaVDc4SGhkcHYzaTZiZCtNczRyRS9LdzZKNUwvUzJ5ajhETU95TTczeEpydFZFdzlEUERxR1M1ckpueUhrQkFBQUtKTHR5MlNrbWNQYklpem5SUVF1Y3o4cHhoT0d6KzliR3FVbTc4Y2RSMlBqbWJCOGNQcHVpbHZkZStXY0JobG1xMVV0ejZ6VFJrUFd6citObG0zZ21GQUFBaGRScHVrdmxCWnpvVVBHVnUrR1YzVE4ydkdsN3Y1R0U5U3VqdHRlUkIwTUxrZDFSZjY3OGN3SERxdmNMWUduZzNDWFhhYUpoeldyMWNPL0I1UHc2SGdBQUJkTUoxQ3ZraFp2b29QR1Z1NkhUZTNDNG5WeDdZUko2bjAxYTNzUHlNR2doaTlyMXVIc1h2N0lJL0l6MTNiL0xyZE5FMVB0VjNoL2JRTDEyNnlWalI4bDVBd0FBQm9CZng2RVp4VmZ1aGtMdndlSEpqc1pZSERiK1g5S3UzeXNQZ1FaVzJMaGEvbG1CWVpXdUgxVjhiWjdvMEpsQTNaRUc3b3Q3enllVWN3Z0FBQ3dncTkwSmVhRW1PbGg4NWE2NkRqdzR2UFc4NThTaDk0NGs5TzdJSGZ3VW9DaGMreWI1NXdhR1VXKytwdHI1aWx5amllZ2dCZTYvcHh0ck5UbVhBQURBQWpHQitrN3VBazAwVlh6bHJwS2liYXVmbkV4NnJ6TXQ3OGFvNVhYbGdVOVJpa0p2ZjdxendZMEQwUHZLdkZhL2tWdWppZWlROVQ0cGFMVDdvVjJYTGp0Rnppa0FBTkJIM2M4dVA4RUdLcFVYWjZJcDR5dDNsWkdGNDQ4ejRkcmZTbHJlNXFqdDdaRUhQVVVzYW5uM1pObTZ4Zkx2QWd5YkIvMW5uNXdHNnA3Y0drMUUwOHI2N2svTWhIcFZ0bTZFYXdvQUFBc2hYZStlYVh6VmxSZGxvcW5pSzNmbGxvVzFvK093Y1ZIU2JudytidGNqZWJoVC9CcWZsbjhuWUJqMWZrNWVyczlFTkp1Y3IzYzJPTXZrSEFNQUFQTXNiYnIvSTM4aEpwb3l2bkpYUXIxUENpV2h0ekp1ZXg5TzJvMGY1dzkweXBOcHIzMkYvUHNCdzZZVExGMXV0Tm8zeFJwTlJMUElhS2RqZmZYZXV5YWV3UytwQWdEUUw2bFdiNVVYWWFJcGEvS1Z1N0xvUFlqNDRXMk5NNU8yOTg1NHNyNVRIdUtVc2JqdDdjbnVHSCtTL0xzQ3d5Yjkwakt1MjBSOXlmbnVYajM2UERubkFBREFQRWkxKzhuOHhaY29ud25VNzhqeGcyS0p0cC8vbEtUZGVFUFVidHhjNUFlSHo2YW9YYjlKL24yQllaTnRHVDh5Q2h1M21HK2NsMXVqaVdqdUdhMzJwOXI5Tng1SURnREFQRE8rdTAxZWVJbW15bXIxQWpsK01IajM3Vmh6WXR4dXZDcHBONjZPd3ZwZWVXaFRuUnJ2bG45M1lOajBmcFh5WjNQQ2ZITmxsamJ6YXpVUnpVdDNwNEY2a1p5REFBQmdGaksvZHJUeG5XU0tDeTVScnM0RUQrUXNpZ01QRG0rdi9lVTQ5QzZMMi9VNGYxQlRyUjc1RkZmamZQazZBTVBrZ1piM1RQbERBZWJHOHptQUl1cFR2VTlCbVVCOS9QN1BMVGxKemtjQUFEQUQ5akxuRng3NWVISCtna3NrNjA2Y2Nab2NRMWc0dlFlSG04bTFxK1BRKzBqU3F0OG5EMmdxM2dQWjFyR2o1R3NDREpPbzVXMllZbTVrNXVaVldkcXM1ZFpzSXBxZmJPRGNaUVBudVhKT0FnQ0FhYktCZXI2OHdCSk5WZStRTW1vdWY3SWNRK2l2M29QRGQyOGZkM3RmT1l0Qzczdnlwbk5ZaXNQR2hIeHRnR0dTdE9vdmtmUGkwWmxiVm1YcGVnNmdpUHBWN3hjbU8xcTl0L2V0QVRrL0FRREFZZGpBZloyOHVCSk5WZTluaUxzVHRTZklNWVQraUNlOXB5V1RqVGNtcmZxM283QmFEdzZmVFhHci9ydnlOUUtHUmUrNWJsRzdmcGVjRnpLemRUVUhVRVI5emdicTIrbEVyU2JuS1FBQU9JUTBjUDlGWGxTSnBvckRwLzU3Y09zTFRvNUQ3L2ZpbHZlVktLenZremVXdzFyVXJ1L3RIY2JKMXdzWUZrblllSitjRndmdDFqVlp1bUUwdDRZVDBmelZlMTVxSjNCZjAvdDBzcHl2QUFCZ0NxbDJyNWNYVktLcDZuM2N2RHV4NUZRNWhqQTMzWjBYSFpPRWEzK2w5N1d5WVhodytDemJKbDgzWUZqRTdiVm56L2d3bWdNb29nWEphdldGTGc4akJ3RGcwREwvNGlOTW9CNldGMUtpZ3hYN3RhZktjWVNaTy9EZzhEc2E5YWpkK0dnU0R0MkR3MmRjMUdyOHZYd05nV0dRYlJrLzByVHJOOGs1TWExdVc1T2xHem1BSXVwL3puYzdUZmNjT1g4QkFNQlB4VTMzYVVhNysvSVhVYUtwMjMzWnFKTGpDTlBUKzJoKzFLNlBKdTNHZTZKVy9jN2NqU0pOV2RUeXVnKzN2RFh5OVFTR1FkSnUvTEdjRXpPS0F5aWlCY2xvWlcyZ1hzdlg4QUFBbU1LZXdGa2pMNTVFaDhycTBlZkpjWVJEUzc1endXa21YUHVtcE8zZHhvUERaMTdjOWg3SXRvNGRKVjlYb09xUzIxYWRGcmU4M1hKT3pEZ09vSWdXcnFiNlZIZGkxWEZ5UGdNQU1OU3NWbitRdTJnU0hTS3JuZCtYNHdoNUQ5MDIvdmc0YlB6UE9HeDhOWjdwczFyb01mV2VoU1ZmWDJBWTlNYStuQSt6N3JZMW1kMjBOTGVtRTlIOFo3VnptOVZuUEZ2T2FRQUFocFlOMVArVkYweWlROVVKMUx2a09NSWpEanc0dk4xNGFkeXU2NmhWdDdtYlA1cFZjYXYrdS9LMUJxb3VicTk5a1p3TGM0NVBRQkV0V0Rad0hrd0Q5U0k1dHdFQUdFcXBWbGZMaXlYUm9iTGE1Vk1vaitMN0Z4K3h1KzJ0VGRyZXg1SzI5MER1Wm8vbVZCVFc5MGJiTDNpS2ZOMkJLdXR1dS9DRXFPMTlUODZIZVlrREtLSUZ5MnBuVDZwcmIxcTNibVN4bk9jQUFBeU5iR1JrVWVxN1A1RVhTcUpEWlh5MVE0NmxZWFBnd2VFNzFpNkxRdThmb3JiM3c5ek5IYzFiVWVqZElsOS9vT3FTMFBzN09SZm1OUTZnaUJhNlQzYzNMemxHem5VQUFJWkN0dW5NSnhuZjJUdkZCWkxvb0ZtdHpFTWJWanhlanFkaFlMN3JQVE51TmQ2YXRMM2JjemR6MUsvNG1pZUdTclJ0OWRLbzdlMlpZaTdNYnh4QUVTMW9WcnMzeFg3dHFYTE9Bd0JRZWZFWDNYUGtoWkZvbXIxVWpxZXF1di9HbFNjbG9mZEhjYXQrWGRScTdNL2R3RkhmaWxwZU45bSs1bHo1bmdCVmxXVWppK08yZDcyY0MzMkxBeWlpQmM3NVlXZURzMHpPZlFBQUtxMmphNytWdnlnU0hUNnIxYWZsZUtvYWM5bm9NenRhdmR0Y2U5YVBjamRzdEVEVjc5MnlaZnhJK2Q0QVZXWER4di9NejRNK2QrdWFMTjNBQVJUUlFtVzEyc1dEeUFFQVE4VUc3dC9JQ3lMUmRMSyt1cjg3OFl6ajVKZ3F1MnpkeU9LOWV2UjVIVi9wbjMwbDFYeHJaZjVtalJhbTBQdXNmSStBcXRxOXMzSHF3SDYwNE50cnNuUjlMYmZXRTFGL01vR3p4d2JxdGIzbnI4cTFBQUNBeXVsbzFaUVhRNkxwMWdscXZ5ZkhWRmwxTnpvbld1MytpZEZPK3pGL3o2YktrdHZyK1JzMVdwQjJoNDJYeS9jS3FLcWtYZitVbkFNTG1kbTZtZ01vb2dYTStLcHJ0WHB2N3grKzVIb0FBRUNscEw3ekEza2hKSnB1dllPYTdKS3hvK1M0S3BOMFk2MldhdlVSNDZ2ZDh1L1h5MjVhbXJ0Qm80VXBhdFhUYkh2akZQbWVBVlcwZTN0alBBcTlycHdIQzUyNVpWV1dOam1BSWxySWJLQStrL0VWY3dCQVZYVS90K1FrbzUyT3ZBQVN6YVE5dXZhSGNtd1ZYZWpYams2YnRaZW5XbTNwL2F1ai9EczlPdnVWczNNM1o3UXd4YTNHMStWN0IxVFJuVnZHajAzYTlVazVCd2FWdWZIOEE1LzZsT3NoRWZXMXE3dFhMejlCcmc4QUFKUmVPbEdybWVEUU45NUVoNnYzN0tma0M4N1Q1ZmdxSXVQWG50VUoxTHZTUU4wai94NEhpK2M5RGE2NDNYaXJmQStCS29wRDcvL0k4VC9vekRkWDV0WkRJdXB2VnF0YnVzM2xUNVpyQkFBQXBaWTIzVitURnoyaTJlVjhQZk5yUjhzeFZnUzlqN0duZ2Z0aUU2Z3JqVmI3OG4vMlE4VHpuZ1pXMVBMMjcyNnRWZkw5QktyRzduemVjK0xRTTNJT0ZDRnovYm41ZFpHSStwcngxWTVzVSsxWmNxMEFBS0MwMGtEOXBiemdFYzAycTkySklqMnZJTlhxREJ1bzk2UmEzUzMvck5PTjV6ME5ycWhWdnpQTCtBVWdWRnR2akNjdGI3TWMvMFhLZkcwc3R6WVNVWjhMMUozcGhPUElOUU1BZ0ZKS3RmdTUzTVdPYUE0WjdXNzhpVjk3bkJ4ckMyWFhSTzBKdlo4dHRscmRjTGhuT1UwbisyV2U5elNvNHREN2lIeC9nYXBKd3NiTDVkZ3ZZcjFuMzhuMWtZajZuSzkrMU5sUU8wdXVHd0FBbEk3UlRwaTcwQkhOTVJPNGszdUNwZWZLOGRZdnZRZm5kNXExM3phKzh5VVRPSHZrbjJjdTlaNTVJbS9DYUdHS0p0ZGVLTjlyb0VvZTNQcUNrNk9XZDQ4Yys0VXM5REo3MVlyY0drbEVmYzVYOSs4Sm5EVnkvUUFBb0RTNkU2dU9NNzVLY3hjNW9ubkkrTTdlVkx2L1ppZk8vRVU1OXVaRDlJV2xUK2swM1ZjYjdXN3Uyemp1UGU5cEc4OTdHa2loOS9BOVc4ZU9sKzg3VUNWeDJQaGdidXdYdVZZanMxY3V5NitWUk5UWHJGWVBHNy9Xa0dzSUFBQ2xZTmVQUG1jK3ZwWkVkS2lNZHZaMEFyVSswZXFsMmFiWkh5YjBub3ZTYVk2dU1JODhwK3liUnF2OThuOXIzcnVjNXowTnFxanRiWkpqQUtpU1pIdGpMQXJyKytUWUwzeTMxdytzamJuMWtvajZHZ2RRQUlEU3NzM2FSZkxDUnRUUGpGWTI4ZFZYTzRIN3R5WlFyK2dFWnk3UC9MR1RSMGFtZnFqMHcrdmRKNW9KOVJ0cDAvbUVuY05EdzJjYnozc2FYSEhZZUkwY0QwQlZaTm5GUjBUdHhzMXkzSmVtVzlkazZmcGFiczBrb3Y1bUE3WGI2dEVYeWpVRkFJQkNTd1AzamZLaVJqU0lqRlltMWM0UGU4OGdNNzY3elFiT2JWWTd0eTdJcDVzT2tibmh2UHhORi9XOXFGM2ZtK3hZODNTNVpnRlZrYlFhZnl6SGZka3lONjg2OE5Wa3VXNFNVWC9yN1prNGdBSUFsRXFxMWNma0JZMklmaHJQZXhwa3Q4bjFDcWlLZU5KN1doSTJkazB4N2t1WCtjWjUrYldUaVByZWdRT29RRDFmcmk4QUFCU1M5ZDJiNWNXTWlIN2E1YU81R3kxYW9GcU5kOHYxQ3FpS3VPMTlJVGZtUzV5NTlwejgra2xFZlk5blFBRUFTaUhiTW42a0NaeFlYc2lJNkpIc05XZmxicktvLzBVdHI1dnNhSXpKTlF1b2dxamRlSUVjODZVdjlES3plUVUvWGtJMGdIb0hVSHYwYUYydU5RQUFGSWJaTVBwTUV3ejJlVHBFUlk3blBRMm9WdjFIdlljeHl6VUxLTHZzenZGajQrMk43K2JHZkJYYTNzalNUZndDSHRFZ3NyNzdVQ2RRWjhzMUJ3Q0FRakRyM1hGNThTS2luNWRzVzVPL3dhS0Y2Sk55dlFLcXdFeDY3NWhpdkZjbmZnR1BhSEQ1NnY1MFk2MG0xeDBBQUFiT0J1cTF1UXNYRVQzU3h0RURYeVhKM1Z4UjM5dmQ5bjVWcmxkQTJUM2NYbnRHM0txbmNyeFhMZk90OC9QcktSRXRUSUc2eDI1d2ZrR3VQd0FBREpUUjdvZHlGeTBpT2hEUGV4cE1VZWlaKzI5Y2VaSmNyNEF5eTdLUlJVbll1RWFPOTZwbXR2QUFjcUtCNWF2dmRTOWYraFM1RGdFQU1EQ3ByNzZhdTJBUjBZRjZQeDh1YjZob0FRb2IxOGkxQ2lpN3FPWDlSbTZzVjduUXkrem01YmwxbFlnV0p1T3IxcTVMbDUwaTF5SUFBQlpjdG01a3NkWE9nL0ppUlVTUGxOekc4NTRHMHFUM09ybGVBV1gyMEczamowL2E5WHR6WTczcTNWNC84UFZsdWJZUzBjSmtBL2ZtNUF2TzArV2FCQURBZ3VwOUhOY0V6bDU1b1NJaW52YzBxS0t3dnMvdUdPZFpGYWlVT1BRK0pNZjZzR1J1WHBWZlg0bG93YkphL1ZlcTFTL0xkUWtBZ0FXelozMXRwYnhBRWRFajJhdFg1RzZpYUFGcWVhRmNxNEF5UzNZMHhxS1d0ejgzMW9jb2M5MVlibzBsb29YTEJHcC9wNm5lay9ralI4ZzFDZ0NBdmpPQiszdnk0a1JFajJTdVB6ZDNBMFg5TDJvMy9sNnVWVUJaWmRuRlIwUnQ3eFk1em9jdW52OUVWSXg4ZFZWMkpjK0JBZ0FzTUt2VmUzTVhKU0k2VUhJcnozdGE2S0tXMTAxQ2I2VmNxNEN5U2xxTi95M0grZEMyclo2bEcycTV0WmFJRnJqQS9ZOTAvYWlTNnhVQUFIMWpBblZsN29KRVJGbTZnZWM5RGFiR2o3TXQ0MGZLdFFvb28zalNlMXJTOGg3T2ovUGh6ZHg0Zm42OUphSUZ6d2JPZzNhaWRvRmN0d0FBNklzMFVQZklpeEVScWN4ZXhmT2VCbExvZlVhdVUwQlp4VzN2QzdreFRwbjl5dG01TlplSUZqN2pxN1NqMWF2azJnVUF3THphTlZGN2d0SE9IbmtoSWlLVm1hL3p2S2ZCMUhpcFhLdUFNb3JhamVmbnh6Y2RxTlhJMHN1WDV0WmRJbHI0akZiNzltajFwM0lOQXdCZzNuU0NwY3ZsQllpSUhpbjU5dXI4RFJQMXRTajBUSGZueXBQa1dnV1VUWGJuK0xGeHkvdU9IT1AwODh3dHEzTHJMaEVOSnVPcmJpZFE3OHF5a1VWeVBRTUFZTTQ2Z1hxRnZQZ1FVZTk1VDdVc0NSdTVteVhxYzJIakdybE9BV1VVdDd5MzU4WTM1VEpienNtdnYwUTBzR3lnM3M4QkZBQmczaGxkV3ljdk9rU2tNdnZ2eTNNM1NiUUFUWHF2aytzVVVEYTd3dkVsY2F1ZTVzWTM1V3MxTXJ1SnI5OFJGU2tPb0FBQTg4NXFkMEplY0loSVplYTZzZnhORXZXMUtLenZNKzNublM3WEthQk1lamRzU2R2N2R6bSs2ZUNacmF0emF6QVJEVFliT1A4ZzF6Y0FBR1l0MWM1MzVjV0dpTlNCbXlGNWcwUjlMcXh2bDJzVVVEWlJ1M0Z4Ym16VFliTmY1ZXQzUkVXcTl3d29vOVZmeVRVT0FJQVo2MTY5L0FTam5ZNjgyQkFOZmV0ckI3NEtJbStPcUw5RjdjWjc1RG9GbE1uOU8xZWVGTFc4ZStUWXBtbkVyOThSRlM2ajFYN2JyTDFlcm5VQUFNeklibjJtMi90WERYbWhJUnIyN0dhZTk3VFFSUzJ2bSt3WVAxZXVVMENaeEczdkEzSnMwL1F6Ti9IcmQwUkZ5MmgzWCs4SGl1UjZCd0RBdEtWNjlDWHlBa05FS2pOZjQzbFBDMS85M216TCtKRnluUUxLSW02dlBidjMzTEw4MkthWlpLODVLN2NtRTlGZ00xb1pNK0dPeTNVUEFJQnBTYlY2cTd5NEVKSEt6QzJyY2pkRTFPZEM3OS9rR2dXVVJaWmRmRVRVOHI2Vkc5YzA4MjZ2SC9qcXMxeVhpV2l3V2UwOGtLNGZWWEw5QXdEZ3NGS3RQaTB2TEVSREg4OTdHa3l0dFMrUmF4UlFGbkhZZUUxdVROT3NNemVjbDErYmlhZ0FPZDk5ZUwzN1JMa0dBZ0J3U0ZZN3QrVXZLa1REbmIxeVdlNUdpUHBiM0s1SFdUaitPTGxHQVdVUWJULy9LWEhiZTFDT2E1cERvWGRnTFpick14RVZJTis1THZOclI4dTFFQUNBS1hVM0x6bkdCTXJtTGloRVExN3Y1NzV6TjBMVTMxcmVacmxHQVdXeGUzdmowN2t4VFhQT2JGMmRXNStKcURCOVhLNkZBQUJNeVY3bS9FTHY1MU9udUpnUURYWG1wdk56TjBIVTMzcGZXWkpyRkZBR3B1MnRsZU9aNWkvN2xiTnphelFSRGI3ZXIyWGJ3T1hhRFFBNFBOdDBMNVFYRXFLaHIxbkxrdTA4NzJraGk5cjF2Y21PTlUrWGF4UlFkRHMzWDNSTTB2YmFja3pUUE1iRHg0a0ttOUhLN21tNnErVGFDQURBWTlobTdmWHlJa0kwN05rcmx1WnZmcWkvaGQ1V3VUNEJaUkMzR20vTmpXZWE5OHoxNStiV2FpSXFTSUZ6MSs1THozeVNYQjhCQVBodmFlRCtTKzRDUWpUazJXdlB6dDM0VUgrTHc4WmZ5L1VKS0RyVGZ0N3BVZHRMNUhpbVBoUTJNcnRwYVc2OUpxSmlaTFM3T2ZOSGpwRHJKQUFBQjZSYTNTQXZIa1REbnZuV3l2eU5EL1d0cU9YdGo3WTNsc3YxQ1NpNktQUTJ5ZkZNL2N2Y2VINXV2U2FpNG1TMCt6YTVUZ0lBTUpMNUZ4OWhBdld3dkhBUURYVk5kZUQ1SXZLbWgvcFgxUFordUc3ZHlHSzVSZ0ZGbHV4WSt4STVscW4vMmMzTDgrczJFUlVpbzUwT3ozOENBT1FrRTJlY1pyVGFKeThjUk1OYzcyc2Q4bWFIK2xzY2V2OGkxeWVneUxyYkxqd2hhbmsva0dPWkZxQnYvLy8yN2p4S2pxcys5UGhJOG9iQjdGdllETVoyZC9Wb3RJMlcwWFRWVE1DWW1KQ0VrQ0JDRmhJSWdTd3MyUWhKZUNFS1dYaFpJQWtKeVFNU1FnZ1lNMTNWbzhXMnZGdmVWMW5MZE5YSU9JREJZSXdYUUZKVjNWdWpwZXVkSGpiN2QwZlNMRDB6dFh5LzUzeitlT2ZrNFpudXJ0KzkxZXE1dmRHWTJ3QXl4SzErNmJIUG52dFVPVGVKaUtqRUhYWXJnOGFDQVpTY3ZvYnpuaGFhOXAxWHl2bEVsT1hpd1A2UWZCMWo0ZWlyVnhtekcwQ1dWRDhyNXlZUkVaVTQ3VmJmYmk0V1FMbXAyemp2YVNGRmZ2Mjc2ZjNEWjhqNVJKVFZFdCt1aFlGeldMNldzWUQyREU3K2liU2Mzd0N5UVhuV3NRblArZ1U1UDRtSXFLUnAxL3FJWEN5QVV1dWM5N1NYODU0V1V1VFhQVG1iaUxKYXVybG5hUnc0TytYckdBdFBYNy9Hbk9FQU1rTzcxcU5Sby9aOE9VZUppS2lFSmE1MXRWd29nRkxiMW12YzRHQitoZjdRTDhuWlJKVFZvcGI5WnZrYXhpTFpWMCtUMFpvNXh3Rmtobkt0eTlLMFo0bWNwVVJFVktJNkMwSGlXWS9JUlFJb3M4NDVJc1lORHVaTkdEZ1Q3ZkVMbmlYbkUxRVdPK0FQUERNT25JZmw2eGlMUjkzWWI4eHhBTm1oR2xaYnVkVmZrL09VaUloS1ZMcjkvR2VyUnVXSVhDU0FNbE8zckROdWJqQi9vcFo5azV4TlJGbE4rYzYveWRjd0Z0bVluU1piK1BRVGtHWGFxM3c3M0xiOGVYS21FaEZSU1lyZHlscTVPQUJsMXpuRTFyaTV3YnlKQXVlOWNqWVJaYkhZZDlhSHZuTk12b2F4K05STmE0MVpEaUJidEd1TnlybEtSRVFsYWNLci9aSmNHSUJTMjlxYnhyNTVZNFA1RWZyMW93Zjg0WFBsYkNMS1d1bk80VlBpVnYwZStScEdSclRzeWZsdHpIUUFtZEg1OXJ1a1dYMjluSzlFUkZTQ3RGZjdHN2t3QUdXbXIxeHAzdFJnM2tTK2M2K2NTMFJaTEI1MzNpbGZ2OGdXZFRPZmZnSXlyMUg5ZW50cjVTdzVZNG1JcU9EcFJtV0xzU2dBSmRiNTB3MTVRNFA1RS9yTzM4bTVSSlMxNHYyREw0aGJ6a0g1K2tYRzhPa25JQmVVVi8yb25MTkVSRlR3RXEveU5ia2dBR1VXMzdQUnZLSEJ2QWhiVGpzTzdBMXlMaEZsclNod1BpOWZ2OGdtUHYwRVpKL3lLb2NuWEd1MW5MVkVSRlRRMGtiLzB6ckRYeTRJUUdsdHFhV3hieHMzTTVndjlyYzY1K2pJMlVTVXBjTEF2c0I4N1NLeitQUVRrQXZhcTl5Uk5ucVd5WmxMUkVRRkxCbXAxWlJydGVWaUFKU1YzckhDdkpIQlBLcC9XczRsb2l5VjNqOThSdXc3OTVxdlhXUVpuMzRDOG1IQ3JmNmFuTHRFUkZUQUVxL3k4M0lSQU1wTTNkQnYzTVJnSHJYcVB5M25FbEdXaWdMNy9jYnJGdG5YK2ZUVEZqNzlCR1JmNWFIMmpuT2ZLbWN2RVJFVnJNUzEzbTh1QWtCNXFic0h6SnNZeklzb3FJZVA3aC9rMjI0b3Mra3grNXpJcjJ2NTJrVStkTDQ4UXM1NEFObkQ0ZU5FUkNWSXU5WWxjZ0VBU211ME52bXY1ZklHQnZPa1pWOHVaeEpSbGpyVXNpODNYcmZJajg2bm4wWnI1cXdIa0NuYXMzVGlXZWZKR1V4RVJBVktlWlZBTGdCQVdlbkwrOHliRjh5YktIRGVKbWNTVVZhS3g0ZGVMMSt6eUI5MVk3OHg2d0ZrajJwWTIrVWNKaUtpZ3RRZUdYaVM4aW9UY3ZnRFphV3ZYMlBjdUdCK1JJRnpPUEtIbnkvbkVsRVdTdjNocDRSQi9ldnlkWXNjMmxmbjAwOUFEaWpYT25iRTYzMkZuTWRFUkZTQTlFanRYTlhnbSs2QUgxQjNiakJ2WERBdndxQitwNXhKUkZrcEhxLy92WHpOSXIvMHpqWEd2QWVRUGJwaDNaTTJlcGJKbVV4RVJEa3ZjYTNYeUtFUGxGYXpsc1pqblBlMFVEcmZJQ1puRWxFV0N2Y045WVZCL1loOHpTTEg5dGJUcERuRjNBZVFPUk9ONnB2a1hDWWlvcHlYZUxVL2xBTWZLQ3Q5NlhMemhnWHpJbXpaeHc2MWhpdzVrNGdXdTNSeno5S29aZDhrWDdQSVAzM3RhbVB1QThnZ3QvcWw5Tk5ubnlIbk14RVI1YmpFc3o1cERIeWdwRG8zSnZKbUJmTWo5SjB2cDJuUEVqbVRpQmE3eUhmZUlsK3ZLSWpkZzhiY0I1Qk51bGw3dDV6UFJFU1U0enAvVnkySFBWQlc2dmIxNXMwSzVrWGsyLzhzNXhIUlluZHcvSUpueGI3emlIeTlvamowbFN1TjJROGdneHJXTjlORzdTbHlUaE1SVVE1TFA5Ri9xdklxa1RIc2dUSnFXcFBmaUNSdlZOQjlZY3RwSzc5dXk1bEV0TmlGZ2ZNSitYcEZzYWk3Qjh6NUR5Q1RsR3R4TmlRUlVSRlNqZHBMbEdjZGs0TWVLS1Z0blBlMFlGcjFSOU8wLzFRNWs0Z1dzM2k4UGhENnpqSGo5WXJDMFpmM21Xc0FnQ3g2Tk4yeTh1bHlYaE1SVWM0NjRsWitmSW9oRDVTU3ZtYVZjWU9DK1JFRjl1ZmtQQ0phek5LZHc2ZkVyZnB1K1ZwRk1hazdOaGhyQUlCc212Q3N2NVF6bTRpSWNwYjJyTitXQXg0b0szWHJPdU1HQmZQalVHdm81K1E4SWxyTVl0OSt0M3lkb3NCOEo5WGJsaHZyQUlEczBWN2xPM3o2aVlnbzV5V3U5YTl5d0FObEZlOFpORzlRMEhWUjRNVHQrOVkvVmM0am9zVXEzai80Z3JqbEhKS3ZWUlNidW1XZHNRNEF5Q1krL1VSRWxQTVN6OW9waHp0UVNsdDdKLzhsWE42Y29Qc08rZlVyNVN3aVdzeWl3UG04ZkoyaUJGcDJtb3pXelBVQVFPYnc2U2Npb2h5WHBqMUxsV2Nka01NZEtLUE9WMjhiTnlhWUg3N3ptM0llRVMxV1lXQmZZTHhHVVJycWhuNWpQUUNRVGRxMS9rTE9jQ0lpeWtIdGJjdWZwN3pxVVRuWWdUSlNONjAxYmtyUWZhRmZQeEx2R1hpaG5FZEVpMUY2Ly9BWnNlL2NLMStuS0pHOTlUUnBtbXNDZ0V4NkpHM1VuaUpuT1JFUlpiekR6ZXJBRkVNZEtLWDRubzNtVFFtNlRnWE8zWElXRVMxV1VXQy9YNzVHVVQ2ZGJ6cVZhd0tBakhLcnZ5OW5PUkVSWmJ3SnIvWVdZNkFEWlRSYVMyUGZObTVJMEgxUjRQeVpuRVZFaTVFZXM4K0ovTHFXcjFHVWo5cTEwVndYQUdSVG8vcjE5Tk5ubnlGbk9oRVJaVGp0VnY3T0dPaEFDZWtkSzR5YkVYUmYyTEtQSmI1ZGs3T0lhREU2MUxJdmw2OVJsSmUrZklXeE5nRElKdDJvL29hYzZVUkVsT0ZVbzNLNUhPWkFHWFVPbkpVM0l1aStLSEMrbkc3dVdTcG5FZEZDRjQ4UHZWNitQbEZ1Nm80Tnh0b0FJSnVVV3gxUEc1dVd5ZGxPUkVRWkxXbFkzNVRESENnamRmZUFjU09DN290ODU2TnlEaEV0ZEtrLy9KUXdjTDRtWDU4b09kOU9reTI5eHZvQUlIdVVhN1dUWnZXMWNyNFRFVkVHT3poYWZaWnFWSTdJWVE2VVR1ZThweGJuUGMyM3NPVzBWVERreUZsRXROREZnZk8zOHZVSmRPanJWcHRyQklCc2FscTNwR25QRWpuamlZZ29ZMFZmNkYxcERIR2doUFJsZmNZTkNPWkJxLzVvNnRkT2s3T0lhQ0VMZzNwdkdOU1BHSzlQb1BPbmQzY05HR3NFZ0d4U25uWDBzTHQ4clp6elJFU1VzU2FhMVRmSklRNlVrYjV1alhFRGd1NkxXdmJGY2c0UkxXU2Q4OFlpMzdsQnZqYUJIMnJaazUrR2xlc0VnR3pTWG5WRXpub2lJc3BZRTY3MUYzS0FBMlhVT1dUV3VBRkI5NDBQdlY3T0lhS0ZMQXJzTnh1dlMwRFFWNjh5MWdrQTJhUWFWaEtQblBkQ09lK0ppQ2hEYWJmcXlnRU9sRTdUU3VOOWRlUG1BOTBWQms3YzNqOTRscHhEUkF2VkFYL2dtWEhnUEN4Zm00Q2tidWRiNzRBODBXN2w3K1RNSnlLaURKVzQxUy9KNFEyVWpkNiszTGp4d0R4b09UdmtEQ0pheUNMZitYZmpkUWxNWmN4T2t5Wi9lZ2ZreUNQcDl2NHo1ZHduSXFJTTlIQ2o5aFR0VlNhbUdONUFxZWhyVnBzM0h1aTZhTngrdTV4RFJBdFYzQnBhRi9yT01mbTZCSTVIWDdIQ1dDOEFaSmYyYW0rUnM1K0lpREpRY2ttdnBScFdXdzV1b0d6VXJldU1tdzUwVnhnNGg2Tng1OGZrSENKYWlOSjAwN0xZZDNiSjF5VndJdXFXZGNaNkFTQzdkTU82SjAxN2xzZzFnSWlJRnJta1dmc1pPYlNCTW9yM2N0N1RmRk9CZlplY1FVUUxWZWc3NzVTdlNlQ2s5Z3dhNndXQTdGS2VkU3gyclExeURTQWlva1V1OGFwL0lvYzJVRHBiZTlQWW4rS21BMTBWQlVQL1I4NGdvb1VvOG9lZkgvbjFBL0kxQ1V5SDNyYmNYRGNBWkpadVdoZkxkWUNJaUJhNXhMUCtXdzVzb0d6MGxTdU5tdzEwVjlpeWp5WDNEbGZsRENKYWlHTGYrYXg4VFFMVHBhOWZZNndiQUxKTGVaWG80R2oxV1hJdElDS2lSVXg3MWo0NXNJR3lVVGV0Tlc0MjBGMVJZUDh2WnpEUVlxVDNENzFDdmg2Qm1WQjNEeGpyQm9DTWM2dS9MOWNESWlKYXBObzd6ajFkZVpZMmhqVlFNdkU5RzQyYkRYUlhGRGdma1RPSWFMNUwvVTJuUlVGOVhMNGVnUmxwMlduU3JCbHJCNERzVXA1MWI5cm9XU2JYQlNJaVdvVDB5UGt2Nnh6S0o0YzFVQ3FqdFRUMmJmTm1BMTBUdHB5MjJ1OE15aGxFTk4rcDhhRS9scTlIWURZNmY1NXRyQjhBTXF2emJkNkhYY3VSNndJUkVTMUMycTIrV2c1cW9HejBqaFhHVFFhNnpIY2VUdFArVStVTUlwclBWUENLczBQZlVjYnJFWmdGZGNzNlkvMEFrRzNhc3o0djF3WWlJbHFFRXRkNmp4elNRTm1vRy9xTm13eDAxeUhmL295Y1AwVHpuV3JWdDhyWElqQnJ1d2VOOVFOQXRtbXZFcVpiVmo1ZHJnOUVSTFRBSlY3MTQzSklBMldqN2hvd2J6TFFYZnVIZmxyT0g2TDVMRzdWZjlwNEhRSno0VHRwc3JYWFdFTUFaSnYyck4rV2F3UVJFUzF3aVdmZEtnYzBVQ3JOV2hxUGNkN1RmSXFDZXBqNncwK1I4NGRvdmtvZi9La3p3MWI5ZnZsYUJPWktYN3ZhWEVjQVpKcjJLcnY1dGwwaW9rVnM1K2JoVTNURE9pUUhORkFtK3RJKzQrWUMzUlVHem5ZNWY0am1zOUIzL2xxK0RvRnVVTGV2TjlZUkFObW1QT3RvNkZxOWNxMGdJcUlGS2g0NTc0V2RZU3dITkZBbStyclZ4czBGdWlzS2huNWR6aCtpK1NxNWQ3Z2ErczVoK1RvRXVtSnYzVmhIQUdTZjlxeC9sT3NGRVJFdFVNcTFIRG1ZZ2JMcC9DdTJjWE9Ccm9rQ1p5TGN1L0c1Y3Y0UXpVZWRQNnVJVzg2MThuVUlkSlBldHR4WVN3QmszamZTUnUwMHVXNFFFZEVDcEwzcU82WVl6RUI1TkswMDNsYzNiaXpRUFZGUXYxWE9IcUw1U28zYnZ5aGZnMEMzZFQ0eGE2d25BREpQZTcwL0lkY05JaUphZ0RvZlA1VkRHU2lWYmIzR1RRVzZTd1hPSDhuWlF6UWZ0ZSs3NktseFVIOUl2Z2FCYnVQY0p5Q2Z0RmNka1dzSEVSRXRRRW1qY28wY3lrQ1o2S3RYR1RjVjZKN1FyeDg5NEErZksyY1AwWHdVK2M1SDVXc1FtQmVjK3dUa2t2SXFZWHRyNVN5NWZoQVIwVHpXT1JkRE42ekg1RkFHeWtUZHNzNjhxVUFYMmZ2bDdDR2FqNkpnYUhYbnpVN3pOUWpNajJScnI3R21BTWkrQ2M5NnMxeERpSWhvSG11UHJIcU9jaXRINUVBR3lpVGVNMmpjVUtDYjdQOHJadzlSdDB2VFRjdkNsbk83K2ZvRDVvKytsbk9mZ0R5S3ZjcTFjaDBoSXFKNUxIWXJhK1V3QmtwbFMyOGErK1lOQmJvamJEbnRlR3g0clp3OVJOMHU4dTIzeTljZk1OL1VyZXZNZFFWQTVxbUdsYlNiSy9nV1hpS2loVXFOV0crV3d4Z29FMzNsU3VObUF0MmpmT2NiNmM3aFUrVHNJZXBtaDNiYno0a0Q1OXZ5OVFmTXU5MkR4cm9DSUI5MG8vWnV1WjRRRWRFOHBWM3JRM0lRQTJXaWJ1dzNieWJRVForVWM0ZW8yOFcrODZrcFhudkEvUE9kTkJtdEdXc0xnT3pUbm5XclhFK0lpR2llVWw1MXF4ekVRSm1vWFJ2Tm13bDBUZFJ5ZmtMT0hhSnVwdTYxNi9KMUJ5d2tmY1ZLWTIwQmtIM0txMHpFelhOZkpOY1ZJaUthaHhLMytvQWN4RUJwak5iU3VHVWJOeExvRXI5K29QM0F3SlBrM0NIcVZtbmFmMm9jT0h1TjF4NndnTlJOYTgzMUJVQXVLTmQ2cjF4YmlJaW95MzEzeThxbks2OXlXQTVob0N6MFpYM0dUUVM2UndWMVQ4NGRvbTRXK3Zidnk5Y2RzTkRVM1FQRytnSWdIM1NqZXBkY1c0aUlxTXROTkt2TGxXdTE1UkFHeWtKZnY4YTRpVUQzS04vK1JUbDNpTHBWdkcvNFJYSExPU1JmZDhDQ0c2dW5TZE5jWXdCa24zSXJoK09SODE0bzF4Z2lJdXBpeXExdGtnTVlLQk4xeHdiekpnSmRFYmJxdXUwUFBGUE9IYUp1RlFWT1E3N3VnTVdTYkZ0dXJERUFjc0sxM2lQWEdDSWk2bUtKWi8yWk1YeUJzbWhhYWJ5dmJ0eEFvRnZxMThtWlE5U3RvcGJ6YXZNMUJ5d2VmYzFxYzUwQmtCZDg2eDBSMFh5bVhldVNLWVl2VUE3Ymx4czNEK2llMExmZkxXY09VVGRLN3g4K0kyclY3NU92T1dBeHFWdldtZXNNZ0Z6b2ZPdGQxS2c5WDY0M1JFVFVwWlJyM1N1SEwxQVcrcHBWeHMwRHVpTU02a2VVWDMrSm5EbEUzU2p5blEvSTF4eXcyTlN1amNZNkF5QS90RnQ5dTF4dmlJaW9DejI0dmYvTXpydjhjdkFDWmFGdVhXZmNQS0JyOXNxWlE5U045SDJ2ZUhublBMRXBYblBBNGhxek9YUWN5TE9HZGFWY2M0aUlxQXNsbm5XZWF2Qk5keWl2ZU0rZ2VmT0FidmtMT1hPSTVscWE5aXlKL2ZwbFU3emVnRXpRMnpsMEhNZ3I3VldpN3pUT2VacGNlNGlJYUk1Rkk5WFh5cUVMbE1hVzNqVDJ6UnNIekYzWWNvNkYrNGY2NU13aG1tdUhXa00vSjE5dlFKWnc2RGlRYzgzYUcrVGFRMFJFY3l4cFd1ODFCaTVRRXZyS2xjWk5BN29qYk5YdlR6ZjNMSlV6aDJndVBld1BQeVVNNmcvSTF4dVFKZXJtdGNaNkF5QS90R2Q5WHE0L1JFUTB4eEszOHA5eTRBSmxvVzdzTjI0YTBCMHFjUDVGemh1aXVSYjY5YitYcnpVZ2E5VGRBOFo2QXlCWEhybnZvK2VlTHRjZ0lpS2FROXF6ZGsweGNJRlM2SHdya2J4cHdOeUZMYWV0Z2lGSHpodWl1UlFHOWQ3UXJ4K1JyemNnYy9iVk9YUWN5REhsV20zbFZnYmxPa1JFUkxNczNkVi9xdklzSlFjdVVBcWp0VFJ1MmVaTkErYXVWWCswZmQ5Ri9Jc2hkYTNObTN1V1JyNXpnL0ZhQXpLcWM2YWdzZTRBeUEzZHNQNVJya1ZFUkRUTGxHZWRyVHpybUJ5MlFCbm95L3VNbXdWMFJ4VFluNVB6aG1ndXFjQitzM3lkQVZtbXIxcHByRHNBOGtONTFyMmRiMWVWNnhFUkVjMGk3Vm9YeUVFTGxJVytmbzF4czRCdXNYOVd6aHVpMlhiQUgzaG03RHNQbTY4eklMdlVEZjNHdWdNZ1AxU2pjcVR6RC9WeVRTSWlvbG1rbTlYZmtZTVdLQXQxeHdialpnRnpGL3IxcUwxLzhDdzViNGhtVytRNy95WmZaMERXcWR2WEcrc09nSHpSamVydnlEV0ppSWhtVWVKWkg1TkRGaWlGcGpWNUlLeThXVUFYK1BYTDVLd2htbTN4L3VHMW9lOGNNMTVuUU5idDNtaXVQUUJ5UmJrV2V4b2lvbTZVTkNvM3lpRUxsTUwyNWVhTkFyb2lhamx2azdPR2FEYWw2YVpsb2UvY0xWOWpRQzZNMlh6akhaQnoyck1PcE52N3o1VHJFeEVSemFCMGM4OVM1VmtINUpBRnlrQmZzOHE4VWNDY2hZRXpFWDVwNDNQbHZDR2FUWEhML20zNUdnUHlKTm5LTjk0QmVhZEdxc055ZlNJaW9oa1VOYXMvcGp6cnFCeXdRQm1vVzlZWk53bVl1OUMzYjVPemhtZzJoV092ZkY3azE3OHJYMk5BbnZDTmQwRCthZGY2c0Z5amlJaG9CcW1SNmtZNVhJR3lpUGNNR2pjSm1Ec1ZPSDhrWnczUmJJcDk1elB5OVFYa0RkOTRCK1NmOXF4OWNvMGlJcUlacEQzcmJYSzRBcVd3cFRlTmZmTW1BWE1UK3ZXanV2V0tsOHRaUXpUVFZPQU15ZGNYa0VmcU5yN3hEc2c3NVZVbW9rYnQrWEt0SWlLaWFhYmQ2dC9MNFFxVWdiNWlwWEdEZ0xtTGZIdS9uRE5FTXkzMWE2ZkZ2dDJTcnk4Z2o5UXV2dkVPS0FMVnFQMnlYSytJaUdpYUpXNzFDamxZZ1RKUU4vWWJOd2pvQnZ2L3lqbEROTk9pd0htditkb0NjbXBmblcrOEF3cEF1OVpuNUhwRlJFVFRLTzNwV1pKNGxZZmtZQVhLUU4wOVlONGdZRTdDbHRPTzk5djljdFlRelNUVmNsNGNCZlZJdnI2QTNQS2ROQm10R2VzUWdMeXBmSzN6VGVGeTNTSWlvcE4wY0xUNkxOV29IREVISzFCd283VTBidG5tRFFMbUpQU2RiNlRwcG1WeTFoRE5wQ2lvZS9LMUJlU2R2cXpQWElzQTVJcnlxa2UxMTNlT1hMZUlpT2drUmE2MVdnNVZvQXc2TndIeXhnQnpGd2IyeCtXY0lacEpVVEQway9KMUJSU0J2bmExc1JZQnlCL3RXcjhsMXk0aUlqcEpFODNxbStSQUJjcEFYN2ZhdURIQTNPbkF2a0RPR2FMcGx0NC9mRVlVT0YrU3J5dWdDRHJuRE1xMUNFRCthSy9ha09zWEVSR2RwQW5QK2tzNVVJRXlVTGV2TjI0TU1EZFI0SHluL2NEQWsrU2NJWnB1Y2VCOFVMNnVnS0pRdDYwMzFpSUFPZFN3dnBrMmVqaGlnSWhvSmsyNFZkY1lxRURSTmEzSmJ4NlNOd2FZbTJqY0hwRXpobWk2YVgvNDNMQlZUK1RyQ2lnS3RXdWp1UjRCeUIzbFdVY1R6enBQcm1ORVJIU0NZdGU2WHc1VW9QQzI5Um8zQlpnN0ZReTlVYzRZb3VtVXBqMUxEdm4xSytWckNpaVV2WFZ6UFFLUVM1ejdSRVEwZ3g3ZFdqbExlWlhEY3BnQ1JhZXZYbVhlRkdCT1F0OVI2ZjNEVDVkemhtZzZoWUc5U2I2bWdNTHg3VFJwMW93MUNVRCtjTzRURWRFTVNrWjdMZFd3Mm5LWUFrV25ibDVuM2hSZ2JuejdhamxqaUtaVGUvL2dXV0ZRLzdyeG1nSUtTRzliYnF4SkFQSkh1OWFENmVhZXBYSk5JeUtpS1lwSHFxK1hneFFvZzNqM29IRkRnTG15ZjF2T0dLTHBGQWYyaDgzWEUxQk0rc3FWeHBvRUlIK1VWejJxdDFSZUt0YzBJaUthb3NTci9va2NwRURoYmFsTi91bUR2Q0hBN0lXQmN6amVNL0JDT1dPSVR0YkUrUER5MEs4ZmxhOHBvS2owZGF2TmRRbEFMazAwcTc4cTF6VWlJcG9pN1ZVL0s0Y29VSFI2eHdyalpnQnpFd2JPM1hLK0VKMnN6aUhqVWVEY0xGOVBRSkdwRzljYTZ4S0F2S3IrbDF6YmlJaG9pcFJuN1RPSEtGQnM2b1orNDJZQWN4TzE3UDhqNXd2UnlZcDg1eTN5dFFRVW5icHR2YkV1QWNnbjVWbjN5cldOaUloRTkzLzY3RE9VVjVtUVF4UW9PblhYZ0hFemdObUwvUHJSUTJQRFZUbGppRTdVQVgvZ21iSHZQQ0pmVDBEUnFic0hqSFVKUUQ1MTdxVU9qWno3SExuR0VSSFI0OUplM3puYXM0N0pJUW9VV3JPV3htT2M5OVJOVVdEL2IrZlBwK1NNSVRwUllURDBjZmxhQWtwaHo2QzVOZ0hJTGUzMnZscXVjVVJFOUxnaXIvSVRjbmdDUmFjdlhXN2VDR0NPN0EvTCtVSjBvbUxmV1IrMm5HUG1hd2tvZ1RFN1Racm0rZ1FnbjdScmZVaXVjMFJFOUxpU1p2WDM1UEFFaWs1ZnU5cThFY0NzaFMybkhRZjJCamxmaUk1WHVuUDRsTmgzZHNuWEVsQW15V2pOV0o4QTVOWU5jcTBqSXFMSGxYalZqMDh4UElGQ1U3ZXVNMjRDTUJmMWg5SmQvYWZLK1VKMHZPSng1NTNtNndnb0Y3MTl1YkUrQWNnbjNhaCtOMjNVVHBQckhSRVJmVC90VnUrVXd4TW91bmp2b0hFVGdEbnduVS9KMlVKMHZDSi8rUGx4VVArdThUb0NTa1pmc2NKWW53RGtrNW84UTNjNVg3eENSRFJWYVdQVE11VlZRams4Z1VMYjJ0dDVzOFM0Q2NEc1JiNTlrWnd2Uk1jcjlwMy9rYThob0l6ME5hdk1OUXBBYm1uUGVwdGM4NGlJcUtlblIxM1MrMkxsOGsxM0tCZDk1VXJqQmdDekYvbjFBK21EUDNXbW5DOUVVNlhHN1dINUdnTEtTdTFjWTZ4UkFQSXJkaXYvS2RjOUlpTHEzQVI0MXBBY21rRFJxUnY3alJzQXpGNFUyRTA1VzRpbUt2VnJwOFdCRThqWEVGQlc2dWExeGhvRklMKzBaNDNKdFkrSWlEcm5QVFZydnltSEpsQjBhdGRHNHdZQXN4ZjZ6aS9MMlVJMFZWSExmcDk4L1FCbHBtNWZiNnhSQVBKTHU1VzR2YlZ5bGx6L2lJaEtuM0tyL3l5SEpsQm9vN1UwYnRuR0RRQm1KL0lkZFhEOGdtZkoyVUlrVTM3OUpWRlFqK1JyQ0NnemRkZUF1VTRCeUMzbFd1Mm9XVjBqMTBBaW90S1hOQ3JYeUtFSkZKbStyTS9ZL0dNdTdPdmxYQ0dhS3VVN28rYnJCeWk1ZXpZYTZ4U0FmTk5lOVYxeURTUWlLbldiTi9jczFWN2wyM0pnQWtXbXIxdGpidjR4YTZGdnYxdk9GaUpaMUxKL1NyNTJBRGhwdkxkdXJGTUE4azI3MW1ma09raEVWT3JhSTZ1ZW83enFVVGt3Z1NMcm5LOWhiUDR4SzFIZ0hGWXQ1OFZ5dGhBOXZuUlgvNWxSNEh4SnZuNEFPR2s4WnFkSjAxeXJBT1NYZHEyV1hBdUppRXBkUEZKYkw0Y2xVR2hOSzQzMzFjM05QMlpyajV3clJMSTRjRDQ0eFdzSFFJZnZwRW16WnE1WEFISkxOU3B4KzZvVlQ1YnJJUkZSYVZPTjZxL0tZUWtVMnJaZWMrT1BXWXQ4ZTdPY0swU1BMd21HemdzRFowSytkZ0Q4U0xLbDExeXZBT1NXYWxqdGlaRktuMXdUaVloSzI0UnIvVjg1TElFaTAxZXRNamI5bUoyd1pSOExnM3F2bkN0RVB5aE5lNWJFZ1gyVmZPMEFlQ0o5YVoreFhnSElOOTJvL29aY0Y0bUlTcHRxV052bG9BU0tUTjI4MXRqMFkzWkMzL2x5dXJsbnFad3JSRDlJQmNPYjVPc0dnRW52V0dHc1Z3Qnl6cTMrdTF3WGlZaEtXOUtvZnQwWWxFQ0JkYjdTV203Nk1UdVJiLytUbkNsRVA2aTlmL0NzMEhlK0lWODNBRXo2NmxYR2VnVWczN1JuM1NyWFJpS2lVbmJnNHI1bnFFYmxpQnlVUUdHTjF0SzRaUnViZnN4YzJITGFCMXZPb0p3clJEOG9DcHlQeU5jTmdLbnBhMWViYXhhQVhOTmU1ZHRwWTlNeXVUNFNFWld1aVdaMXVYS3R0aHlVUUZIcHkxY1lHMzdNa3U4ODdQdTEwK1JjSWVvVTdodnFDLzM2VWVOMUEyQkthdWNhWTgwQ2tHK2RmK1J2Ti90ZUpOZElJcUxTTmVGYWI1UkRFaWd5ZmYwYVk4T1AyYkwvVzg0VW9rNmRROGFqd0xuWmZNMEFPQjUxNDFwanpRS1FmN3BadTBpdWswUkVwU3RwVmo4Z0J5UlFaT3JPRGNhR0g3TVRqVHV2bFRPRnFGUGsyMitWcnhjQUo2WnVXV2VzV1FEeVQzblcvNUhySkJGUjZkSnU1UXR5UUFLRjFiVFNlS3h1YlBneGMxSExPZFRlZStHVDVVd2hhdnNEejR4ODV4SDVtZ0Z3WXVxMjllYTZCU0QzdEdkZEl0ZEtJcUxTcFR6clhqa2dnY0xhdHR6WTdHTjJ3bFo5cTV3blJKM0NZT2pqOHZVQzRPVFVIUnZNZFF0QTdxbEdkYTljSzRtSVNsVzZ2ZjlNNVZZT3l3RUpGRlhuYTZ6bFpoK3pFd1gybStWTUlUb1kyQnZDbG5OTXZsNEFuSnk2YThCWXR3RGtuMnBZaDlJR1g5QkNSQ1V1R2FsVVZJTnZ1a041ZE03VGtKdDl6RnprMTNWNy9JSm55WmxDNVc3bnp1RlREclhxOThqWEM0QnAyclhSV0xjQTVKL3lyS1BLczg2VzZ5WVJVV2xLUnFxdmxjTVJLTEo0OTZDNTJjZU1SYjV6ZzV3blJQRzQ4MDc1V2dFd0E3c0hqWFVMUUdIOHBGdzNpWWhLVStKWjc1dGlNQUxGdEtXV3hyNXRidll4WTJHci9ydHlubEM1aS96aDU4ZStmVUMrVmdETXdCN2VmQUlLN0gxeTdTUWlLazJ4Vy8ydktRWWpVRWg2eHdwem80OFpDLzM2RWVYWFh5TG5DWlc3MkhjK0sxOHJBR1pvYjkxWXV3QVVoR3Q5V3E2ZFJFU2xTVGVzZTR6QkNCU1UydGx2YnZReGM3NnpUODRTS25kNmYvM0hqZGNKZ0puYlYwK1RwcmwrQVNpRTIrVDZTVVJVaXZ4RzdUVGxXV3FLd1FnVVV1ZGJoSXlOUG1iamczS2VVSG56L2RwcGNlQUVVN3hPQU16VUdHOCtBVVdsRzlaajZlYWVwWElkSlNJcWZKMXZYRkNlZFV3T1JxQ1FtclUwSHVPOHA3a0tXODZ4Y0h4NHVad25WTjRpZitpUDVlc0V3Q3kxYk41OEFncEtOYXdrM1g3K3MrVTZTa1JVK0xSbnZVb09SYUNvOVBibDVpWWZNeGEyNnZlbktmOXFSOS9yTzM3OUpXRlFqK1RyQk1BczhlWVRVR2dUcnJWYXJxVkVSSVZQZTlWM3lZRUlGSlcrWnJXNXljZU1SYjd6VVRsTHFMeUZ2ak1xWHlNQTVxYnpTVjI1aGdFb2hvbEc3WmZsV2twRVZQZ1N0L3J2Y2lBQ1JhVnVYV2RzOERFelljdHBxM3Z0dXB3bFZNNmlsdjFUOGpVQ1lPNTQ4d2tvTHUxVy8wcXVwMFJFaFM5cFZHNlVBeEVvcW5qUG9MSEJ4d3o1emlPZHc2WGxMS0h5OWVDdS9qT2p3UG1TOFJvQk1HZkpsbDVqRFFOUUROcXpMcEZyS2hGUm9Vc2JQY3VVWngyVUF4RW9wQzI5blRkT2pBMCtac2gzUGlObkNaV3p6amNlR3E4UEFGMlJiT1hOSjZDb3RGdTlVNjZwUkVTRnJ0MnMvcGp5cktOeUlBSkZwSzlZWVd6dU1YUFJ1UDFUY3BaUStVcUNvZlBDd0ptUXJ3OEEzY0diVDBDQk5hb1BwMm5QRXJtMkVoRVZOdVZXQm8xaENCU1V1cUhmMk54alpxS1djK2hoZi9ncGNwWlF1ZXBzbU9QQXZrcStQZ0IwRDI4K0FjV2xQRXVuVzFZK1hhNnZSRVNGYmNLejNpYUhJVkJVNnE0QlkzT1BtUWtEZTV1Y0kxUytWREM4U2I0MkFIU1h2clRQV01jQUZJTnFXTzFrdEhxK1hGK0ppQXFiZHEwUHkyRUlGRkt6bHNaanRyRzV4OHhFNDBPL0t1Y0lsYXYyL3NHelF0LzVobnh0QU9ndWZSbHZQZ0dGNWxxdmtXc3NFVkZoaTBlc3E0eEJDQlNRM3I3YzJOaGpac0pXUFVudkhYNjJuQ05VcnFMQStZaDhiUURvUHQ1OEFvcE5lOVYzeVRXV2lLaXdKVjdsSVRrSWdTTFMxNncyTnZhWW1haGwzeVJuQ0pXcmNOOVFYK2pYajhyWEJvRHU0ODBub05nNmY0RWkxMWtpb2tKMjZPTHpuNjNkeWhFNUNJRWlVcmV1TXpiMm1KblF0MzlmemhFcVQ1czM5eXlOQXVkbStib0FNRDk0OHdrb051MVZHM0t0SlNJcVpORVhxbXZrRUFTS0t0NHphR3pzTVgxaFVEK2lnbGVjTGVjSWxTZnQyMitWcndzQTg0YzNuNEJpMDE3MVRybldFaEVWTXRXby9iSWNna0FoYmVsTlk5L2MyR1A2SXI4K0ptY0lsYWUyUC9ETXlIY2VrYThMQVBPSE41K0FZdE5lNVNHNTNoSVJGYktKWnZXdjVCQUVpa2hmc2RMWTFHT0dXdlpmeWhsQzVVa0ZReDgzWGhNQTVoVnZQZ0hGcGhxVnVEMHk4Q1M1NWhJUkZTNDlZalhsRUFTS1NOM1FiMnpxTVgxaHl6bldPV2hhemhBcVIzRmdiK2k4QnVUckFzRDg0czBub05oVW8zSWtIam52aFhMZEpTSXFYSWxyM1MrSElGQkU2dTRCWTFPUDZZdDgrLzQwN1ZrcVp3Z1Z2M1RuOENseHEzNlBmRTBBbUgrOCtRUVUzMFN6ZDZWY2U0bUlDbFY3YStVczdWVU95d0VJRkU2emxzWmp0ckdweC9SRmdmTXZjb1pRT1FwOTUxM3k5UUJnWWZEbUUxQUNvOWJyNU5wTFJGU29KbHlyVjdsVzJ4aUFRTUhvUzVjYkczcE1YOWh5MnNxdjIzS0dVUEdML09IbngzNzlnSHhOQUZnWXZQa0VGSjkycSsrVTZ5OFJVYUdLUjZxdmw4TVBLQ0o5N1dwalE0OFo4SjFIVXI5Mm1wd2hWUHhpMy9tczhYb0FzR0QwOXVYR21nYWdXQ2FhMW9maytrdEVWS2lTcHZWK09meUFJbEszcmpNMjlKZ0IzL2tmT1QrbytPbjk5UjhQZmFkdHZCNEFMSmhrYTYreHBnRW9tdXFuNUJwTVJGU290RnY5bkRuOGdPS0o5d3dhRzNyTXdQNmhuNWJ6ZzRwZDU1TnVrVjhmTjE0TEFCWVViejRCSmVCV3I1RHJNQkZSb1ZJTnEyVU1QNkJvdHZSMlBybGpiT2d4UFZITE9aVDZ3MCtSODRPS25Sb2YrbVA1V2dDdzhIanpDU2crN1ZtNzVEcE1SRlNZMGsrZmZZYnlLaE55K0FGRm82OVlhV3ptTVgxaDRHeVg4NE9LbmZMckx3bURlaVJmQ3dBV1hqSmFNOVkxQUlYekRia1dFeEVWSmozYSszTFY0SnZ1VUh6cWhuNWpNNC9waTN6bjErVDhvR0lYdHB3dDhuVUFZSEVrVGQ1OEFvcE9lWlV3M1RsOGlseVBpWWdLVWVKYXI1R0REeWdpZGRlQXNabkg5RVIrWFIrNmQvalpjbjVRY1l2RzdaK1Nyd01BaThUbnpTZWdESlJuNlFNWDl6MURyc2xFUklWSWVkVS9rSU1QS0p4bUxZM0hiSE5EajJtSld2Wk5jblpRY1V0MzlaOFpCYzZYNU9zQXdDSnAyV25TbkdKdEExQW95ck9PS3M4Nlc2N0xSRVNGS1BHc1Q4ckJCeFNOM3I3YzNNeGoya0xmL24wNU82aTR4UzM3TCtWckFNQWk0czBub0RRbVJpcDljbDBtSWlwRWlWZTVRdzQ5b0dqME5hdk56VHltSlF6cVIxU3drWCtGSzBsSk1IUmVHRGdUOG5VQVlCR04xWG56Q1NnSjNheTlVcTdOUkVTNXIzT2duZklxa1J4NlFOR29XOWVabTNsTVMrVFh4K1Rzb0dLV3BqMUw0c0MrU3I0R0FDeXlmYno1QkpURmhHZjlnbHlmaVloeW45clMrMkxsV2NmazBBT0tKdDR6YUc3bU1UMHQreS9sN0tCaUZvNE52ZEY0L2dFc3ZyMTFZMTBEVUV6YXJiNVRyczlFUkxsUGpWYUg1Y0FEQ21kTDcrUTNCUm1iZVp4VTJIS09oZnVHT0h1Z0JEMTJ4L3FuaHI3ekRma2FBSkFCZXdiTnRRMUFJU212K3VkeWpTWWl5bjNhdFg1TERqeWdhUFNPRmVaR0h0TVN0dXo3MDdSbnFad2RWTHlpd1BsSCtmd0R5SWpkRzQyMURVQXhhZGY2aUZ5amlZaHlYK0pXLzBVT1BLQm8xTTUrY3lPUGFZa0M1MS9rM0tEaUZlNGY2b3VDK2hINS9BUElpRjI4K1FTVVJleFcvbE91MDBSRXVTOXVXTmZMZ1FjVWpicHp3TnpJNDZUQ2x0TldmdDJXYzRPS1ZlZVRiVkhnM0N5ZmZ3RFpvZTRhTU5ZMkFNV2szYW9yMTJvaW9selgrVllqN1ZXK0xRY2VVQ2pOV2hxUDJjWkdIaWNYK2M0anFWODdUYzRPS2xaUlVQOTErZHdEeUJaMXh3WnpmUU5RVkZmSnRacUlLTmVGbjEvK1BPVlpSNmNZZUVCaDZPM0xqVTA4cHNsM1Bpdm5CaFdyZytNWFBDdjJuVWVNNXg1QXBxamIxaHZyRzRDQ2FsaTN5UFdhaUNqWHhhNjF3UmgyUU1Ib2ExWVptM2hNMit2azNLQmlGUWJPSjZaNDNnRmtqTHBsbmJHK0FTZ201VnBqY3IwbUlzcDEycXU4UlE0N29HZzZHM2E1aWNmSlJTM24wS1A3QjgrU2M0T0tVeHpZRzhLV2ZVdys5d0N5UjkyMDFsamZBQlNVYTkwdjEyd2lvbHczNFZsL2F3dzdvR0RpM1lQR0poN1RjcW1jR1ZTYzBwM0RwOFN0K3U0cG5uY0FHYVIycmpIV053QUY1VmErSmRkdElxSmNwenpyVW1QWUFVV3lwWmJHUG9lTnowYmtPMitSTTRPS1UremI3NWJQT1lEczB0ZXROdGM0QUlXa0d0WWh1VzRURWVXNnhMTytJWWNkVUNSNnh3cGpBNCtUQzF2MTVOQnUremx5WmxBeGl2emg1OGUrZlVBKzd3Q3lxM04rb1Z6akFCU1Q5aXBSdXZQc00rVDZUVVNVeTlMTCtwNmhHcFVqY3RnQlJhSjNyakUyOERpNUtIQnVsak9EaWxNYzJCZkw1eHhBdHVrclZ4cHJISUJpVW8xS25HN3ZQMU91MzBSRXVXekNYYjVDRGpxZ2FOU2RHNHdOUEU0dTlPMC9rRE9EaWxIb082OE1XMDViUHVjQXNrMWYxbWVzY1FDS1NUV3M1T0JvOVZseURTY2l5bVVUcnZWR09laUFRbWxhYVR4V056YndPTEV3cUIvUis0ZGZLbWNHNWIvVTMzUmFITlRINVhNT0lQdjB0dVhtT2dlZ2tEcHZQaDI2K1B4bnkzV2NpQ2lYYWRmNkN6bm9nRUxadHR6WXZPUGtvcGJka3ZPQ2lsSGtPMzhxbjI4QStaQTBhK1k2QjZDUU9rZWp0RWZPZTZGY3g0bUljcG4ycWlOeTBBRkZvcTllWld6ZU1RMisvVmR5WGxEK1U4RXJ6ZzZEZW1RODN3Q3lyMlZQZnBwWHJuTUFpa2w1MWFPcVVYdUpYTXVKaUhLWmFsVHVrNE1PS0JKMTgxcHpBNDhUQ2x2T3NYRE1YaUhuQmVXK0pXR3J2bFUrM3dCeVlsK2RONStBRXVITkp5SXFUSjF2VDFCZTViQWNkRUNSeFBkc05EZndPS0hJdCs5UEc1dVd5WmxCK1M0YXQzOUtQdGNBY21UUG9MSEdBU2d1NVZySDlNajVMNVByT1JGUjdrcTg4NnVxWWJYbG9BTUtZN1EyK1djS3hnWWVKeFFGOXIvS2VVSDVMbjN3cDg0TS9mcFg1SE1OSUVmdTJXaXVjd0FLN3Z5cVhOT0ppSEpYNGxWKzJoeHdRSEhveS92TXpUdE9LR3c1YlJVTU9YSmVVTDdybk9FbG4yc0ErYUx1SEREV09RQkZ4NXRQUkZTQUVzOTZuem5nZ09MUTE2OHhOdTg0Q2Q5NXBIM2ZSYWZMZVVINTdlQzRmWDRZT0JQR2N3MGdWOVJ0NjQxMURrRFI4ZVlURVJVZzdWbi9iUTQ0b0RqVTdldU56VHRPd25jK0syY0Y1YmMwN1ZrU3Q1eHJqT2NaUU81MHZrQkRybk1BaW80M240aW9BR212c3RzY2NFQkJOSzNKYndhU20zZWMyS0hBZVoyY0ZaVGZ3c0Q1QmZrY0E4Z25kVU8vdWRZQktEamVmQ0tpbkpjMmFxZXBocFdZQXc0b2lLMjl4c1lkSnhhMW5FT1A3aDg4Uzg0THltZmYyZldxcDRXKzh3MzVQQVBJSjMzdGFuT3RBMUJ3dlBsRVJEbFBiNm04VkhuV01YUEFBY1dncjF4cGJOeHhVcGZLV1VINUxmTHRmNTdpT1FhUVU1MTFUYTUxQUlxT041K0lLT2Zwa2VxRjVuQURpa1BkdE5iWXVPUEVJdDk1aTV3VmxNOGlmM0JWR05TUHlPY1lRSDdwUzVjYmF4MkE0bElOcTUxNDFubHlqU2NpeWxXNldYdTNISEJBa2FoZEc0Mk5PNDR2OHV2NjBHNzdPWEpXVVA1S0c1dVdSWUZ6aTN5T0FlUmJzcVZtckhVQWlrdDUxYU9xVVh1SlhPZUppSEpWNGxiL1hRNDRvREJHYTJuY3NvMk5PNDR2Q3B5YjVaeWdmQllGUTc4dW4xOEFPZGV5Sjc5SXcxanZBQlFXYno0UlVTSFNEZXNXT2VDQW90Q1g5cGtiZDV4UTZOdC9JT2NFNWEvMitBWFBpbHYyWS9MNUJaQnorK3JHV2dlZzJIanppWWh5WDVyMkxGV3VkVkFPT0tBb090OElaR3pjY1Z5aFh6K2k5dysvVk00S3lsK3hYLzhQK2Z3Q0tJRGRnOFphQjZEWXRHc2w2ZmJ6bnkzWGVpS2kzQlNQblBkQzVmSk5keWd1ZGR0NmMrT080NHBhZGt2T0NjcGY4WGg5SUd6WngrVHpDeUQvMUYwRHhsb0hvTmhVdzBvT1hjeWJUMFNVNDVUWFc1ZkREU2lTZU8rZ3NYSEhDWXpiZnlYbkJPV3JOQjArNWRDWXZjZDRiZ0VVUXVjZlZlUmFCNkRZdEdlcDltZlBmYXBjODRtSWNwTjJxMitYd3cwb2pDMjlhZXliRzNkTUxXdzV4OEo3N1JWeVRsQytpb09oMzVYUExZRGlVRGYybStzZGdFSlRqVXJjSGhsNGtsenppWWh5MDRScmZVUU9ONkFvOUJVcmpFMDdqaTlzT1Y5Tkc1dVd5VGxCK1NuZVAvaUMyTGNQeU9jV1FISG82MVliNngyQVlsTU42NUJjODRtSWNsWFNzSzZVd3cwb0NuVkR2N0ZweC9GRndkREg1SXlnZkJVRnp1Zmw4d3FnV1BTVks0MzFEa0RoUFNMWGZDS2kzSlNtUFV1MFp6MHl4WEFEQ3FGektLdmN0R05xWWN0cEh3cWNJVGtuS0QrRmdYMUI1M21VenkyQVl0SGJseHZySFlDQ2ExUytLdGQ5SXFMYzFQbkdCT1ZWanhyRERTaUNaaTJOeDJ4ajA0N2o4SjFIMnZkZGRMcWNFNVNQN3Q4NWZFWWMyUHVONXhWQTRTU2pOWFBOQTFCbzJyUDJ5YldmaUNnM3hXNWxyUnhzUUdGc1gyNXMySEY4VVdCL1RzNEl5azlSWUw5ZlBxY0FDbWlzbmliTktkWThBQVZYdVVtdS9VUkV1VWsxYXI5c0RqYWdHUFExcTh4Tk8wN2tkWEpHVUQ3NjdwN2hsMGFCRTAveG5BSW9tdDJEeG5vSG9QaVVhMTBtMTM4aW90eWtYZXREY3JBQlJhRnVYbWR1MmpHMWxuUG8wZjJEWjhrWlFkbXZjM1pmR0RqYmplY1VRQ0dwdXpZWTZ4MkE0dE9lOVhtNUJ5QWl5azI2VWRraUJ4dFFGSjEvSFphYmRoeUhYK2RmMDNKYXZIL29aNHpuRTBCaHFWdlhHZXNkZ0ZMNE43a0hJQ0xLVFlscjNUL0ZZQVB5YjdTV3hpME9HNSt1eUxmZkt1Y0RaYi8yM2d1ZkhMYnE5OHZuRTBCeHFSdjZ6VFVQUU9GcDEvcWczQWNRRWVXaTlvNXpuNm9hbFNOeXNBRkZvQy92TXpic21GcllxaWVIZHR2UGtUT0NzbDhjMkIrU3p5ZUFZdXVjWnlqWFBBQWw0RnJ2a2ZzQUlxSmNOT0ZhdmNxMTJzWmdBd3BBWDcvRzJMQmphbEhnM0NMbkEyVy9RNjBoS3d5Y0NmbDhBaWcyZlZtZnNlWUJLTDRKdC9xTGNpOUFSSlNMRXEveTgzS29BVVdoYmw5dmJOZ3h0U2h3M2l2bkEyVzdkSFBQMHJqbFhDdWZTd0RGMS9temNybm1BU2crN2ZXK1F1NEhpSWh5a2ZLcy95T0hHbEFJVFN1Tjk5V05EVHRNWVZBL292YzZMNVB6Z2JKZDZBLzlrbnd1QVpUQVdIMXlqVFBXUFFDRk52blhLcVBWOCtWK2dJZ29GM1crcmxNT05xQVF0dldhRzNaTXJlWDRjalpRdGt1Ly9LcW54VUg5SWVPNUJGQjh1d2ZOTlE5QTRTbXZjamhxVm45TTdnbUlpSEtSOGlxK0hHeEFFZWdyVjVvYmRreHQzUGxyT1JzbzIwV0IvYS9HOHdpZ0ZOU2RHNHcxRDBEeHFVWWxmbkI3LzVseVQwQkVsUG5TVDU5OWhuSXJoK1ZnQTRwQTNiVFcyTERERkxhY1l4UDMyaXZrZktEc0ZnVkRxenQvS2ltZlN3RGxvRzVlYTZ4NUFNcWc4cERjRXhBUjVhTEVzODVURGI3cERzV2tkZzBZRzNhWW9uSG5xMmxqMHpJNUh5aWJwZW1tWldITHVWMCtqd0RLUTErM3hsanpBQlNmZHExZGNsOUFSSlNMRXRkNmpSeHFRQ0dNMXRLNFpSc2JkcGdpMy9rM09Sc291MFhqOXR2bGN3aWdYUFFWSzgxMUQwRGhUVFFxVytTK2dJZ29GeVZlN1EvbFVBT0tRRi9hWjJ6V01UVVZPRU55TmxBMk8zU2YvWnk0WlQ4bW4wTUE1WkpzN1RYV1BRQ2w4REc1TnlBaXlrWEt0ZjVqaXFFRzVKNitkcld4V1ljcGF0bVB0ZSs3NkhRNUd5aWJ4WUh6WC9JNUJGQXlZM2FhTk0xMUQwQXAvSkhjR3hBUjVTTHRXWGRQTWRTQTNGTzNyak0zN0RCRVk4N241VnlnYktiMk80Tmh5Mm5MNXhCQXlld2VOTlk4QU9VUWoxUmZML2NIUkVTWkw5MDVmSXJ5S3BFY2FrQVJ4SHNHelEwN1RPTkRiR0p5VUpyMm54b0h6ajdqK1FOUU91ck9EY2FhQjZENGxHdTFKNXJWNVhLUFFFU1UrVlNqOWhMbFdjZmtZQU55YjB0dkd2dm1oaDFQRkFYMThMRTcxajlWemdiS1hxRnYvNEY4L2dDVWs3cDVyYm51QVNnODdWckpvWkZ6bnlQM0NFUkVtVTk3dmErUVF3MG9BcjFqaGJGWmgrbFF5OWtoNXdKbHIvaUxyM3hoMUhJT3llY1BRRGwxempTVTZ4NkFFbWhZajZXYmU1YktmUUlSVWViVG52WGJ4bEFEQ2tEdlhHTnMxbUdLQXVkdGNpNVF0a3JUbmlWUjREVGtjd2VndlBUbGZjYTZCNkFNS25mSWZRSVJVUzVLWE90ZnphRUc1Ri9uUEF5NVdjY1RoYTE2RXU3ZCtGdzVGeWhiUlMzbjFSd3lEdUNIZkNkTlJtdkd1Z2VnREtxZmxmc0VJcUpjRkRlczY4MmhCdVJjMDByanNicTVZY2NUUkVIOVZqa1RLRnM5Y052QWs2SlcvVDc1M0FFb3NYMTFjOTBEVUFyS3EvNjUzQ3NRRVdXK3pwOXk2RWJsdTNLb0FibTNyZGZjck1NUXRlejN5YmxBMlNyeTdUK1h6eHVBY2xPN0JzeDFEMEFwS05mNkZibFhJQ0xLZk8xdHk1K25QT3VvSEdwQTN1bXJWaG1iZFR4UjZOZVBIaGl6ejVGemdiTFRnZGJneXlQZlVmSzVBMUJ1NnRaMXhyb0hvQndPdTlZR3VWOGdJc3A4Y2JNNklBY2FVQVRxcHJYR1poMVBGQVgxOGJTblo0bWNDNVNOT3A5TTdYd1RvWHplQUVCZnY4Wlk5d0FVbjNJclI5U1czaGZMUFFNUlVlYlRqZHBiNVZBRGlpRGV0ZEhZckVPeVB5Um5BbVduZUh6bzU4em5EQUNjVk85WVlheDdBSXBQTlNweGUyVGdTWExQUUVTVStiUmIvWHM1MUlEY0c2MmxjY3MyTnV2NGtkQjNqa1grOENvNUV5Z2JQYnAvOEt6UXJ6OGduemNBNkVpMjhFMTNRQ2sxckMvTFBRTVJVUzVTamNybHhsQURjazVmMW1kczFQRkVZVkIvSUcxc1dpWm5BbVdqMksvL3ZYek9BR0FTMzNRSGxObFZjczlBUkpTTEVzLzZ4aFJERGNnMWZkMXFjN09PSndoOSsvL0plVURaS0F6cXZXSGdISmJQR1FCMHFMdjVwanVndktyczM0Z29meDBZcVQxVGVWVys2UTZGbzI1ZGIyelc4VVNoNzd4U3pnUmEvRHFmUm90YTlSdmw4d1VBUDZCdTRadnVnTkpxVm45UDdoMklpRExmUkxOM3BUSFFnQUtJOTlhTnpUb2VwMlUvbHQ0L2ZJYWNDYlQ0cWNCK3MvRjhBY0RqZEQ3ZEs5YzlBT1Z3eE90OWhkdzdFQkZsUHRXb3Zra09OQ0QzdHZTbXNXOXUxdkVqa1c5L1FjNERXdndPK0FQUGpBUG5ZZmw4QWNEamRjNDFOTlkrQUlXbkdwVWpjYlB2UlhML1FFU1UrYlJyZlZBT05TRHY5QlVyakkwNm51aVFiNzlCemdOYS9DTGYrWGY1WEFIQUUvaDJtalQ1cGp1Z2pKUnJIZHoxaWY1VDVmNkJpQ2p6YWEvYWtFTU55RHUxczkvY3JPT0h3cUFlcFY5KzFkUGtQS0RGTFc0TnJRdjkrbEg1ZkFIQUUrd1pOTlk5QU9XZ1BXdVgzRDhRRWVXaXhLdjhyeHhxUU42cE96ZVltM1U4anMxWDlHYXNOQjArSmZTZHU4M25DZ0NlU04yeHdWajNBSlNFYTMxYTdpR0lpREpmdXIzL1RPMVZEaHRERGNpenBwWEdZN2F4V2NmaitNNXZ5bmxBaTFzOGJ2K084VHdCd0JUVURmM20yZ2VnSE56cTc4czlCQkZSNWt0R2V5M1ZzTnJHVUFQeWJOdHlZNk9PSHdrRGV5THloNTh2NXdFdFh1R1hYL204eUs5L1Z6NVhBREFWZmVseWMrMERVQXJLczRia1BvS0lLUE1semRyUHlJRUc1SjIrYXBXeFVjZVBxS0IrcDV3RnRIaWxhYytTMkhjK0s1OG5BSmpTM3JxeDdnRW9CK1ZWSnRvanE1NGo5eEpFUkprdjhhcC9Jb2Nha0hmcXByWG1aaDAvRlBuT244cFpRSXVYR3JlSHc1YlRsczhUQUV4RjNiYmVXUGNBbElOMkt3L0lmUVFSVVM3U3J2VVpPZFNBdkl0M2JUUTI2L2llemplcEpjSFFlWElXME9MVXZ1K2kwNlBBQ2VUekJBREhvNjllWmF4N0FNcEJOYXp0Y2k5QlJKU0x0RmZkSTRjYWtHdWp0VFJ1Y2RqNDhVUXQ1NHVkUC9PU3M0QVdKeFhZNzVQUEVRQWNsMjlQcm5QRzJnZWdGRlNqdWxudUpZaUlNbC9hcUoybUdsWWloeHFRWi9xeVBuT3pqaDg2NU52L0lHY0JMVTdmQ1RhZUhRYjFTRDVIQUhBOGF0ZEdZOTBEVUI1NnBIcWgzRThRRVdVK1BYTCt5L2ltT3hTTnZuYTFzVm5IOTB5ZUt6UTJ2RmJPQWxyNE9wOCtDMXZPRnZrY0FjQ0o2SjFyakhVUFFEbDBEaHMvTkhJdWg0MFRVZjdTYnZYVmNxZ0JlYWR1WFdkczF2RTlvZTg4bUtiRHA4aFpRQXRmTXU2OGxrUEdBY3hVc20yNXNlNEJLSTJ2eVAwRUVWRXVTbHpyUFZNTU5TRFg0ajJEeG1ZZDMrZmIveW5uQUMxODZZUDlaNForL1N2Rzh3TUFKN0o3MEZqekFKU0hkaXRma0hzS0lxSmNsSGpWajh1aEJ1VGFsdDQwOXFmWXNHTlNOTzY4V3M0Qld2amk4YUcva3M4TkFKeU11bm10dWU0QktBM2RyTDFiN2ltSWlISlIwckJ1a1VNTnlETzlZNFd4V2NjUGZlZkJYZjFueWpsQUM5dkJmWU9WcUZWUHBuaCtBT0NFOU9VcmpIVVBRRGwwenVtZGFGYVh5MzBGRVZIbVN6ZjNMRlVONjVBY2JFQ2VxWjFyak0wNnZpZnk3YWFjQTdTd3Blbm1wVkhMdVZZK053QndVdnZxYWRJMDF6MEE1YUE4NjBCN3g3bW55NzBGRVZIbWkwZk9lNkh5ckdOeXNBRjVwdTdjWUc3WU1VbU4yNzhvNXdBdGJDcHdma0UrTHdBd0haMHYwNUJySG9EeTBLNTFnOXhYRUJIbG9zT2pOVnNPTlNEWG1sWWFqOVdORFR1Y05BeWMrTUNZL1F3NUIyamhTci84cXFlRkxlZEIrZHdBd0hUb0svaVRPNkRNdEd2OWhkeGJFQkhsSXUxVjN5R0hHcEJyMjNxTnpUcCt3TDVlemdCYTJDTGYrYWo1dkFEQU5QQW5kMERwS2RkeTVONkNpQ2dYYWRmNkp6blVnRHpUVjYwME4rejRIdDk1bDV3QnRIQk5mSEY0VlJqVWp4alBDd0JNQTM5eUI1U2JjaXRSMnFnOVJlNHZpSWh5VWR5b1hDTUhHNUJuNnFhMXhvWWRrMzl5ZHpqZU4vd2lPUU5vWVVwM0RwOFMrZlp0OG5rQmdPbmlUKzZBY3RNTjZ4YTV2eUFpeWtWcFQ4OFM3Vm1QeU1FRzVKbmF0ZEhZc01OSjQxWjl0NXdCdEhCRjQ4NXZHTThKQUV3WGYzSUhsSjUycTM4dDl4ZEVSTG5vME1pNXoxR2VkVlFPTmlDM1JtdHAzTExOVFR2U2FOeitjemtEYUdFNnROdCtUaFE0MzViUENRQk1GMzl5QitEd2FIV2ozR01RRWVXaXcyNWxyUnhxUUo3cFM1Y2JHM1k0YWRpeWp4M3k3WnFjQWJRZ0xZbkhuVS9KNXdRQVprSmZ6cC9jQVdXbVhPdmdnNS9vUDFOdU1vaUljdEdFYS8yS0hHeEFudWxyVnhzYmRqaHA2RHRmVHRQTlMrVU1vUG52VU11dWh5Mm5MWjhUQUppMnZZUEdlZ2VnWkZ6cmFybkhJQ0xLVGRxMVBtUU1OaURIT24rV1lHemFrVWErL2MveStxZjVML1ZycDhXQnMxYytId0F3RTUwdjBwRHJIWUJ5VVo3MVIzS2ZRVVNVbTVSWDNTb0hHNUJuOFo1Qlk5TmVkcDFQM2FqOXpxQzgvbW4rQzMzN0QrVHpBUUF6cFMvdE05WTdBT1doWE90WTRpMnZ5bjBHRVZGdVNyeksxK1J3QTNKclN5Mk5mUTRibHlMZmVianpDUng1L2RQOEZ1OGJmbEhVY2c3SjV3TUFadVNlamVaNkI2QnN2dEZvOUN5VGV3MGlvbHowMkdmUGZhcHlLMGVtR0c1QUxuVU9ZelUyN1VoajMva2ZlZjNUL0phbVBVdWl3R2tZendVQXpKRGV1Y1pZN3dDVXpuL0x2UVlSVVc0S1J5cDl5clhhVXd3M0lKZjA5V3VNVFR1Y05HNE4vYlM4L21sK2k4YWRWM1BJT0lBNTgrMDAyZEpyckhjQVNtYTArbk55cjBGRWxKdmlrZG9iak1FRzVKaTZmYjI1Y1MrNXFPVWNmTmdmZm9xOC9tbithajh3OEtRb3NQOVhQaGNBTUZQcXpnM0dXZ2VnWEpSbnFYVEx5cWZML1FZUlVXNUszT29INUhBRGNxdHBwZkcrdXJGeGgzT3B2UFpwZm92OG9jMVRQQThBTUdQNnFsWG1lZ2VnWkNvM3liMEdFVkd1MHA3MWVYTzRBVG0xdGJkenRwR3hjUys3eUxmZktxOTltcjhPK01QblJyNmo1UE1BQURPMnJ6NzVEeXZHZWdlZ1ZGVERlcC9jYnhBUjVTcmxWc2ZsY0FQeVNsKzUwdHk0bDF6WXFpZnB2Y1BQbHRjK3pVOXAyck0wYmprNzVQTUFBTE9oYmxsbnJIVUF5a1Y1MXRIRXM4NlRldzRpb3R5VTdqejdET1ZXRHNzQkIrU1Z1cUhmMkxpWFhSUTR0OGhybithdnVPWDh2SHdPQUdDMjlLVjl4bG9Ib0Z5VWEzMng4dzI2Y3M5QlJKU2Jra3VxNTZzRzMzU0g0bEIzRHhnYjk3S0xBdWU5OHRxbithbTlmL0NzMEhlK0laOERBSmdOdFd1anNjNEJLQi90V2grV2V3NGlvbHlWakZSZks0Y2JrRnZOV2hxUDJjYm12Y3pDb0g3a3UzdWRsOGxybithbktIQStJcDhEQUpndGZlMXFjNjBEVUNxZER3ckV6ZXFBM0hNUUVlV3F4S3Y5b1J4d1FHNXRYMjVzM01zdUNweUFqMmt2VE9HWXZTSU1uTVB5T1FDQVdSbXpKLzlSeFZqckFKUkx3L3BtdXF2L1ZMbnZJQ0xLVllsWC9aUXg0SUNjMGxldk1qZnZwV2QvU0Y3MzFQM1NkTk95cUdYZlpENytBREE3NmxZT0dnY3dlZDdUZjhoOUJ4RlI3dEtlZGJjY2NFQmVxWnZYR3B2M01vdDg1MWprRDY2UzF6MTFQNzNmZVl0OC9BRmdMamhvSElCeXJiWnUxbDRwOXgxRVJMa3EzVGw4aXZJc0pZY2NrRmZ4UFJ1TnpYdVpoVUg5Z2M1MUxxOTk2bTRIeHk5NFZ0eXFQeW9mZndDWXJjNlhaOGcxRGtBSk5hekgwaytmZlliY2V4QVI1U3JsV1djcnp6cG1ERGtnajBacmFkemlzUEhIQ3dQNzQvSzZwKzRYKy9YL2tJODlBTXhGNTgvSWpYVU9RUGswSy84ajl4MUVSTG1yOHhGT1k4QUJPYVV2NnpNMjcyV25BL3NDZWQxVGQ0dkhod2RDdjM1VVB2WUFNR3Y3Nm1uU05OYzVBT1dqbTdXTDVONkRpQ2gzYWJmNlRqbmdnTHpTMTYwMk4vQWxGZ1hPdDl1M0RUeEpYdmZVdmRLMC85UTRjUGJJeHg0QTVrTGQyRytzY1FCS3FQTW5kenY1a3pzaUtrQ0phLzJyTWVTQW5PcDhLNURjd0pkWkZEZ05lYzFUZHd1RG9kK1ZqenNBeklsdnA4bldYbU9OQTFBK3NWdjlMN24zSUNMS1pZbG4zU0NISEpCWDhkNUJjeE5mWWlwd2ZrRmU4OVM5NHYyREw0aGF6a0g1dUFQQVhLZzdOaGpyRzREeTRWdnVpS2d3cFduUEV0Mm9mRmNPT2lDWHR2U21zVzl1NHNzcTlKMDR2WC80NmZLNnArN1VtWitSNzF3aUgzY0FtQ3Q5K1FwempRTlFQZzNybSttdS9sUGxIb1NJS0hkRnplcVBLWmR2dWtNeDZCMHJqQTE4bVVVdDUxcDV6VlAzQ3Nmc1Y0VXRweTBmZHdDWUM3VnJvN0crQVNpdGo4bjlCeEZSTGxNajFZMVRERGtnbC9UT05jWW12dFRHblhmS2E1NjYwd08zRFR3cGF0WHZNeDV6QUpnamZmVXFZMzBEVUQ3S3M0NGRIcTJ0bDNzUUlxSmNwbDNyMStXZ0EvS3FjMGFHM01TWFZlZzdoenZuRWNscm5ycFQ1RHNma0k4NUFNelozbnFhTk0zMURVQUp1ZFV2cFkyZVpYSVBRa1NVeTNTaitnL0dvQVB5cUdtbDhiNjZ1WkV2cVVPdCttNTV2Vk4zMHExWHZEd0tuRmcrNWdBd1YycG52N20rQVNnbDdWbC9LZmNnUkVTNVRYblZIWExRQWJtMHJkZll4SmRaNU50L0xxOTNtbnZwNXA2bGNjdStYRDdlQURCblkzYWFqTmJNOVExQTZhaEc1WWoyK3M2Uit4QWlvdHpXK1FZRk9leUFQTkpYcmpRMzhpVVZ0dXhqaDN5N0pxOTNtbnVIV2tNL0p4OXZBT2dHZGZOYVkyMERVRTdhcTl3aDl5QkVSTG50d0VqdG1jcXpqc3BoQitTUnVySGYyTWlYVlJRNFgwclR6VXZsTlU5enE3MS84S3d3cUQ4Z0gyOEFtRFBmVHBPdHZjYmFCcUNjZExQMm0zSWZRa1NVMnlaY2E3VWNkRUJlcWJzSHpNMThTVVcrODFGNXZkUGNPK1RiL3lBZmF3RG9CblhiZW1OZEExQk95cTFFQnk3dWU0YmNoeEFSNWJhSlp2Vk5jdGdCdWRTc3BYSExOamJ6WlJTMm5MWnEyWFY1dmRQY0NzZUhsNGVCYzFnKzNnQXdaNzZUNmt1WG0yc2JnRkxTYnVVTGNoOUNSSlRyT3QrZ0lJY2RrRWQ2KzNKek0xOVd2dk53Nm04NlRWN3ZOUHZTZE5PeXFHWGZaRHpXQU5BRjZzNE54cm9Hb0p4VXcycHIxN3BBN2tXSWlIS2RkcXV1SEhoQUh1bHJWaG1iK2JLS0F2dHo4bHFudVJYNXpsdms0d3dBM2FJdlgyR3Nhd0JLcWxINTZxNVA5SjhxOXlKRVJMa3VjYXRmTWdZZWtFT2Rid2lTbS9rU2U1MjgxbW4ydGNjdmVGYlVxajg2eGVNTUFIUFdPYTlRcm1rQXltdkN0VDRvOXlKRVJMbnU0VWJ0S2FwUk9TSUhIcEJIOFQwYmpRMTlLYldjUTQvdUh6eExYdTgwNjViRVk4NG5qY2NaQUxwRTcrQlRUd0MrUjN1VkNkV292VVJ1Um9pSWNsMHkybXNwMTJyTG9RZmt6aWlIamY5UXk5a2hyM1dhZlhGZ2J3ajkrbEhqY1FhQUxsQzdOcHByR29EeWNxMnI1VjZFaUNqM0paNzFzOGJBQTNKSVg5Wm5iT2pMS2hwM2ZrTmU2elM3Zkw5Mld0eXE3NWFQTVFCMGk3NXlwYkdtQVNneHQvcHpjajlDUkpUN0VxLzZKOGJBQTNKSVg3dmEyTkNYVWRpcUorSGVqYytWMXpyTnJqaXczeU1mWXdEb21udjQxQk9BSi9oRzJxanhiY1ZFVkx5MFYvM3NGRU1QeUIxMTZ6cHpVMTlDWWN1NVExN25OTHZpL1lNdmlGck9RZmtZQTBDMzZLdjQxQk9BSDlHdTlTRzVIeUVpS2tTcVVkMHJoeDZRUi9HZVFXTlRYMGFSNy95cHZNNXA1cVZwejVMSWR5NlJqeThBZEEyZmVnTHdPSk1Ialh2VzJYSlBRa1NVK3pvZjZWUmVaVUlPUGlCM3R2U21zVC9GeHI1a09vZGlId3lHenBQWE9zMjhNTEJmRmJhY3RueU1BYUJiK05RVGdNZFRYcFV2akNHaVlxWXY2WDI1YXZCTmQ4aS96bGRVeTAxOUtmbk92WnMzOXl5VjF6ck5yUFp0QTArS1d2WDdqTWNYQUxxRlR6MEJlSnpPUFpuMmVuOUM3a21JaUFxUkhxMitXZzQrSUkvMDlXdk1qWDBKUllIOVlYbWQwOHlMZk9jRDhyRUZnRzdpRys0QVBJRmIvVks2Yy9nVXVTY2hJaXBFU2JQNmU4YmdBM0pJM2JIQjJOaVh6ZVNmaVBuT2VubWQwOHc2NEErZkcvbU9rbzh2QUhTTDJzV25uZ0FJcnZWZXVTY2hJaXBNaVZmOXVESDRnTHhwV21tOHIyNXM3a3VuVmYrbTcvUFZ2SE1wM2R5ek5HNDVPNHpIRmdDNlNGK3h3bHpMQUpTV2RxMUQ3WkhhTStXK2hJaW9NT21HZGJzY2ZrRHViT1d3OGUrcGYxcGU0elN6RHJXY256Y2ZWd0RvSG5YM2dMbU9BU2czdC9LZmNrOUNSRlNZMGtiUE10V3dEaG5ERDhpWnpya1pjbk5mUmtrdzlKUHlPcWZwOTloOTY1OGFCdld2eThjVkFMcEpYODZubmdEOGlQS3FSeWRjcTFmdVM0aUlDcE82cFBmRnlyT095UUVJNUkyNm9kL1kzSmVPYng5bzc3M3d5Zkk2cCtrWEIvYUhqY2NWQUxxb2N6NmhYTU1BbE40TmNrOUNSRlNvbEdjTlRUSDhnTnhSZHcwWUcveXlDUU5udTd6R2FmcUYrNGY2d3NBNUxCOVhBT2dhMzBuMXBYM0dHZ2FndkpScnRSUFhlcDNjbHhBUkZTcnQxZDRoQnlDUU84MWFHby9aNWlhL1pDTGZmcXU4eG1sNjdkdzVmRW9VT0RmTHh4UUF1a25kdnQ1Y3d3Q1VYT1YvZDMyaS8xUzVOeUVpS2xTcVVmMm9PUUNCbk5tMjNOamdsMDNrMS9XaGU0ZWZMYTl4bWw3YXQ5OHFIMU1BNktxV25TYmJlczAxREVDcDZXYnQzWEpmUWtSVXVPSkc1Um81QUlHODBWZXZNamY1SlJNRnppM3krcWJwbGQ0Ny9PeTRWWDlVUHFZQTBFM3E1clhHK2dXZzNMUlgrZmFqV3l0bnliMEpFVkdoU250Nmx1aUc5WmdjZ2tEZXFKdldHcHY4c29rQzU0L2tOVTRucnpNSFk3LytIL0x4QklDdUdyUFRaTFJtckY4QXlrMDNyUS9MdlFrUlVlRTZOSEx1YzVSbkhaVkRFTWliZU5kR2M2TmZJbEZRUDZMdmRWNG1yM0U2ZWFybERJWisvYWg4VEFHZ205VE9OY2JhQmFEY2xHdnB1Tm4zSXJrM0lTSXFYSWRIYSt2bEVBUnlaN1EyZVk2RzNPaVhTZVRiKzlPMFo0bTh4dW5FcFg3dHREaHc5c3JIRXdDNmFtOTk4b3N4alBVTFFNbFZQeXYzSmtSRWhVdzFxcjlxRGtFZ1gvU2xIRFllK3ZXL2w5YzNuYnpRdDM5ZlBwWUEwRzM2bWxYRzJnV2czRlNqY21TaVdWMHU5eVpFUklWTXU5YUg1Q0FFOGtaZnM5clk2SmRKMkhMYUI4WUcxOHJybTA1Y3ZHLzRSWEhMT1NRZlR3RG9KclZybzdGdUFVRGlXbGZMdlFrUlVXRlREV3U3TVFpQm5GRzNyRE0yKzJVU3Rwd0hkKzNxUDFWZTMzVDhPbitpR0FXT0t4OUxBT2dxMzBuMTVTdU1kUXRBdVNuUE9xWThhMGp1VDRpSUNwdjJLbCtUd3hESW0zajNvTG5oTHhQZitaUzh0dW5FUlMzbkp6cWZHRE1lU3dEb0luWDdlbVBOQWdEdFZlL2tyRTRpS2sxcDQ1eW5LYS9LTjkwaDN6cUhqZnNsUDJ3OEdIcU52TDdwK0QyNHEvL01LSEMrSkI5SEFPaXFscDNxYmN2TmRRdEFxU25YYXNlZTliTnlmMEpFVk5nbVJpcDluZUVuQnlLUUovcnlQblBEWHlaKy9jQkRleTk4c3J5KzZmakZnZk5CNDNFRWdDNVRONjAxMWl3QVVHNTFQRzFzV2liM0owUkVoVTI1MWh2bE1BVHlSbDlYOHNQR0EzdWJ2TGJwK0NYQjBIbGhxNjdsNHdnQVhiV3ZQdm5KWExsbUFjQ0VhLzJLM0o4UUVSVTY1VlgvWEE1RElHL1ViZXZOVFgrSlJMN3phL0xhcHFsTDA4MUxZOSsrV2o2R0FOQnQrcHBWeG5vRkFJbG5mU1Z0MUU2VGV4UWlva0tuUGV1U0tRWWlrQ3Z4M3JxeDZTK0x5Sy9yUTd1R255MnZiWm82RlF5OVVUNkdBTkJ0NnU0Qlk2MENnQTdkcVAybTNKOFFFUlUrMWJEMnk0RUk1TXFXM3NtdnNaWWIvN0tJQXVjV2VWM1QxSDEzei9EVDQxYjltL0l4QklDdThwMVVYOVpucmxjQTBLaCt2VDB5OENTNVJ5RWlLblRwcDg4K1EzbVZ3OFpRQkhKRTcxaGhidnhMSkFxY1A1TFhOazJkOHAyUHlzY1BBTHBOM2JyT1dLc0FvRU0zYSsrVyt4TWlvc0tYakZRcXFzRTMzU0hmOU00MXhzYS9MS0tnZmtUdmRWNG1yMjB5aTRLaDFhRmZQeUlmUXdEb3FqRjc4aE81Y3EwQ2dNUzFIdVJUVDBSVXlwSm05YlhHVUFSeVJ0Mnh3ZHo4bDRhOVAwMTdsc2hybTU1WXVxdi9WTlZ5N2pBZlB3RG9yczYzcjhwMUNnQTZWTU42bjl5akVCR1Zvc1N6L2tnT1JTQlhtdGJrVjFuTHpYOVpIUEx0ZjVEWE5abkYvdEE3NUdNSEFOMm1kbTAwMXlrQTZIeFMzNjE4NitGRzdTbHlqMEpFVklwaXQvcGZjakFDdWJLMTE5ajhsMFhZY3RweGEyaWR2SzdwaVlWakc1NFhCODUzNU9NSEFGM0ZJZU1BVG9CUFBSRlJxZE91dFVzT1JpQlA5SlVyelJ1QWtnaGJ6b09kUHllVDF6WDlxTTZmSk1hKzh4bjUyQUZBdDZsYk9HUWN3UEZVSHVKVFQwUlUyblo5b3Y5VTVWbktISTVBZnFnYitvMGJnTElJZy9xbjVYVk5UMHdGemxEb084ZmtZd2NBWGJXdm5pYWpOV09OQW9BT3Z1R09pRXFkOHF5emxXY2RrOE1SeUJOMTE0QjVFMUFTMFpqeldubGQwNCs2Zitmd0dYSGdCUEp4QTRCdTA5ZXNNdFluQUpqVXFINmRiN2dqb2xKM1pJdDFnVEVjZ1R4cDFpYS8wbHJlQkpSQjFISU90aCs2OE1ueXVxWWZGZm5PbjhqSERRQzZyZk9QSU1iNkJBRGZwNzNxdStRZWhZaW9WR20zK2s0NUhJRmMyYmJjdUFrb0RiOSttYnltNlVmcC9jTXZqWUo2WkR4dUFOQk5MVHZWMjVlYjZ4TUFmTTlYMmp2T1BWM3VVNGlJU2xYaVZ2OTlpZ0VKNUlhK2FwVjVJMUFTVVREMDYvS2FwdStWcGoxTHc4RFpMaDh6QU9pMnpybURjbTBDZ0IvUWpkcGI1VDZGaUtoMDZVYmxSamtnZ1R4Uk42MDFiZ1RLSUd6VmszRHZ4dWZLYTVxK1Yrd1AvVXpZY3RyeWNRT0FydG85bUNaTmMyMENnQTdsV2ZlbW4rQmJpWW1vNUhXK2ZseDcxZ0U1SklFOFVYZVg4N0R4c09YY0lhOXArbDZQN2g4OEt3eWNyOG5IREFDNnluZFNmZmtLWTEwQ2dBN2xXdTJrV1h1RDNLY1FFWld1cUZuOU1iN3BEcmsyV3BzOGE4TzRJU2lCeUhmK1ZGN1Q5TDFDMy9rNytYZ0JRTGVwVzlhWjZ4SUFmSjl1V1BkMGpnR1EreFFpb3RLbDNNcWdISkpBbnVoTHkzblllT2pYanliQjBIbnltcWFlbm5Ednh1Vmg0RXpJeHd3QXVtcHZmZklmUU9TNkJBQWRuWC9nMXlQVkMrVStoWWlvbEduUGVwc2NsRUNlNkd2S2VkaDQxS3JmbDI3bVg5SmtPM2NPbnhLMTZqZkt4d3NBdWsxZnVkSllrd0RnaHhyVzlaMGpUdVJlaFlpb2xHbXYrZy9Hb0FSeVJOMjh6cmdoS0lQSXQvOUpYcy9VMHhQNXpxL0p4d29BdWszZHR0NVlqd0RnQjFTamN1U3dXMWtyOXlsRVJLVXRjYXRYeUdFSjVFbDh6MGJqcHFEb1F0OXBIMnc1Zy9KNkxudnQ4UXVlRmZ2T0kvTHhBb0N1MmxkUGt5Mzh1UjJBNDlOdTFaWDdGQ0tpVXBjMHJHL0tZUW5rUm1rUEc3ZS9sZnFiVHBQWGM1bExlM3FXeElIelNmT3hBb0R1MGxldk10Y2pBUGcrNVZwYWUzM255TDBLRVZGcGE0L1VucWs4NjZnY21FQmU2TXY2akp1Q2NyQS9KNi9uc25kd2JHaGo1eEIyODdFQ2dPNVJkMnd3MWlJQWVBTFgrbGU1VHlFaUtuVVR6ZW9hWTFnQ09hS3ZYVzNjR0pUQytORHI1ZlZjNWxLL2Rsb2NPSHVOeHdrQXVtbnl6KzE2amJVSUFINUFlNVZ2dDBlcno1SjdGU0tpVXFkR2FyOGtCeWFRSityVzhoMDJIZ1gxc0gzZitxZks2N25NeGVQTzc4bkhDUUM2alQrM0F6QU43NVA3RkNLaTBqZmhWdjlxaW9FSjVFYThaOUM0T1NpNnlMZXZsdGR5bVl2M0RiOG9iam1INU9NRUFOM0VuOXNCT0puWXRlNS9ZT1JGVDVKN0ZTS2kwcWM5cXltSEpwQWJXMnBwN0pmd3NQSHhvZCtSMTNKWlM5T2VKVkhndU1aakJBRGR4Si9iQVRnSjFiRGFFODNxbStSZWhZaUl2dmROZDErV2d4UElDMzM1Q3ZNR29lQkMzemtjN3g5OGdieVd5MXJrMnhlRkxhY3RIeWNBNkNaOUZYOXVCK0JrS25la2FjOVN1VmNoSWlwOTdhdFdQRmw1VmI3cERybWxyMXRqM0NDVXdKNjBwMmVKdko3TDJFTjdMM3h5NkR0Zm51SXhBb0N1VWJldE45WWZBSGc4MWFnY2ladlZBYmxYSVNLaXlmT2VyRjdsV20wNVBJRzg2TndReUp1RUV2aWd2SmJMV3VqYmZ6WEY0d01BM2JPM25pYWpOV1A5QVlESDAyN2xDM0tmUWtSRTN5OGVxYjVlRGs0Z1R6bzNCY2FOUW9HRkxlZll4UGp3Y25rdGw3RkRZOFBWc0ZYWDhqRUNnSzd4blZSZnNkSllld0RnOFpSWENkVWx2UytXZXhVaUl2cCt5clhlTDRjbmtCdGJlaWR2REl5YmhRS0xXczVYMDNUVE1ua3RsNjIwc1dsWjNIS3VsWThQQUhTVHVtV2R1ZllBZ0tCZDZ5L2tYb1dJaUI1WDRsVS9LNGNua0JkNlJ4a1BHN2Yvbjd5T3kxam9ELzJTZkd3QW9LdjJES1pKa3orM0EzQVNqY3BYMCszOVo4cTlDaEVSUFM3bFdtUEdBQVZ5UXU4czMySGpPckF2a05keDJUb3daajhqRHV4dnljY0dBTHJHdDFOOWVaK3g3Z0RBNDZtRzFaNXdyVGZLdlFvUkVUMnV0RkU3VFhtVkNUbEVnYnhRZDJ3d2J4Z0tMQXFjNzdRZkdIaVN2SmJMVnVRNy95WWZHd0RvSm5WRHY3SG1BSUNrRzVVYjA4MDlTK1ZlaFlpSUhwZStwUGZsblhmcjVSQUZjcUZwcGZHKzBoMDJ2a1ZleDJVcmJnMnRDLzM2VWZuWUFFQzNxTHNIekRVSEFBVFZzSktKa1VxZjNLc1FFWkZJTjJzWHlTRUs1TWJXRWg0MlBqNzBxL0k2TGxPK1h6c3Q5cDFkOG5FQmdLNFpzMU85YmJtNTVnQ0FvRHpyWTNLdlFrUkVVeFM3MWQrWFF4VElDMzNsU3ZPbW9jRENWbDBmSEwvZ1dmSTZMbE94Nzd4TFBpNEEwRTM2bWxYR2VnTUFwc3BEYWVPY3A4bTlDaEVSVFZIaVdwOHdCeW1RRDUzek9PUk5RNUZGZ1hPTHZJYkxWTHhuNElWUnl6a29IeGNBNkJaMTIzcGpyUUVBU2JsV1c3blZYNU43RlNJaU9rNjZZZDB1aHltUUYrck9zaDAyYnI5UFhzTmxLVTE3bGtTK1BTSWZFd0RvbWoyRGFUSmFNOVlhQUpDMFo5MmFObnFXeWYwS0VSRk5VWnIyTEZWZUpaTERGTWlGem1Ialk3WjU4MUJRblFPMjlSZnRjK1IxWEpiMCtOQ0ZZY3RweThjRkFMckN0MU45ZVorNTFnQ0FNSG5JK0JZT0dTY2ltbmJxa3Q0WEs4ODZKZ2Nxa0F2YmxwczNEd1VXdFp3dmx2VnJmQi9jMVg5bUZOai9LeDhUQU9nV3RYT051YzRBd0JSVW8vcFJ1VmNoSXFJVGRIaTBPaXlIS1pBWCtxcHlIVFllQmM1SDVEVmNsaUovYUxOOFBBQ2dXOVJkQThZYUF3QlRjaXNQdExkV3pwSjdGU0lpT2tIYXRYN0xHS2hBVHFnYjF4bzNFRVVWK2s3N1lNc1psTmR3R1RxNDF6Ni84eTEvOGpFQmdLN1lWMCtUcmIzR0dnTUFrbXBZN2FSWmU0UGNxeEFSMFVucWZHUlVEbFVnTDlUZEErWk5SSEU5M0w3dm90UGxOVnowMHNhbVpiRnZYejNGNHdFQWMrYzdxYjVpaGJHK0FNQlVsRmZkMGZrQ0ZMbGZJU0tpa3hTNzFldmtVQVZ5b1ZsTDQxWjVEaHVQQS90aWVmMldJUlU0djJBK0ZnRFFIZXJHZm5OOUFZQXBLSzhTNmkyVmw4cTlDaEVSbmFTMHAyZUpibGlQeWNFSzVNTDJjaDAySHZ0MjZUN2luZDQvL1BRNHFEOWtQQllBMEFXZFQ4OGFhd3NBSE4vNzVGNkZpSWltVWRoYzhWemw4azEzeUNkOTlTcmpScUtvd3FBZWZlZkxyM3FhdklhTFhoUU1mVXcrRmdEUUZXT2M4d1JnK3JSWDJaTitvdjlVdVZjaElxSnBkSGkwdGw0T1ZpQXYxRTNsT1d3OER1clh5ZXUzNk1YN2g5ZUdRZjJJK1ZnQXdCeDF6bm02Y3FXeHJnREFWTFJYbVRqYzdGMG45eXBFUkRUTkp0enFyOG5oQ3VSRnZHdWplVU5SVUdFdzlMdnkraTF5NmE3K1UyUGYyU1VmQndEb2hzNDNwY28xQlFDT3k2MytpOXlyRUJIUkROS2U5YmZHY0FYeVlMUThoNDJIZnYySWFqa3ZsdGR2a1l0OTU1M3ljUUNBYmxCM2NjNFRnQm41U3Z1cUZVK1dleFVpSXBwQkUyNTEyeFFERnNnOGZXbUpEaHR2T1g2WnZ0STMzai80Z3RpM0R4aVBBd0RNMVQ3T2VRSXdmY3F6am1xdjl5ZmtYb1dJaUdhWWJsUy9Mb2Nza0FmNm12SWNOaDRIenQvS2E3ZW9kZDVraTN4N1pJckhBQURtcG5QTzA0NFZ4bm9DQU1kWC9hemNxeEFSMFF6N1R1T2NwM1hlelRlSExKQjk2cFoxNW8xRkFZVXRweDIzaGtwendLVWVIN3B3OG5lZTRyRUFnTGxRTzljWWF3a0FIRmZEK21aNmNkOHo1RjZGaUlobTJFU3pkNlV4WklHY2lPOHB5V0hqcmZvM2ZiOTJtcngraTFpNnEvL015SGUrWkR3R0FEQkg2bzROeGpvQ0FNZWpQT3RZMHF5OVFlNVZpSWhvRmluWGVxTWN0RUF1bE9pdzhkaDNQaU92M2FJV0I4NEhqZDhmQU9acXorRGt1bUdzSlFCd0hOcXJOY3AwM2lZUjBieVdlTFhOY3RBQ2VhQXY2ek52TG9ycmRmTGFMV0lIOXcxV3dsWmRUL0g3QThEc3RlekpMNmlRNndnQUhJOTJyVWZENW9ybnlyMEtFUkhOTXUxV3ZpQ0hMWkFIK3RyVjVnMUdFZm5Pb2ZiK3diUGt0VnUwMHNhbVpYSEx1Y2I0L1FGZ2p2VFZxNHcxQkFDT1J6V3N0bktydnlqM0trUkVOSWVVWjkwckJ5NlFCK3JXY2h3MkhyV2NhK1IxVzhUVXVQMG0rYnNEd0Z5cG05Y2E2d2NBbkloMnF5NS9ia2RFMU1YYUl3TlAwbDdsc0J5NFFCN0V1d2VObTR4QzhwMTN5V3UzYUIzd0I1NForL2Ezak44ZEFPWkEzVFdRSmsxei9RQ0E0OUZ1NVZ2cDl2T2ZMZmNxUkVRMGg1S1JTcVh6c1ZJNWRJSE0yMUpMWTcvNGg0MkhnWE00dm0vNFJmTGFMVnFSNy95Ny9OMEJZRTcyMXROa1M2KzVmZ0RBY2ZEdGRrUkU4MVRpOWY2MEhMcEFIdWpMUzNMWWVNdHVGZjFqMzdIdnJBLzkrbEhqZHdlQTJlb2NNSDVabjdGMkFNQ0phTmU2T08wcDlyNkxpR2hSVWczcmZYTG9Bbm1ncnl2SlllT0IvWC9sZFZ1a1VyOTJXdHlxN3paL2J3Q1lQWDBOQjR3RG1DRzM4c0IzdDZ4OHV0eXJFQkZSRjBwYzY5UEc0QVZ5UU4yMjNyalpLSnF3NWJUak1idGZYcmRGS213Ti9hNzh2UUZnTGpoZ0hNQk1LYTk2Vkx2VlY4dDlDaEVSZFNudFdidms4QVh5SU41Yi9NUEdROTk1TU4zVmY2cThib3RTdkcvNFJWSExPU1IvYndDWUxRNFlCekJMSDVQN0ZDSWk2bExwenVGVHRHZnBLWVl2a0cxYmVrdHgySGpzTzUrUjEyMVI2cHhqcFlLNlovek9BREJiZXdZbnY0ekNXRE1BNEFSVXc5cWZidTgvVSs1VmlJaW9TK2t0bFpmeVRYZklJNzFqaFhuVFVVeXZrOWR0VVlxQ29kZE0vbG1oK1RzRHdNeU4yYW5ldnR4WUx3RGdSRlREU2c2N2xiVnluMEpFUkYzc2lHZTlTZzVnSUEvMDlXdk1HNCtDaVlKNjJONC9lSmE4Ym90UWUrK0ZUNDc4K2xmazd3d0FzK0k3cWI1eXBiRldBTUEwL0puY3B4QVJVWmZUemRxN3B4akFRT2FwMjR0LzJIamNjcTZWMTJ4UmlzZWR2ekYrWHdDWUpiVnpqYkZPQU1CSk5TbzNkbzRoa2ZzVUlpTHFjb2xuL1pzeGhJRWNpUGZXalp1UDRySGZJNi9aSXBUNGRpM3k2NG41K3dMQXpIVysrVlN1RVFCd010cXJmTHU5cGZmRmNwOUNSRVR6VU9KVmI1YURHTWk4eWNQR3pSdVFJZ245K2hIVmNncTNJZXI4NjJMVXF0OG9mMThBbUEyMWEyT2FORGxnSE1ETUtNODZOdUZadnlEM0tVUkVOQStsbTN1V0tzODZJSWN4a0hVbE9Xdzg2SHdibkx4dTg1NGFIL3JWS1g1WEFKaTV2ZlhKZjR5UWF3UUFUTU4vcHozRjIyY1JFV1d5K1BPVkYzVGU5WjlpR0FPWnBuY1cvN0R4UTc3OUQvS2F6WHVIZHR2UGlWdjFSK1h2Q2dBejFySlRmV21mc1Q0QXdNa296N3IzNFVidEtYS2ZRa1JFODVUeWV1dHlHQU41b083WVlONklGSTN2ckpmWGJKN3IvT3RpN0R1Zk1uNVBBSmdwdnRrT3dDeHB6MUlUemVvYXVVOGhJcUo1VERlcnZ5RUhNcEFIOGI1aUh6WWUrYzdEcVY4N1RWNnplVTc1ZFR0czJjZms3d29BTTZXdjU1dnRBTXljYWxqdHBGSDlQYmxISVNLaWVVNjcxa2ZrVUFZeWIydnhEeHVQeHB6UHkrczF6N1h2dStqMHFPWDQ4dmNFZ0psU3Q2d3oxd1VBbUFiVnNMWjN6cnlWK3hRaUlwcm5FcmQ2aFJ6S1FOYnBLMVlhTnlORm93S25VTisrRWdYMisrVHZDQUF6cGU3Y2tDWk5jMTBBZ0pOcVZMNmFYdGIzRExsSElTS2lCVWczcWc4Ymd4bklPTFd6MzdnaEtaSXdjT0wwL3VHbnkrczFyK2w3blpkRmdSM0ozeE1BWnVTZWpXa3lXalBXQkFBNEdkV3drczVadDNLUFFrUkVDMUI3cFBaTTVmSk5kOGlmenI5OEd6Y2xCUksxN0p2azlaclgwclJuYWV6WEw1Ty9Jd0RNeUw3NjVKOWN5L1VBQUU1R3VWWmJOYXozeVQwS0VSRXRVTEZiV1N1SE01QjVUU3VOeHdwKzJIakxMc3dHS1I0ZmVuM1ljdHJ5ZHdTQWFXdlpxYjZzejF3UEFHQWExSWgxS2VjOEVSRXRZcXBSKzJVNW5JSE02eHcyTG05TUNpVDA2MGUxUDN5dXZGN3oySGQydmVwcFlXQi9YZjZPQURCdHZwUHFLMWVhYXdFQVRNOVhEbHpNT1U5RVJJdWFkcXQvUGNXQUJqS3RjeE5pM0p3VVNCUTRYMHJUellYNDE3bkl0LzlaL240QU1CUDZ1dFhHT2dBQTA2RTlTeDF1OXE2VCt4TWlJbHJndEd1TnlpRU5aSjI2b2RpSGpVZkIwTWZrdFpySG9uRm5UUmc0aCtYdkJ3RFRwVzVjYTZ3QkFEQWRxbUcxRDQ5YXZ5WDNKMFJFdEFnbERldkxjbEFEV2FmdUhEQnVVSW9rOUoxWHltczFiNlc3K2s4TmcvcWQ4bmNEZ09sU3Q2MDM1ajhBVEp0YitaODA3VmtpOXloRVJMVEFQZnFmbGJPVVp4MDFCaldRWlpPSGpkdkdUVXFCZk9mQlhmMW55dXMxYngxcTJiOHp4ZThHQU5PaTdocVluUGZHR2dBQTA2QWExYjNwOXZ6dnA0aUlDbEhvV3IyZHJ4MlZ3eHJJdEczTGpadVVJZ2w5ZTd1OFZ2Tld2SC93QmJGdkg1Qy9Hd0JNeSs3Qk5CbXRtZk1mQUtaQmU1VnZhNi92SExrL0lTS2lSU3J4S2o4dmh6V1FkZnFxd2g4Mi9qWjVyZWFwenNmYkk5Lytndnk5QUdCYTl0WW52OUZVem40QW1BN2xWUTRubnZXVGNuOUNSRVNMV05LMDNpOEhOcEIxNnNiaUhqWWVCczVFNUE4L1gxNnJlU3BxT2E4T1cwNWIvbTRBY0ZKamRxcTNMemZtUGdCTXgrUmZkRFNySDVCN0V5SWlXdVMwVi8yY0hOcEExcW03QzMzWStGNTVuZWFwaC9aZStPUXdjTDQ4eGU4RkFDZldzbE45K1FwajVnUEFkT2xHWlV1YTlpeVYreE1pSWxya1ZNTnF5YUVOWkZxelZ1ekR4bjNuYitSMW1xZEMzL2xyNDNjQ2dKUHhuVlJmdWRLYytRQXdUWjM3bXJSUmU0cmNteEFSMFNLWE5tcW5LWGZ5YjZLTjRRMWtWb0VQRzUvOFU3VXh1MTllcTNrcERPcTlrVjlQNU84RkFDZWpyMTF0em5zQW1DYmRzQjdUSTdWejVkNkVpSWd5MEVIUE9rODErS1k3NUl1K2FwVngwMUljOVlkOHYzYWF2RmJ6VUxweitKU29WYi9SL0owQTRNVFV6bjVqMWdQQWRDbXZNcUhkNnF2bDNvU0lpREtTYnRZdWtzTWJ5RHAxMDFyanhxVTQ3SXZsZFpxWEl0OTVpL243QU1DSmRXYTZuUE1BTUYzZi80ZjAzNVg3RWlJaXlsQ3FVZnRET2NDQnJDdnlZZU1xR0hxanZFN3pVUHMrK3pseHkzNU0vajRBY0NMcXR2WEdqQWVBbVZDdTlSOXAyck5FN2sySWlDaERKWjcxU1RuQWdVenJIRGJlS3VaaDQ2SHZxQU5qOWpQa2RacjFPaHUrT0toL1d2NCtBSEFpNm80TmFkS2NZczREd0RScDE3ckJiK1R6dUFJaW9sS2wzZXFkY29nRG1iYTl1SWVOUjM3OVZubU41aUUxYmcrSExmdVkvSDBBNExqdUhwajh4d1JqeGdQQXRGWCs5K0JvOVZseVgwSkVSQmtyYld4YXB0eEtaQTV5SUx2MDFjVTliRndGOXZ2bGRacjEwdnVIejRpRCtyajhYUURnZU5SZEEya3l5aHRQQUdaUGU1VnZKNlBWOCtXK2hJaUlNcGk2cFBmRnlyT095V0VPWkZsUkR4c1BmZWZZb2RhUUphL1RyQmNGUS85SC9pNEFjRHpxenM2ZjJ2SEdFNERaVXcwcjBTUFZDK1dlaElpSU1wcjJlbDhoaHptUWRmR3VqY2JOVEJHRWdmTzFOTjIwVEY2bldVNy83L0M1a2U4bytic0F3RlI0NHduQVhHblBPcW85NjIxeVQwSkVSQmxPZTladnk0RU9aTnBvY1E4YmozMzdQK1UxbXVVNmY3WWJCL1pWeHU4QkFGTlF0Ni9uY0hFQWM2SmNxejNoVnY5YTdrbUlpQ2pqSmE3MXIzS29BMW1tTHkzdVllT3hQL1F6OGhyTmNtcmNmcFB4T3dEQUZOUnR2UEVFWU81MDA3bzRUWHVXeWowSkVSRmx2TVNyWEN1SE9wQmwrcHBpSGpZZUJmV3d2WC93TEhtTlpyVUQvc0F6NDhEK2x2dzlBRUJTdDZ3elpqa0F6RmpEdXI2OTQ5elQ1WjZFaUlpeTN4THRWcjVqREhZZ3c5VE54VHhzUFBLZG5mSUN6WEpoTVBSeCtUc0FnTlQ1Z2dnNXh3RmdwbFREYW4xM3k4cW55LzBJRVJIbG9IWnp4WFA1cGp2a1RYeFBNUThiVjRIelhubU5aalcxM3hrTS9mcFIrVHNBd09PcEcvcU5HUTRBTTZVYjFhKzNtMzB2a3ZzUklpTEtTYkZyYlpEREhjaTBnaDQySHZuMW85b2ZQbGRlbzFtc2ZkOUZwOGN0dXlWL0J3QjRQSFg5R25PR0E4Qk1OYXpISmx5clYrNUhpSWdvUitsRzdhM0dnQWN5VEYvYVo5emdGRUhrMTcvUytlWTRlWTFtc2M0bnRPVFBEd0EvNUR1cHZuYTFNYjhCWUthMFY0a09lNzExdVJjaElxS2NOZUZaZnl1SFBKQmwrcHJWNW8xT0VZdzVuNVRYWnhZN01HYWZFL3BPYlB6OEFORFJzbE45MVNwamRnUEFUS21HbGNTZTliTnlMMEpFUkRsTXVkWmxjdEFEV2RiNXhpVGpacWNBb3BiOVUvTDZ6RnBwdW5scDNMSjN5SjhkQUNaMTNuaTZZb1V4dHdGZ3BwUlhQYXE5eWx2a1hvU0lpSEphNS9BK09leUJMQ3ZpWWVOUlVBOVRmL2dwOHZyTVdyRnZ2eUZzT1czNTh3TkF2SytlNnN2NmpKa05BRFAxdlM5RHF2MkIzSWNRRVZGTzYzeFZxZmFzbzNMZ0E1bFYyTVBHblozeStzeGFCOGJzWjhSQi9TSDVzd05BdkxlZTZ1M0x6WmtOQURPa0dsWjd3clUrbVBiMExKRjdFU0lpeW1rVHpkNlZjdUFEV2RiNVYzWGpwcWNBb3BiOVBubDlaaTNsTy84bWYyNEFpSGNQcHNuV1htTmVBOEJzYU5mNlNKcnl4aE1SVWFHYThLeGZrQU1meUxMT3R5Y1pOejQ1Rjdic1l3ZjNEVmJrOVptbDR2SDZRT2pYajhxZkhVQzVxYnMzcHNtV21qR3JBV0JXWE9zVGFkcXpWTzVEaUlnbzUwMDByYjh3aGo2UVlVVThiRHhzT1Y5TjAwM0w1UFdabGRyM1hYUjZIRGo3NU04Tm9OelVIUnZTcE1rYlR3QzZRM3ZXNTlOR1QyYjNRMFJFTkllMFZ4MlJneC9Jc3M2ZmQ4Z2JvQUw0TDNsdFppa1ZPTytkNG1jR1VHS2Rmd2hJbXVhTUJvRFowSjUxU2JweitCUzVCeUVpb29La1hPdUxjdmdEbVZYUXc4YmpzZnJyNWJXWmxRNk0yZWVFdmhNYlB6T0EwbEkzOUp2ekdRQm1TYm5WYmJ6eFJFUlU0Tm9qTDNxU2FsU095QVVBeUtvaUhqWWVCazZjZnZsVlQ1UFhaeFpLMDgxTDQ1YXpRLzdNQUVyS2R5YlAzWk96R1FCbVM3bldaZTBkNTU0dTl5QkVSRlNnRXUvOHFuS3R0bHdFZ0t3cTRtSGpVVkMvVlY2YldTbjI3VGVFTGFjdGYyWUFKZFN5VTMzbFNtTXVBOEJzOGNZVEVWRkpTa1pxUHlNWEFTREwxSzNGTzJ3ODh1M044dHJNUWdmRzdHZkVRZjBoK2ZNQ0tLRjk5Y2xQbnNxWkRBQ3pwUnJXZHQ1NElpSXFTWWxiL1dPNUVBQlpWclREeGp1ZktvcGE5Wlh5MnN4Q2tlLzh1L3g1QVpUUTdzRTAyZFpyekdNQW1DME9GeWNpS2xtSlovMjNYQXlBek9vY051NFg3YkJ4KzF1K1h6dE5YcHVMWFR4ZUh3ajkrbEh6NXdWUUp1cXVnY25aYTh4akFKZ2wzbmdpSWlwaDJxdnNsZ3NDa0ZWRlBHdzg4dTBSZVYwdWR1MzdMam85YnRrdCtiTUNLQmQxMi9vMGFmTEdFNER1VVo3MXlaMmJlZU9KaUtoVXBaL29QMVY1bHBhTEFwQlYrcm9DSGpidU8yK1IxK1ppRi9uMVA1WS9KNEJ5VVRmMEd6TVlBR1pMTmF6MlJOUDZjSnIyTEpYN0RpSWlLbmg2NVB5WGRSWUN1VGdBV1ZXMHc4WkQzem1jM2ovOGZIbHRMbWE2TmZqeU1IQmkrYk1DS0luT045cGRzOHFZdndBd1c4cXpqbW5YK21DYTlpeVIrdzRpSWlwQnVsbTlVQzRPUUpiRmU0cDEySGdjT0VHV05tSnBZOU95UTM3OXlpbCtUZ0JsTUZaUDlZNFZ4dXdGZ05sU2pjcVJ4TFhlay9aa1o3OURSRVFMWEdjaGtBc0VrRmxiaW5mWXVQS2RqOHJyY2pFTFcvYWI1TThJb0NUMmRMN1Jicms1ZXdGZ2xsVERTcFJudlZudU40aUlxR1FsWHZYL3lVVUN5Q3A5ZWZFT0d3L0hoaTZVMStWaWRXalg4TFBqd0hsWS9vd0FpbS95RysyMmNMQTRnTzVScm5WUWo5UXVrdnNOSWlJcVlZbFh2Vmt1RkVCV0ZlNnc4Wlp6S1BXSG55S3Z5OFVxOXAxUEdUOGpnTUpUdDZ4TGs2WTVjd0ZnOWlvUEhXNVUrK1ZlZzRpSVNsam5uQm50V1FmTnhRTElwcUlkTmg2MTZqZks2M0t4T2hRNFEySExQaVovUmdBRjVqdXB2bTZOTVdzQllDNlVhOTNiK1ZJanVkY2dJcUtTRm0rdHZLRHp6Uk55d1FDeXFtaUhqVWVCODJmeXVseU0yZzhNUENueW5Ydmx6d2Vnd01ic1ZGK3gwcGl6QURBWHVsRzVNYjJzN3hseXIwRkVSQ1ZPTldxMlhEQ0F6TnJTVzZqRHhzT1cwNDVhOVpYeXVseU1vbkg3eitYUEI2REE5Z3ltZWpzSGl3UG9IdFd3MnRxdC9NOTlIejMzZExuUElDS2lrcWZkNnR2bHdnRmtWZUVPRy9lZFIxSy9kcHE4TGhlNnBEVmtSWDVkR3o4ZmdFTGlZSEVBM2FiZHloSGxXdS92SE9raDl4bEVSRVE5MnJQK1VTNGVRRloxemlXUk4xRjVGZ2IyTm5sTkxuVHB6dUZUT3VkT3laOE5RREdwbTlkeXNEaUFydEplSlZKdWJaUGNZeEFSRWYyd3BHRmRLUmNRSUt2VWJldU5HNmxjODUxM3lXdHlvWXVDK3E4YlB4ZUE0bW5acWI1bWxURlhBV0F1T204OGFiZjZhcm0vSUNJaWVrS0pXL21XWEVTQXJJcjNGdWV3OGM2M3l1a3YydWZJYTNJaGk4YWRINHVEK25mbHp3YWdZUGJXVTMxWm56RlRBV0F1Rkc4OEVSSFJkR3FQVnAvRk45MGhONHAyMkhoUWZ5Qk5OeTJUMStWQzFUbVRJZkx0TDhpZkMwQ3hxRjBiMDJScnJ6bFRBV0FPbEdjZFVGNXZYZTR2aUlpSWpHSzNzbFl1SkVCV0ZlMnc4YzRiUC9LYVhNaWlZT2cxa2U4Y2t6OFhnT0pRdDY1TGt5WUhpd1BvTHUxYWowNDBxMnZrM29LSWlHaktKbHpyVitSaUFtU1Z2cjVZaDQxSHZ2MTJlVTB1VkkvdUh6d3I5T3NQeUo4SlFFSDRkcXF2WFczTVVRQ1lLKzFaMzBoR2FqVzV0eUFpSWpwdTJxdjlqVnhRZ0t3cTBtSGpZVkEvRXQ4My9DSjVUUzVVVWVEOG8veVpBQlJFNTN5bnl6bmZDVUQzS2RmNm9tclVYaUwzRlVSRVJDZE1OeXBiNUtJQ1pGWG5oc3E0eWNxcHlMZnZUOVBOUytVMXVSREZyYUYxb1Y4L0luOG1BUG1uN2g2WVBCOVB6azhBbUN2dFdidkM1b3JueW4wRkVSSFJTVXM4Nnl0eVlRRXlhZkt3Y2ZOR0s2OGkzN2xFWG84TDBYMDdMam85RHB3OTh1Y0JrSC9xNXJWcDBweGlmZ0xBWExuVzFZLytaK1VzdWE4Z0lpSTZhV21qOWhUbFdVZU54UVhJSUwxamhYR2psV3YrMER2a05ia1FLWC9vRDQyZkJVQyt0ZXhVWDczS21Kc0EwQTNhclg0dWJkUk9rM3NLSWlLaWFUWFJyQzZYaXd1UVZVVTZiRHowNjBkVjhJcXo1VFU1MytuVzRNdWp3SW5sendNZ3gzWVBwbnI3Y21ObUFzQmNLYzg2cHB2V2g5TE5QWXR5VEFBUkVSV2t4S3Y4dkZ4a2dLd3ExR0hqTGVmQm5UdUhUNUhYNUh5V3BwdVd4YjU5dGZ4WkFPU1h1bjE5bW96V2pIa0pBSE9sM01waDdWcS9sZmIwTEpGN0NpSWlvaG1WZU5hZnlZVUd5S29pSFRZZUJ2WTJlVDNPZHlxdzN5eC9EZ0E1NVR1VG53YVZjeElBdWtHNTFzSEVzMzVTN2lXSWlJaG1sWGF0aStWaUEyUlMwUTRiYjludms5ZmpmQmFPdmZKNWNlQjhXLzRjQUhKb2J6M1ZsNjh3NXlRQWRFT2o4dFdKWnU5S3VaY2dJaUthZGFwaHRZd0ZCOGlnb2gwMkh1MXoxc2pyY2I1SzA1NGwwWmp6ZWZrekFNZ2ZkZGZBNUp2eGNrWUNRSGRVN29nYXRlZkx2UVFSRWRHc2ErODQ5M1R0VlNiTVJRZkluaUlkTmg3N3pzR0g5bDc0WkhsTnpsZFJVSDlONUR2SGpKOERRSDc0VHFwdTZEZG1Jd0IwZzNLdHR2YXN6ejh3OHFJbnlYMEVFUkhSbkVvODZ6elZzTnB5OFFHeXFIT29ybkV6bGxldCtqM3llcHl2SHJ0di9WTkR2LzZBOFRNQXlJOTk5Y2xQZjhxNUNBRGRvTHpxVWVWV1A4QTMyaEVSMGJ3VWpWUmZLeGNmSUt1S2RkaTQ4d2w1UGM1WGtlOThWUDczQWVRSGYyWUhZRDRwenpvWWU5YlB5djBERVJGUjEwb2F0VCtVQ3hDUVNWc0xkdGg0NEx4TlhvL3prUm9iMmhnRjlTUHl2dzhnQi9nek93RHpydksvNFJlcXkrWCtnWWlJcUtzbGJ1VS96VVVJeUo2aUhUWWU3aC9xazlkanQwdnZIejRqYmptKy9HOER5SUhPdDlueFozWUE1cE5idmVMQXhYM1BrUHNISWlLaXJ0ZjVOZ3RqSVFJeXFFaUhqVWRCUFdydkh6eExYby9kTHZMdFA1Zi9iUURacCs3WWtDWmJhc1ljQklCdVVKNTFWTHZXaDlMR3BtVnk3MEJFUk5UMTBrYlBNdVZaU2k1SVFCWVY2YkR4MEhlK3NYbWVEL1FNeDRlWGg2MTZJdi9iQURMTXQxTjkzUnBqL2dGQXQraEc5YnRKcy9wNnVXOGdJaUthdDFTajloSys2UTU1VWF6RHh1dDN5dXV4bTZXNytrOE5XODd0OHI4TElNUDJES2I2c2o1ajlnRkF0eWpQR3V0ODA3WGNOeEFSRWMxcjJ1dDloVnlVZ0V3cTJHSGpjYXYrelRRZFBrVmVrOTBxRG9iZVkvdzNBV1NXdW0xOW1venlaM1lBNWtmbkg1dTFXL21maC81bnhaUGxub0dJaUdqZTA4M3E3OGpGQ2NpaXdoMDIzbkxhRTBHOVYxNlQzVWgvMFQ0bjlPdVIvRzhDeUtBeE85VlhyekptSGdCMFMrZUlEZTFXMzU2bVBVdmtub0dJaUdoQlNsenJYK1VDQldSUmtRNGJmNXkva05ma1hJdjNEYitJYjdjRDhrSGRQWkFtMjNxTmVRY0EzYUlhbGZzbUdyVlZjcjlBUkVTMG9DVU42M3E1U0FGWlZLVER4bitvNWZocEZ3OGRENE42YnhqVUh6RCtPd0N5eFhkU2RVTy9NZWNBb0ZzbS84ek9zeTVwYjYzTSt6ZnJFaEVSblRUdFZiNHRGeXNnaTRwMDJQZ1BoQzM3V0xUUFdTT3Z5OW1rQS91Q09LaC9WLzQzQUdSTTUxRHh5MWNZTXc0QXVrVTFLdkZoci9ZTy9zeU9pSWd5VVh2Yjh1Y3B6em9tRnl3Z2M0cDIyUGpqUklIemVYbHR6cVRPeGpJTzdOOE9BK2V3L044R2tDM3FWZzRWQnpDL3RGZnhKMXhyWHM2VUpDSWltbFdIbTlVQnVXQUJXYVN2S05aaDQ0OFh0ZXBKY3U5d1ZWNmYweW5kMVg5bTdOZi9vM040dWZ6ZkJaQWhZL1ZVWDdYU21HMEEwQzJULzZEc1dwOTQ4QlA5WjhyOUFoRVIwYUttWGV2WDVjSUZaSkhlV2NqRHhuOG84cDJkYWJwcG1ieEdUOVFoMzY3RmdiTlgvbThCeUJaMTU0YkpUMi9LdVFZQTNhSmQ2OUhFcmY2YzNDc1FFUkZsSXUxVy8xNHVYa0FXRmZLd2NkTzB2dm11ZmQ5RnAwZSs4NmVSNzZncC9qY0FaRVhMVHZXMXE0MTVCZ0JkNVZhdmk1dDlMNUw3QlNJaW9zeWtQT3RTWXdFRE1pamVWN3pEeHFYUWQ0N0ZnZjJYNmE3K1UrVzEyc24zYTZlcFlPaU5VY3Y1b3Z6L0N5QmIxSzZOcWQ2KzNKaGxBTkF0eXJWMDRscnZUUnM5TS9ya05CRVIwWUtuWGV0QnVaQUJtVlBndzhhbkVyVWNQeDUzM2huN3p2cHczMUJmM0tyL2RPemIveEFHenRmay95MkFqUEh0Vk8zc1Q1UG1GTE1NQUxwRWVSVS8ra0x2U3JtM0p5SWl5bHhwby85cHl1V2I3cEI5UlQ1c0hFQ0IzTE14MVpmMkdUTU1BTHBGTlNwSGROUDZjUHJwczgrUWUzc2lJcUpNRnJuV2FybWdBVmxVOU1QR0FlU2M3NlRxUmo3dEJHQit4YTUxdjNZclB5NzM5RVJFUkpsT05hcHZrb3Nha0VVbE9Xd2NRQjd0SGt6MTVYemFDY0Q4NmZ5bGd2S3NUejcyMlhPZkt2ZnpSRVJFbVcvQ3RUNG9GemNnaThwdzJEaUFuT2w4MnVtbXRXblNyQmt6Q3dDNnBsSDllakpTZmEzY3h4TVJFZVVtN1ZaZFk0RURzcVpraDQwRHlBRSs3UVJnbmluUE9oYTcxcWZUTFN1Zkx2ZndSRVJFdVVwNTFyMXlvUU95aHNQR0FXUUduM1lDc0JENHRCTVJFUldsZEh2L21kcXRIREVXT3lCak9Hd2NRQ2JzM3BqcXkvaTBFNEQ1b3p6cmFPSlovOEdubllpSXFEQWwzdmxWNVZwdHVlZ0JXY05oNHdBV2xXOS8vNXZzK0xRVGdIblVzTDZzUjZvWHlqMDdFUkZScmt0R3JkY1ppeDZRUVJ3MkRtRFI3TnFZNmt2NXRCT0ErYU84eW1IdFd2L1V2bXJGaytWK25ZaUlLUGNwci9vbmN2RURNb2ZEeGdFc2hwYWQ2dXZYcEVsemlya0VBRjJpWEdzc2RxME5jcDlPUkVSVW1CTFArb3hjQUlHczRiQnhBQXROM1RXUUp0dVdHL01JQUxwRk5TcXhjcTMzcDd2NlQ1VjdkQ0lpb2tLbHZjcHV1UkFDV2NOaDR3QVd6Rmc5MWRlc051WVFBSFRMNUhtcmpjbzFlcVIycnR5YkV4RVJGYTUwNS9BcHFtRWxja0VFc29iRHhnRXNoTTZzU2JiMEdqTUlBTHJHclh4cndyVitKVTE3bHNpOU9SRVJVU0hUWHQ4NXFzRTMzU0g3T0d3Y3dMemFNNWpxSzFZYXN3Y0F1a1Y1MWFPSmEzM2l3RWp0bVhKUFRrUkVWT2c2WCtNcUYwWWdjemhzSE1CODhlMVUzYmcyVFpvMWMvWUFRSmRvcjdMbmNMTTZJUGZpUkVSRXBTaHBWbjlQTG81QTFuRFlPSUQ1b080ZVNQV2xmY2JNQVlCdVVaNTFJSEd0OTNTT3VwRDdjQ0lpb3RLVWVOWC9KeGRKSUdzNGJCeEFWNDNacWI2V0E4VUJ6Qi90V1VjVHIvclo5TExhOCtYK200aUlxSFFsRGVzV3VWZ0NXY05oNHdDNlJkM0dnZUlBNXBmeXJMSERualVrOTkxRVJFU2xMTjNjczFSNTFrRzVZQUpadzJIakFPWnM5OFpVWDc3Q21DOEEwQzNhcTN4YmU3VjM4U2QyUkVSRWp5c2VPZStGZk5NZE1vL0R4Z0hNUmN0TzlmVnIwcVE1eFh3QmdDNVFqY3FSeExNK2VXamszT2ZJL1RZUkVWSHBVNTQxSkJkUElHczRiQnpBYkhYK1pMZnpCcmFjS3dEUURjcTEydHFyM0JSOW9icEc3ck9KaUlqbysybTMrbmE1aUFKWncySGpBR1pzOStEa0c5ZHluZ0JBMXpRcVg1MXdyVGVtYWM4U3VjY21JaUtpeDZYYzZqOGJDeW1RTVJ3MkRtRGFPdDlpeDUvWUFaaEgyck1PS3MvNnMvYklpNTRrOTlaRVJFUTBSWWxuWFNVWFZDQnJPR3djd0VuNVRxcHVYY2VmMkFHWU41MXpuV0xYK25TN1dmMHh1YWNtSWlLaUU1UjQxaU55WVFVeWhjUEdBWnlFMnRYNUZycytjMzRBUUJkTWZqbVBXNzF1b2xGYkpmZlNSRVJFZEpMYW85Vm5LYzg2SmhkWUlFczRiQnpBY2UycnAvcWExY2JjQUlCdVVXNTFQR2xXWDV2MmNLNFRFUkhScklxLzBMdE9MckJBMW5EWU9BQ0RiNmZxcHJWcE1sb3paZ1lBZEVYRCtxYjJxdTlJZHc2Zkl2ZlFSRVJFTklNbVBPdk54a0lMWkF5SGpRTjRQSFhIaGpUWnR0eVlGUURRRFozRHhCT3YrdWRwby9ZVXVYY21JaUtpV1RUaDFmNUdMcmhBMW5EWU9JQU9kYy9HVk85WVljd0lBT2dHM2JDU3hMTStGalpYUEZmdW1ZbUlpR2dPS2JlNlRTNjhRS1p3MkRnQXpuVUNNSStVWngzVm52VjVQZHI3Y3JsWEppSWlvaTRVdTlaWDVBSU1aQW1IalFNbDFySlRkVU0vNXpvQm1CZmFzNDRwcjdvajRodnNpSWlJNXEvMjFzcFp5dVdiN3BCdEhEWU9sSkR2cE9yV2RaT2ZmSlF6QVFEbVNybFdXN3ZWbTVWbkRjbjlNUkVSRVhXNWNLVFNKeGRqSUdzNGJCd29GM1huaGxSZjJtZk1BZ0NZS3ozNXBwTjFqM2FycjA1N2VwYkl2VEVSRVJITlEvRkk3UTF5VVFheWhzUEdnWkxvSENaK3hVcGpCZ0JBTnlpdjRpZXU5Ym8wNVUwbklpS2lCUzFwVmo4Z0YyWWdVemhzSENpK3ZZT3B2bWFWZWYwRFFCZDAzblJTcnZYR05PMVpLdmZDUkVSRXRBQnAxN3BZTHRCQWxuRFlPRkJnWS9WVVg3Y21UWm9jSmc2ZysxU2pjdCtFWjcyNTBlaFpKdmZBUkVSRXRJQXByeExJaFJySUVnNGJCd3FJYjdBRE1JODZienFwUnZWWGQyNGVQa1h1ZlltSWlHaUJ1KytqNTU2dXZNcGh1V0FEV2NKaDQwQ0IrSGFxYmxtWEpsdjRCanNBM2RmNTg3ck9KNTE0MDRtSWlDaERKYVBWOHp0Zk15c1hiaUJMT0d3Y0tBRGZTZFZ0NjlOa0cyODZBZWkrSDU3cHRKa3puWWlJaURKWE5GSjlyVnk4Z1V6aHNIRWczenB2T3QyK1B0WGJsNXZYTndETVFlY2ZVTFZuN1VxYXRaL2gyK3VJaUlneVhOSzAzaXNYY2lCTDlBNE9Hd2Z5U3QyeElkV1g5aG5YTlFETXhmYy90YjlUdTlWWHB6Mjg2VVJFUkpUNUVxLzZLYm1nQTFtaXIrZXdjU0J2MUYwYlVuMDViem9CNkM3bFdzZVVhMTEyMk91dHl6MHRFUkVSWmJqRXE5d2hGM1lnU3poc0hNZ1AzblFDTUI4Nlg0NmpYZXZpQ2ZmOEZYSXZTMFJFUkJrdmJXeGFwanhMeVFVZXlKSjRMNGVOQTFuSG0wNEE1b055SzFIaVZ2OUZiNm04Vk81amlZaUlLQ2VwUnUwbHFzRTMzU0hEdG5EWU9KQmx2T2tFWUQ3b1J2WGh4SzErNE5ERjV6OWI3bCtKaUlnb1oyblh1a0F1OWtDV2NOZzRrRTI4NlFSZ1BxaUd0Vjk3MVhla084OCtRKzViaVlpSUtLZnBadlYzNUtJUFpBbUhqUVBaTXZudGRienBCS0NMSmorRjM3Q3VUenpySjlQTlBVdmxmcFdJaUloeVh1SlpINU1iQUNCTE9Hd2N5QURmbWJ3VzlhVzg2UVNnZTdSbjZjU3ovbnZDdFZiTFBTb1JFUkVWcU1TemRzcU5BSkFsSERZT0xDTGZUdFZ0NjFPOWZibHhiUUxBYkdtMzhxMkpwdlVYVWFQMmZMazNKU0lpb2dLbUc1WHZ5ZzBCa0JrY05nNHNqcGFkcWx2V3BjbTJYdk82QklCWlVLN1YxcDUxOTRSci9VcDd4N21ueXowcEVSRVJGYlRPdnpZcHp6b21Od2RBVm5EWU9MREF4dXFwdXJGLzhvMWZlVDBDd0d4MC9yUk9lOVhQeGE2MVFlNUZpWWlJcUFTcGtlcEd1VUVBc29URHhvRUZzcmMrZWIwbG96WGpPZ1NBMmFsOFRiblcrOFBQTDMrZTNJTVNFUkZSaVpwd3JWODNOd3BBZG5EWU9ERFA3dG1ZNm10V3BVblR2UDRBWUthVVp4MU4zT29WaWRmNzAybGoweks1OXlRaUlxSVNwcjNxUDhoTkE1QWxIRFlPekE5MTEwQ3FyMWhwWEhNQU1DdHU1VnU2WWYydDl2ck9rZnROSWlJaUtubXFVYm5jMkR3QVdjRmg0MEIzZGI2NTd0WjFxYjYwejd6ZUFHQ0d2dmNwSit2cXBGbDdnOStvblNiM21VUkVSRVNUSlo3MURibVJBTEtDdzhhQkx2bkJJZUpiT1VRY1FGZDhZNkpaL1NzOWN2N0w1TjZTaUlpSTZBbWxXMVkrblcrNlE1WngyRGd3UjdzSFUzM3Q2alJwY29nNGdMbFJEU3VaYUZoZTRscXY0U3duSWlJaW1uWlJzN3BHYml5QUxGRzNjZGc0TUdPK2s2bzdOcVQ2aWhYR05RVUFNNlc5eXU3RXRkNlRiai8vMlhJdlNVUkVSSFRTSnByVk44a05CcEFsSERZT3pNQ1luYXFiMXFiSnR1WEd0UVFBTTZHOXlrTzZhWDE0d2oxL2hkdy9FaEVSRWMyb0NjLzZTN25aQURLRHc4YUI2ZG05OFh0L1dqZktuOVlCbUQzbFZVTHRWVCtuUjJvWDhXZDFSRVJFMUxVbTNLb3JOeDVBVm5EWU9IQUNuVyt0dTMzOTVIVWlyeDBBbUM3bFZTWTYzM3c4MGF6OWN2dXFGVStXZTBVaUlpS2lPYWNhbGZ2a0pnVElDZzRiQjZhd1p6QlZPOWRNZmpKUVhqTUFNQjNLczQ0bW5yWHpzRmQ3QitjNEVSRVIwYnoyNENmNnoxUmV0YlA1TURZbFFCWncyRGp3ZlQ4NFFQektsY1oxQWdEVDBYbkRTVGNxTjJxditxNTJzL3BqY2w5SVJFUkVOQzhsbzcyV2NxMjIzSndBV2NGaDR5aTl2ZlZVM2RDZkp0djRsQk9BbVZPTnlwSEVxMXpMRzA1RVJFUzBhQ1dlOWJOeWt3SmtCb2VObzZ3Nm4zTHFuT1YwQlo5eUFqQnpxbEdKbFZ2ZHBodTF0eDRhT2ZjNWN2OUhSRVJFdEtBbFh1MVA1WVlGeUFvT0cwZnA3QjZjUE9lTXM1d0F6Rnpsb2NTcmZpb1p0VjdIb2VGRVJFU1VxUkszOGovbTVnWElCZzRiUnltMDdGVGR1bzV2ckFNd0k4cTFqdWxHOVM3dFdoODgzT3hkbDI3dVdTcjNlVVJFUkVTWlNIdVZQWEl6QTJRRmg0MmpzRHAvVm5mblFLcXZYcFVtelpyeDJnZUFxVTErdXVtekU0M2FMNGZORmMrVit6b2lJaUtpekpWK292OVUxYkFTYzJNRFpBT0hqYU53ZGcrbWFtZC9tbXpseitvQW5KeHlyWU5xeExvMGNhdS9QekZTNlpON09TSWlJcUxNcHkvcGZibHF6UDZiN25TaitsM2RxQ3k0cEZGOU9IR3QreGVEOHF4OW5VK0xMYmhHOWE3RXMzWXVoczZtVnpjcVd4YWEydHE3SXh5ejI4Yk5PNUJIdnZOSXRLZitVYjF0K1lXSFI2dkRVdUphcittYzAzSWlFMjV0MDRSYi9iVVQ2Und1SERlcXYzY3lpVnY5UU9KVk41K0lkaXQvcDEzcm4wNGtjYTEvUzF6cjB5ZWlYZXN6OHZxZVN1eFdyNVB6UjlKZTlVNWpQZ3JLcXdSeWRodTh5dGZrMmpJVjVWbkg1Tm9IekNmdFZyNHorV2FUVi92RDJMVTJwRHVIVDVIN055SWlJaUlpSWlJcVVlbjIvak8vdTJYbDAwK2s4K2RSK3BMS1MwL0k2enNuYXRSV25ZenlyQ0h0Vm43OFJEcHZac2FlOWJNbk1qRmEyNlFibGJlY3lFUXplMjltSnQ3MDNzeE1wdkZtWnVKVjdwQnZYazdCTjk2OEZMUmJlVUMrY1RrVitROStuZiszY3F2amlWZjlMKzFWM3pIaFdyMXAyck5FdnNhSWlJaUsyUDhIaGcvN2dJS0I0UVlBQUFBQVNVVk9SSzVDWUlJPSIgcHJlc2VydmVBc3BlY3RSYXRpbz0ibm9uZSIgaWQ9ImltZzEiPjwvaW1hZ2U+CiAgICA8Y2xpcFBhdGggaWQ9ImNsaXAyIj4KICAgICAgPHBhdGggZD0iTTAuMTA3NzE3IDAgNjg1ODk1NiAwIDY4NTg5NTYgNjg1ODk1NiAwIDY4NTg5NTZaIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGNsaXAtcnVsZT0iZXZlbm9kZCI+PC9wYXRoPgogICAgPC9jbGlwUGF0aD4KICA8L2RlZnM+CiAgPGcgY2xpcC1wYXRoPSJ1cmwoI2NsaXAwKSIgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoLTI4MCAwKSI+CiAgICA8ZyB0cmFuc2Zvcm09Im1hdHJpeCgwLjAwMDEwNDk3MiAwIDAgMC4wMDAxMDQ5NzIgMjgwIDApIj4KICAgICAgPGcgY2xpcC1wYXRoPSJ1cmwoI2NsaXAyKSI+CiAgICAgICAgPHVzZSB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiB4bGluazpocmVmPSIjaW1nMSIgdHJhbnNmb3JtPSJtYXRyaXgoNTc5Ny45MyAwIDAgNTc5Ny45MyAwLjEwNzcxNyAwKSI+PC91c2U+CiAgICAgIDwvZz4KICAgIDwvZz4KICA8L2c+Cjwvc3ZnPgo=',
							filename: 'logo.svg',
							type: 'image/svg+xml',
							disposition: 'inline',
							contentId: 'logo'
						}]
					});
					return buildResponse('Email sent successfully.', 200, normalHeader);
				}
				catch (error) {
					const code =
						error instanceof Error && "code" in error ? error.code : undefined;
					const message = error instanceof Error ? error.message : String(error);
					log('error', url.pathname, request, `Email sending failed with code ${code}.`, message);
					return buildResponse('There was an unexpected error.', 500, normalHeader);
				}
			}

			else return buildResponse('Not Found', 404, normalHeader);
		}
		catch (error) {
			log('error', url.pathname, request, 'Unexpected error thrown, uncaught by all functions.', error)
			return buildResponse('There was an unexpected error.', 500, normalHeader);
		}
	},

	async scheduled(event, env, ctx) {
		const now = new Date().toISOString();

		try {
			const query = env.blitz.prepare('DELETE FROM sessiontokens WHERE expiration_date < ?').bind(now);
			await query.run();
			console.log('Performed automatic session token cleanup.');
		}
		catch (error) {
			const errorStack = error instanceof Error
				? {
					name: error.name,
					message: error.message,
					stack: error.stack
				}
				: error;

			console.error({
				timestamp: new Date().toISOString(),
				message: 'Automatic session token cleanup failed.',
				errorStack: errorStack
			});
		}
	}
}