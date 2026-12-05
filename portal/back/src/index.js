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
						symbolsAllowed: false
					}
				}, {
					name: 'lastName',
					input: lastName,
					requirements: {
						dataType: 'string',
						minLength: 3,
						maxLength: 40,
						symbolsAllowed: false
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
						maxLength: 1000,
						symbolsAllowed: false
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
						html: `<!DOCTYPE html><html><body><div id="header"><img src="https://teamblitz.uk/imgs/blitzLogo_TransparentSquare.svg"></div><div id="title"><h1>There's been a new message from the website</h1></div><div id="main"><div id="main-content"><p>Hello all, someone has sent a message on the site.</p><p><span class="bold">Name:</span> ${firstName[0].toUpperCase() + firstName.slice(1).toLowerCase()} ${lastName[0].toUpperCase() + lastName.slice(1).toLowerCase()}</p><p><span class="bold">Email address:</span> ${email.toLowerCase()}</p><p><span class="bold">Company:</span> ${formattedCompany}</p><p><span class="bold">Message:</span></p><p class="italics">${message}</p></div><div id="signoff"><p>Follow up their message by sending an email to ${email.toLowerCase()}.</p><p><span class="bold">Remember to attach the sponsorship prospectus with your email.</span></p></div></div><div id="footer"><p>This is an automated email.</p><p>Replies to this email are not monitored.</p><br><p>Follow us on Instagram <a href="https://www.instagram.com/teamblitz.uk/">@teamblitz.uk</a></p><p>Visit our website <a href="https://teamblitz.uk">teamblitz.uk</a></p></div><div id="end"><img src="https://teamblitz.uk/imgs/blitzLogo_TransparentSquare.svg"></div></body><style>* {margin: 0;padding: 0;border: 0;font-family: 'Dubai', -apple-system, 'Segoe UI', sans-serif;}html {font-size: 1vw;}#main, #header, #title, #footer, #end {text-align: center;width: 33%;margin: auto;padding: 1em 3em;}#title, #footer {background-color: #f5d53d;}#header, #end {background-color: #1f2121;}#main {text-align: left;display: flex;flex-direction: column;gap: 1em;}#header img, #end img {width: 15%;}span.bold {font-weight: 600;}h1 {font-size: 1.7em;}p {font-size: 1em;}p.italics {font-style: italic;}</style></html>`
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