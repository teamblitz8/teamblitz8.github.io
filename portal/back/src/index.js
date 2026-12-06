const normalHeader = 'application/json; charset=UTF-8';
const { convertBufferToString, hash, compare, addNewSessionToken, checkIfActive, authenticate, checkUsername, banIP, checkIPBanned, updateLastLogin, handleIPBan, validateInputs, parseRequestJSON, checkRequest, log, buildResponse, checkSessionToken, parseCookies, checkSession, fetchUserDataFromUserID, fetchUserDataFromUsername, fetchFromR2, pullCarMetaDataWithIterationNumber, pullCarMetaDataWithCarID, identifyMaxIteration, uploadCarMetadata, pullCarFile, parseRequestBlob, uploadCarFile, deleteSessionTokenFromSessionToken, deleteSessionTokenFromTokenID, deleteAllSessionTokens, updatePassword, checkFileMagicBytes, fetchAllCars, fetchCurrentSessions, fetchAllUsers, editCarMetadata, deleteCar, checkPerms, pullWheelMetaDataWithIterationNumber, uploadWheelMetadata, pullWheelMetaDataWithWheelID, editWheelMetadata, processResponse, pullWheelFile, uploadWheelFile, fetchAllWheels, deleteWheel, cleanHTML, updateLastAccessed } = require('./helpers.js');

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
						minLength: 10,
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
				else if (!parsedResponse.tokenProperties.valid) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 400, normalHeader);
				}
				else if (parsedResponse.riskAnalysis.score < 0.7) {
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

				const lastAccessedUpdate = await updateLastAccessed(request, url.pathname, env, tokenid);
				if (!lastAccessedUpdate.success) return lastAccessedUpdate.response;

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
					if (data.dragCoefficient === 0) return buildResponse('There was an unexpected error.', 400, normalHeader);

					if (data.addDetails === '') data.addDetails = null;
					let derivedCarID = null;
					let derivedCarIteration = 0;
					if (data.derivedCar !== 0) {
						const derivedCar = await pullCarMetaDataWithIterationNumber(data.derivedCar, env, url.pathname, request, false);
						if (!derivedCar.success) return derivedCar.response;
						else {
							derivedCarID = derivedCar.data.carid;
							derivedCarIteration = derivedCar.data.iteration;
						}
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
						else if (!parsedResponse.tokenProperties.valid) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 400, normalHeader);
						}
						else if (parsedResponse.riskAnalysis.score < 0.7) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 401, normalHeader);
						}
						const carid = crypto.randomUUID();
						const carArray = [userid, scrutineer.response.userid, carid, derivedCarID, data.carName, maxIteration.response + 1, data.dateCreated.toISOString(), data.frontalArea, data.dragCoefficient, 0.5 * 1.196 * 225 * data.dragCoefficient * data.frontalArea / 1000000, data.changelog, data.addDetails, data.legal];
						const finalUpload = await uploadCarMetadata(request, url.pathname, env, carArray);
						return finalUpload.response;
					}
					else if (type === 'edit') {
						const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
							body: JSON.stringify({
								event: {
									token: data.captcha,
									expectedAction: 'EDIT-CAR',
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
						else if (!parsedResponse.tokenProperties.valid) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 400, normalHeader);
						}
						else if (parsedResponse.riskAnalysis.score < 0.7) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 401, normalHeader);
						}
						if (derivedCarID === carid) return buildResponse('There was an unexpected error.', 400, normalHeader);
						const carDetails = await pullCarMetaDataWithCarID(carid, env, url.pathname, request, false);
						if (!carDetails.success) return carDetails.response;
						
						if (carDetails.data.creatorid !== userid) return buildResponse('There was an unexpected error.', 403, normalHeader);
						if (derivedCarIteration >= carDetails.data.iteration) return buildResponse('There was an unexpected error.', 400, normalHeader);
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
					const requestCheck = await checkRequest(url.pathname, request, ['POST'], ['image/png']);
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
					if (data['factor_of_safety'] === 0) return buildResponse('There was an unexpected error.', 400, normalHeader);
					if (data['additional_notes'] === '') data['additional_notes'] = null;

					if (type === 'new') {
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
						else if (!parsedResponse.tokenProperties.valid) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 400, normalHeader);
						}
						else if (parsedResponse.riskAnalysis.score < 0.7) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 401, normalHeader);
						}
						const wheelid = crypto.randomUUID();
						const wheelArray = [wheelid, data['wheel_name'], userid, data['factor_of_safety'], data['moment_of_inertia'], maxIteration.response + 1, data.features, data['additional_notes'], data['date_created']];
						const finalUpload = await uploadWheelMetadata(request, url.pathname, env, wheelArray);
						return finalUpload.response;
					}
					else if (type === 'edit') {
						const response = await fetch(`https://recaptchaenterprise.googleapis.com/v1/projects/vocal-park-302011/assessments?key=${env.captcha}`, {
							body: JSON.stringify({
								event: {
									token: data.captcha,
									expectedAction: 'EDIT-WHEEL',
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
						else if (!parsedResponse.tokenProperties.valid) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 400, normalHeader);
						}
						else if (parsedResponse.riskAnalysis.score < 0.7) {
							log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
							return buildResponse('CAPTCHA failed.', 401, normalHeader);
						}
						const wheelDetails = await pullWheelMetaDataWithWheelID(wheelid, env, url.pathname, request, false);
						if (!wheelDetails.success) return wheelDetails.response;
						
						if (wheelDetails.data.creatorid !== userid) return buildResponse('There was an unexpected error.', 403, normalHeader);
						const wheelArray = [wheelDetails.data.wheelid, data['wheel_name'], userid, data['factor_of_safety'], data['moment_of_inertia'], wheelDetails.data.iteration, data.features, data['additional_notes'], data['date_created']];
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

					const parseRequest = await parseRequestBlob(url.pathname, request, 100000000);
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
						minLength: 10,
						maxLength: 128
					}
				}, {
					name: 'newPassword',
					input: newPassword,
					requirements: {
						dataType: 'string',
						minLength: 10,
						maxLength: 128
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;

				if (newPassword.toLowerCase() === newPassword || newPassword.toUpperCase() === newPassword || !/\d/.test(newPassword) || !/^[a-zA-Z0-9!@#$%^&*)(+=._-]+$/g.test(newPassword) || newPassword.toLowerCase().includes('password') || newPassword.toLowerCase().includes('abc') || newPassword.toLowerCase().includes('qwerty') || newPassword.toLowerCase().includes('admin') || newPassword.toLowerCase().includes('welcome') || newPassword.toLowerCase().includes('letmein') || newPassword.toLowerCase().includes('blitz') || newPassword.toLowerCase().includes('login') || newPassword.toLowerCase().includes('test')) return buildResponse('There was an unexpected error.', 400, normalHeader);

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
				else if (!parsedResponse.tokenProperties.valid) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 400, normalHeader);
				}
				else if (parsedResponse.riskAnalysis.score < 0.7) {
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
						minLength: 10,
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
							expectedAction: 'DELETE-DESIGN',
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
				else if (!parsedResponse.tokenProperties.valid) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 400, normalHeader);
				}
				else if (parsedResponse.riskAnalysis.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				const passwordCorrect = await authenticate(enteredUsername, enteredPassword, env, url.pathname, request);
				if (passwordCorrect.allow) {
					const carDetails = await pullCarMetaDataWithCarID(carid, env, url.pathname, request, false);
					if (!carDetails.success) return carDetails.response;
					
					if (carDetails.data.creatorid !== sessionCheck.userid) return buildResponse('There was an unexpected error.', 401, normalHeader);
					const deletion = await deleteCar(carid, sessionCheck.userid, request, url.pathname, env);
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
						minLength: 10,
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
							expectedAction: 'DELETE-DESIGN',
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
				else if (!parsedResponse.tokenProperties.valid) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 400, normalHeader);
				}
				else if (parsedResponse.riskAnalysis.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				const passwordCorrect = await authenticate(enteredUsername, enteredPassword, env, url.pathname, request);
				if (passwordCorrect.allow) {
					const wheelDetails = await pullWheelMetaDataWithWheelID(wheelid, env, url.pathname, request, false);
					if (!wheelDetails.success) return wheelDetails.response;
					
					if (wheelDetails.data.creatorid !== sessionCheck.userid) return buildResponse('There was an unexpected error.', 401, normalHeader);
					const deletion = await deleteWheel(wheelid, sessionCheck.userid, request, url.pathname, env);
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

					const deletion = await deleteSessionTokenFromTokenID(tokenID, env, url.pathname, request, sessionCheck.userid);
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
					}
				}];

				const inputCheck = await validateInputs(url.pathname, request, inputs, env, true);
				if (!inputCheck.success) return inputCheck.response;
				if (email.length > 254 || email.length < 3 || !email.includes('@') || !email.includes('.') || email.split('@')[0].length > 64 || !email.split('@')[1].includes('.') || (email.split('@')[1].split('.').length - 1) > 2) return buildResponse('There was an unexpected error.', 400, normalHeader);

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
				else if (!parsedResponse.tokenProperties.valid) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 400, normalHeader);
				}
				else if (parsedResponse.riskAnalysis.score < 0.7) {
					log('warn', url.pathname, request, JSON.stringify(parsedResponse, null, 2));
					return buildResponse('CAPTCHA failed.', 401, normalHeader);
				}

				let formattedCompany = '';
				for (let i of company.trim().split(' ')) {
					if (i.trim().length === 0) continue;
					formattedCompany += `${i.trim()[0].toUpperCase()}${i.trim().slice(1).toLowerCase()} `;
				}
				formattedCompany = await cleanHTML(formattedCompany.trim());

				const base64 = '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'
				const logoBytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));

				try {
					const formattedFirstName = await cleanHTML(firstName[0].toUpperCase() + firstName.slice(1).toLowerCase());
					const formattedLastName = await cleanHTML(lastName[0].toUpperCase() + lastName.slice(1).toLowerCase());
					const formattedEmail = await cleanHTML(email.toLowerCase());
					const formattedMessage = await cleanHTML(message);
					await env.blitzemail.send({
						to: 'business@teamblitz.uk',
						from: 'noreply@teamblitz.uk',
						subject: `New message from ${formattedFirstName} ${formattedLastName} at ${formattedCompany}, sent from teamblitz.uk`,
						html: `<!DOCTYPE html><html><body><div id="header"><img src="cid:logo"></div><div id="title"><h1>There's been a new message from the website</h1></div><div id="main"><div id="main-content"><p>Hello all, someone has sent a message on the site.</p><p><span class="bold">Name:</span> ${formattedFirstName} ${formattedLastName}</p><p><span class="bold">Email address:</span> ${formattedEmail}</p><p><span class="bold">Company:</span> ${formattedCompany}</p><p><span class="bold">Message:</span></p><p class="italics">${formattedMessage}</p></div><div id="signoff"><p>Follow up their message by sending an email to ${formattedEmail}.</p><p><span class="bold">Remember to attach the sponsorship prospectus with your email.</span></p></div></div><div id="footer"><p>This is an automated email.</p><p>Replies to this email are not monitored.</p><br><p>Follow us on Instagram <a href="https://www.instagram.com/teamblitz.uk/">@teamblitz.uk</a></p><p>Visit our website <a href="https://teamblitz.uk">teamblitz.uk</a></p></div><div id="end"><img src="cid:logo"></div></body><style>* {margin: 0;padding: 0;border: 0;font-family: 'Dubai', -apple-system, 'Segoe UI', sans-serif;}html {font-size: 1vw;}#main, #header, #title, #footer, #end {text-align: center;width: 33%;margin: auto;padding: 1em 3em;}#title, #footer {background-color: #f5d53d;}#header, #end {background-color: #1f2121;}#main {text-align: left;display: flex;flex-direction: column;gap: 1em;}#header img, #end img {width: 15%;}span.bold {font-weight: 600;}h1 {font-size: 1.7em;}p {font-size: 1em;}p.italics {font-style: italic;}#signoff {margin-top: 1em;}@media screen and (max-width: 1000px) {#main, #header, #title, #footer, #end {width: calc(100% - 6em);padding: 3em;}h1 {font-size: 4.5em;}p {font-size: 3em;}}</style></html>`,
						text: `There's been a new message from the website.\nName: ${formattedFirstName} ${formattedLastName}\nEmail address: ${formattedEmail}\nCompany: ${formattedCompany}\nMessage: ${formattedMessage}\n\nFollow up their message by sending an email to ${formattedEmail}.\nRemember to attach the sponsorship prospectus with your email.\nThis is an automated email.\nReplies to this email are not monitored.\nFollow us on Instagram @teamblitz.uk\nVisit our website teamblitz.uk`,
						attachments: [{
							type: 'image/png',
							disposition: 'inline',
							contentId: 'logo',
							filename: 'logo.png',
							content: logoBytes.buffer
						}],
						replyTo: email.toLowerCase(),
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