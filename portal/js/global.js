/* global DOMPurify */
window.waitFor = (varName) => new Promise((resolve) => {
    const check = () => (window[varName] !== undefined ? resolve(window[varName]) : setTimeout(check, 50));
    check();
});

window.hidePopup = () => {
    document.querySelector('.popup-shroud').style.display = 'none';
    document.querySelectorAll('.popup').forEach(a => a.style.display = 'none');
};

window.fetchProfile = async (username) => {
    const endpoint = new URL('https://back.teamblitz.workers.dev/api/profile');
    endpoint.search = new URLSearchParams({ username: username }).toString();

    try {
        const response = await fetch(endpoint, {
            method: 'GET',
            credentials: 'include'
        });

        if (response.ok) return await window.parseBlob(response);
        else await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401);
    }
    catch (error) {
        console.error(error);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.fetchSelects = async () => {
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/all-cars', {
            method: 'GET',
            credentials: 'include'
        });

        if (response.ok) {
            const data = await window.parseJSON(response, ['message', 'cars']);
            const select = document.querySelector('#derived-car') || document.querySelector('#derivedCar');
            for (let i of data.cars) {
                const newOption = document.createElement('option');
                newOption.innerText = i.format;
                newOption.value = i.format.split('#')[1].split(')')[0];
                newOption.classList.add(`an${i.iteration}`);

                if (i === data.cars.at(-1)) newOption.innerText = `Latest iteration: ${i.format.split('(')[0].trim()}`;

                select.appendChild(newOption);
            }
        }
        else await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
    }
    catch (error) {
        console.error(error);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.wait = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));

window.bytesToNormal = (number) => {
    if (number < 1000) return `${number} bytes`;
    else if (number < 1000000) return `${number / 1000} KB`;
    else if (number < 1000000000) return `${number / 1000000} MB`;
    else if (number < 1000000000000) return `${number / 1000000000} GB`;
    else if (number < 1000000000000000) return `${number / 1000000000000} TB`;
    else if (number < 1000000000000000000) return `${number / 1000000000000000} PB`;
};

window.waitForUsername = async () => {
    const menu = document.querySelector('#profile-menu');
    const profile = document.querySelector('#profile');
    const username = document.querySelector('#profile p');
    const nav = document.querySelector('#nav');

    if (username.textContent === '') window.wait(100);

    nav.style.display = 'flex';

    if (window.innerWidth < 1000) {
        menu.style.width = `calc(${profile.offsetWidth}px)`;
        menu.style.transform = `translateY(${profile.offsetTop + (profile.offsetHeight / 2)}px)`;
    }
    else menu.style.width = `calc(${profile.offsetWidth}px + 3em)`;
};

window.calcDrag = (cd, fa) => {
    return 0.5 * 1.196 * 225 * Number(fa) * Number(cd) / 1000000;
};

window.showPassword = (field) => {
    const element = document.getElementById(field);
    const div = element.parentNode;
    const i = div.querySelector('i');
    
    if (element.type === 'password') {
        element.type = 'text';
        i.className = 'fa-solid fa-eye-slash';
    }
    else if (element.type === 'text') {
        element.type = 'password';
        i.className = 'fa-solid fa-eye';
    }
};

window.logout = async () => {
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/logout', {
            method: 'POST',
            credentials: 'include'
        });

        if (response.ok) window.location.replace('https://teamblitz.pages.dev');
        else await window.showError(undefined, response, false, undefined, undefined, false, '#main-error');
    }
    catch (error) {
        console.error(error);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.unroll = () => {
    document.getElementById("nav").classList.toggle("opened");

    const button = document.querySelector('.fah');

    if (button.className === 'fa-solid fah fa-chevron-down') {
        button.className = 'fa-solid fah fa-chevron-up';
    }
    else {
        button.className = 'fa-solid fah fa-chevron-down';
    }
};

window.showError = async (error, response, redirect, url, statusCondition, success, errorElement) => {
    window.toggleLoading('', false);

    const err = errorElement
        ? [typeof errorElement === 'string' ? document.querySelector(errorElement) : errorElement].filter(Boolean)
        : document.querySelectorAll('.error');

    const hasResponse = response && typeof response.status === 'number';
    const fallbackMessage = 'There was an unexpected error.';
    let msg;

    if (hasResponse) {
        let responseMessage;
        let body = '';

        try {
            body = await response.clone().text();
        }
        catch (readError) {
            console.error('Failed to read the server error response:', readError);
        }

        if (body) {
            try {
                const data = JSON.parse(body);
                for (const key of ['message', 'error', 'detail']) {
                    if (typeof data?.[key] === 'string' && data[key].trim()) {
                        responseMessage = data[key].trim();
                        break;
                    }
                }
            }
            catch {
                const contentType = response.headers.get('Content-Type') || '';
                if (!contentType.toLowerCase().includes('text/html')) {
                    responseMessage = body.trim();
                }
            }
        }

        if (responseMessage) msg = responseMessage;
        if (!msg) msg = fallbackMessage;

        if (!success) {
            console.error('Request failed:', {
                status: response.status,
                statusText: response.statusText,
                message: responseMessage || fallbackMessage
            });
        }
    }
    else if (typeof error === 'string' && error.trim()) {
        msg = error.trim();
        if (!success) console.error('Frontend error:', error);
    }
    else {
        msg = fallbackMessage;
        if (!success) {
            if (error !== undefined && error !== false && error !== null) {
                console.error('Frontend error:', error);
            }
            else {
                console.error('Unexpected frontend error.');
            }
        }
    }

    for (const element of err) {
        element.innerText = msg;
        element.classList.remove('success');
        element.classList.add('visible');
        if (success) element.classList.add('success');
        element.style.removeProperty('display');
        element.setAttribute('role', success ? 'status' : 'alert');
        element.setAttribute('aria-live', 'polite');
    }

    if (redirect && hasResponse && response.status === statusCondition) {
        const redirectUrl = new URL(url);
        redirectUrl.search = new URLSearchParams({ redirect: 'true' });
        window.location.replace(redirectUrl);
    }

    return msg;
};

window.hideError = (errorElement) => {
    const err = errorElement
        ? [typeof errorElement === 'string' ? document.querySelector(errorElement) : errorElement].filter(Boolean)
        : document.querySelectorAll('.error');

    for (let i of err) {
        i.className = 'error';
        i.style.display = 'none';
        i.removeAttribute('role');
        i.removeAttribute('aria-live');
    }
};

window.sanitiseObject = (object) => {
    if (object === 'null') return null;
    if (object === 'undefined') return undefined;
    if (object === null) return null;
    if (object === undefined) return undefined;
    if (typeof object === 'boolean') {
        if (object) return true;
        else return false;
    }
    if (typeof object === 'string') return DOMPurify.sanitize(object);
    if (typeof object === 'number') return object;
    if (Array.isArray(object)) {
        const arr = [];
        for (let i of object) {
            arr.push(window.sanitiseObject(i));
        }
        return arr;
    }
    const cleanObject = {};

    for (let [key, value] of Object.entries(object)) {
        const newKey = window.sanitiseObject(key);
        const newValue = window.sanitiseObject(value);

        cleanObject[newKey] = newValue;
    }

    return cleanObject;
};

window.parseJSON = async (response, requiredFields) => {
    let text;
    let value;

    try {
        if (response.headers.get('Content-Type') === null) throw new Error();
        if (!response.headers.get('Content-Type').startsWith('application/json')) throw new Error();
        if (Number(response.headers.get('Content-Length')) > 25000000) throw new Error();
        text = await response.json();
        if (text === null) throw new Error();
        if (typeof text !== 'object') throw new Error();
        if (Array.isArray(text)) throw new Error();
        for (let i of requiredFields) if (!Object.hasOwn(text, i)) throw new Error();
        Object.keys(text).forEach(property => {
            if (!requiredFields.includes(property)) delete text[property];
            if (text[property] === null && property !== 'derived_carid' && property !== 'additional_notes') throw new Error();
            if (typeof text[property] === 'number') {
                if (text[property] > 1000000 || text[property] < 0) throw new Error();
            }
            else if (typeof text[property] === 'string') {
                if (text[property].length > 10000 || text[property].length === 0) throw new Error();
            }
            else if (Array.isArray(text[property])) {
                if (text[property].length > 100) throw new Error();
                else {
                    for (let i of text[property]) {
                        if (typeof i === 'number') {
                            if (i > 1000000) throw new Error();
                        }
                        else if (typeof i === 'string') {
                            if (i.length > 10000 || i.length === 0) throw new Error();
                        }
                        else if (Array.isArray(i)) throw new Error();
                    }
                }
            }
        });
        value = await window.sanitiseObject(text);
    }
    catch (error) {
        console.error('parseJSON failed:', error, {
            contentType: response.headers.get('Content-Type'),
            requiredFields,
            response
        });
        return false;
    };

    return value;
};

window.parseBlob = async (response) => {
    let blob;
    try {
        blob = await response.blob();
        return URL.createObjectURL(blob);
    }
    catch (error) {
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.getData = async (type, iterationNumber) => {
    if (type === 'fullworks') {
        try {
            const meta = await window.getData('text', iterationNumber);
            const model = await window.getData('f3d', iterationNumber);
            const preview = await window.getData('previews', iterationNumber);
            const iso = await window.getData('iso', iterationNumber);
            const planes = await window.getData('planes', iterationNumber);

            return { ...meta.data, model: model, preview: preview, iso: iso, planes: planes };
        }
        catch (error) {
            const msg = await window.showError(error, false, false, undefined, undefined, false, '#main-error');
            throw new Error(msg, { cause: error });
        }
    }
    else {
        const dashboardURL = new URL(`https://back.teamblitz.workers.dev/api/dashboard/${type}`);
        dashboardURL.search = new URLSearchParams({ iterationNumber: iterationNumber }).toString();

        const response = await fetch(dashboardURL, {
            method: 'GET',
            credentials: 'include'
        });

        if (!response.ok) {
            const msg = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
            throw new Error(msg);
        }
        else {
            let data;
            if (type === 'text') data = await window.parseJSON(response, ['creatorid', 'scrutineerid', 'carid', 'derived_carid', 'car_name', 'iteration', 'date_created', 'frontal_area', 'drag_coefficient', 'drag_force', 'changelog', 'additional_notes', 'creatorName', 'creatorUsername', 'scrutineerName', 'derivedCarName', 'derivedCarIteration', 'legal']);
            else if (['f3d', 'previews', 'iso', 'planes'].includes(type)) data = await window.parseBlob(response);

            if (!data) {
                const msg = await window.showError('There was an unexpected error.', false, false, undefined, undefined, false, '#main-error');
                throw new Error(msg);
            }
            else return { data: data, contentType: response.headers.get('Content-Type'), contentDisposition: response.headers.get('Content-Disposition') };
        }
    }
};

window.upload = async (type, data, filetype) => {
    let body;
    let contentHeader;

    if (type === 'fullworks') {
        try {
            await window.upload('text', data.metadata, 'null');
            await window.upload('f3d', data.carModel, filetype.carModel);
            await window.upload('iso', data.iso, 'png');
            await window.upload('planes', data.planes, 'png');
            await window.upload('previews', data.preview, filetype.preview);
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
    }
    else if (type === 'text') {
        body = JSON.stringify(data);
        contentHeader = 'application/json';
    }
    else if (type === 'f3d') {
        body = data;
        contentHeader = 'application/octet-stream';
    }
    else if (type === 'iso' || type === 'planes') {
        body = data;
        contentHeader = 'image/png';
    }
    else if (type === 'previews') {
        body = data;
        if (data.name.split('.').at(-1) === 'png') contentHeader = 'image/png';
        else if (data.name.split('.').at(-1) === 'glb') contentHeader = 'model/gltf-binary';
        else throw new Error('Incorrect preview file type; please upload a .glb or .png file.');
    }
    else throw new Error('Incorrect upload type.');

    if (['previews', 'iso', 'planes', 'f3d', 'text'].includes(type)) {
        try {
            const url = new URL(`https://back.teamblitz.workers.dev/api/dashboard/${type}`);
            url.search = new URLSearchParams({ carid: window.newCarID, fileType: filetype, type: 'new' });
            const response = await fetch(url, {
                method: 'POST',
                body: body,
                headers: {
                    'Content-Type': contentHeader
                },
                credentials: 'include'
            });

            if (response.ok) {
                const data = await window.parseJSON(response, ['carid']);
                window.newCarID = data.carid;
            }
            else {
                const err = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
                throw new Error(err);
            }
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
    }
};

window.processFullCar = async (iterationNumber) => {
    try {
        await window.toggleFullScreen();
        await window.toggleLoading('Fetching car..', true);
        const car = await window.getData('fullworks', iterationNumber);
        const devContainer = document.querySelector('#development-container');
        window.nextIteration = Number(car.iteration) - 1;

        let changelog = '';
        for (let i of car.changelog) {
            changelog += `<li>${i}</li>`;
        }

        let preview;
        if (car.preview.contentType === 'image/png') preview = `<img src="${car.preview.data}" class="model-viewer">`;
        else if (car.preview.contentType === 'model/gltf-binary') preview = `<model-viewer id="car-model" src="${car.preview.data}" class="model-viewer ii${car.iteration}" camera-controls></model-viewer>`;
        else preview = `<div class="error">There was an error loading the preview.</div>`;

        let derivation = '';
        if (car['derived_carid'] !== null) derivation = `<p>This design was derived from iteration #${car.derivedCarIteration}, ${car.derivedCarName}. Changes include:</p>`;

        let addNotes = '';
        if (car['additional_notes'] !== null) addNotes = `<div class="notes"><h3>Additional notes</h3><p>${car['additional_notes']}</p></div>`;

        const carModelType = car.model.contentDisposition?.split('=')[1];
        const creatorProfileURL = await window.fetchProfile(car.creatorUsername);
        let legality;

        if (car.legal === 1) legality = '<p class="legal">This car is fully legal.</p>';
        else if (car.legal === 0) legality = '<p class="illegal">This car is illegal.</p>';
        console.log(car.legal);

        devContainer.innerHTML += `<div class="car"><div class="details"><h3>${car['car_name']} - Car Iteration #${car.iteration}</h3><div class="creator"><img src="${creatorProfileURL}" class="portrait"><div class="person"><h3>${car.creatorName}</h3><p class="date"><i class="fa-solid fa-calendar"></i> Created ${new Date(car['date_created']).toDateString()}</p><p><i class="fa-solid fa-magnifying-glass"></i> Scrutineered by ${car.scrutineerName}</p></div></div><p>Frontal Area: ${car['frontal_area']}mm²</p><p>Drag Coefficient: ${car['drag_coefficient']}</p><p class="drag">Drag: ${car['drag_force']}N</p>${legality}<div class="buttons"><div class="download"><a href="${car.model.data}" download="${car['car_name']}.${carModelType}"><i class="fa-solid fa-file-arrow-down"></i>  Download .f3z/.f3d file</a></div><div class="button"><button onclick="unfurl(${car.iteration}, 'i')"><i class="fa-solid fa-caret-down"></i> See more details</button></div></div><div class="i${car.iteration} hiddenn more-details"><div class="iso-surfaces"><h3>Iso Surfaces</h3><img src="${car.iso.data}"></div><div class="planes"><h3>Planes</h3><img src="${car.planes.data}"></div><div class="changes"><h3>Changes</h3>${derivation}<ul>${changelog}</ul></div>${addNotes}</div></div><div class="image">${preview}</div>`;
        window.hideError('#main-error');

        document.querySelectorAll('.model-viewer').forEach(x => x.style.height = '100%');
        document.querySelectorAll('.model-viewer').forEach(x => x.style.height = `${document.querySelector('.model-viewer').offsetHeight}px`);
        if (window.innerWidth < 1000) document.querySelectorAll('.model-viewer').forEach(x => x.style.height = '50vh');

        const carButton = document.querySelector('#car-button');
        if (carButton) carButton.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i> Load more cars';
        await window.toggleLoading('', false);
        await window.toggleFullScreen();
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.loadMore = async (type) => {
    const button = document.querySelector('#loadMore');

    if (type === 'cars') {
        button.querySelector('#car-button').innerHTML = 'Fetching car..';
        await window.processFullCar(window.nextIteration || 0);
    }
    else if (type === 'wheels') {
        button.querySelector('#wheel-button').innerHTML = 'Fetching wheel..';
        await window.processFullWheel(window.nextWheelIteration || 0);
    }

    if (window.nextIteration === 0) button.querySelector('#car-button').style.display = 'none';
    else button.querySelector('#car-button').style.display = 'flex';

    if (window.nextWheelIteration === 0) button.querySelector('#wheel-button').style.display = 'none';
    else button.querySelector('#wheel-button').style.display = 'flex';
};

window.toggleFullScreen = () => {
    const err = document.querySelector('#error-box');
    err.classList.toggle('full-screen');
};

window.toggleLoading = (text, on) => {
    const err = document.querySelector('#error-box');
    if (on) err.innerHTML = `<div class="loading"></div><div id="main-error" class="error success">${text}</div>`;
    else err.innerHTML = `<div id="main-error" class="error">${text}</div>`;
};

window.getWheelData = async (type, iterationNumber) => {
    if (type === 'fullworks') {
        try {
            const meta = await window.getWheelData('metadata', iterationNumber);
            const fea = await window.getWheelData('fea', iterationNumber);
            const preview = await window.getWheelData('previews', iterationNumber);
            const model = await window.getWheelData('f3d', iterationNumber);

            return { ...meta.data, fea: fea, preview: preview, model: model };
        }
        catch (error) {
            const msg = await window.showError(error, false, false, undefined, undefined, false, '#main-error');
            throw new Error(msg, { cause: error });
        }
    }
    else {
        const dashboardURL = new URL(`https://back.teamblitz.workers.dev/api/dashboard/wheels/${type}`);
        dashboardURL.search = new URLSearchParams({ iterationNumber: iterationNumber }).toString();

        const response = await fetch(dashboardURL, {
            method: 'GET',
            credentials: 'include'
        });

        if (!response.ok) {
            const msg = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
            throw new Error(msg);
        }
        else {
            let data;
            if (type === 'metadata') data = await window.parseJSON(response, ['wheel_name', 'creatorid', 'factor_of_safety', 'moment_of_inertia', 'features', 'additional_notes', 'creatorName', 'creatorUsername', 'iteration', 'date_created']);
            else if (['fea', 'previews', 'f3d'].includes(type)) data = await window.parseBlob(response);

            if (!data) {
                const msg = await window.showError('There was an unexpected error.', false, false, undefined, undefined, false, '#main-error');
                throw new Error(msg);
            }
            else return { data: data, contentType: response.headers.get('Content-Type'), contentDisposition: response.headers.get('Content-Disposition') };
        }
    }
};

window.processFullWheel = async (iterationNumber) => {
    try {
        await window.toggleFullScreen();
        await window.toggleLoading('Fetching wheel..', true);
        const wheel = await window.getWheelData('fullworks', iterationNumber);
        const devContainer = document.querySelector('#development-container');
        window.nextWheelIteration = Number(wheel.iteration) - 1;

        let changelog = '';
        for (let i of wheel.features) {
            changelog += `<li>${i}</li>`;
        }

        let preview;
        if (wheel.preview.contentType === 'image/png') preview = `<img src="${wheel.preview.data}" class="model-viewer">`;
        else if (wheel.preview.contentType === 'model/gltf-binary') preview = `<model-viewer id="wheel-model" src="${wheel.preview.data}" class="model-viewer ii${wheel.iteration}" camera-controls></model-viewer>`;
        else preview = `<div class="error">There was an error loading the preview.</div>`;

        const carModelType = wheel.model.contentDisposition?.split('=')[1];

        let addNotes = '';
        if (wheel['additional_notes'] !== null) addNotes = `<div class="notes"><h3>Additional notes</h3><p>${wheel['additional_notes']}</p></div>`;

        const creatorProfileURL = await window.fetchProfile(wheel.creatorUsername);

        devContainer.innerHTML += `<div class="car"><div class="details"><h3>${wheel['wheel_name']} - Wheel Iteration #${wheel.iteration}</h3><div class="creator"><img src="${creatorProfileURL}" class="portrait"><div class="person"><h3>${wheel.creatorName}</h3><p class="date"><i class="fa-solid fa-calendar"></i> Created ${new Date(wheel['date_created']).toDateString()}</p></div></div><p>Moment of Inertia: ${wheel['moment_of_inertia']}</p><p>Factor of safety: ${wheel['factor_of_safety']}</p><div class="buttons"><div class="download"><a href="${wheel.model.data}" download="${wheel['wheel_name']}.${carModelType}"><i class="fa-solid fa-file-arrow-down"></i>  Download .f3z/.f3d file</a></div><div class="button"><button onclick="unfurl(${wheel.iteration}, 'w')"><i class="fa-solid fa-caret-down"></i> See more details</button></div></div><div class="w${wheel.iteration} hiddenn more-details"><div class="fea"><h3>FEA</h3><img src="${wheel.fea.data}"></div><div class="features"><h3>Key Features</h3><ul>${changelog}</ul></div>${addNotes}</div></div><div class="image">${preview}</div>`;
        window.hideError('#main-error');
        const wheelButton = document.querySelector('#wheel-button');
        if (wheelButton) wheelButton.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i> Load more wheels';
        await window.toggleLoading('', false);
        await window.toggleFullScreen();
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
};

window.uploadWheel = async (type, data, filetype) => {
    let body;
    let contentHeader;

    if (type === 'fullworks') {
        try {
            await window.uploadWheel('metadata', data.metadata, 'null');
            await window.uploadWheel('f3d', data.model, filetype.model);
            await window.uploadWheel('fea', data.fea, 'png');
            await window.uploadWheel('previews', data.preview, filetype.preview);
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
    }
    else if (type === 'metadata') {
        body = JSON.stringify(data);
        contentHeader = 'application/json';
    }
    else if (type === 'f3d') {
        body = data;
        contentHeader = 'application/octet-stream';
    }
    else if (type === 'fea') {
        body = data;
        contentHeader = 'image/png';
    }
    else if (type === 'previews') {
        body = data;
        if (data.name.split('.').at(-1) === 'png') contentHeader = 'image/png';
        else if (data.name.split('.').at(-1) === 'glb') contentHeader = 'model/gltf-binary';
        else throw new Error('Incorrect preview file type; please upload a .glb or .png file.');
    }
    else throw new Error('Incorrect upload type.');

    if (['previews', 'fea', 'f3d', 'metadata'].includes(type)) {
        try {
            const url = new URL(`https://back.teamblitz.workers.dev/api/dashboard/wheels/${type}`);
            url.search = new URLSearchParams({ wheelid: window.newWheelID, fileType: filetype, type: 'new' });
            const response = await fetch(url, {
                method: 'POST',
                body: body,
                headers: {
                    'Content-Type': contentHeader
                },
                credentials: 'include'
            });

            if (response.ok) {
                const data = await window.parseJSON(response, ['wheelid']);
                window.newWheelID = data.wheelid;
            }
            else {
                const err = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
                throw new Error(err);
            }
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
    }
};

document.addEventListener('DOMContentLoaded', async () => {
    let theme = localStorage.getItem('theme');
    if (!theme) {
        theme = 'dark';
        localStorage.setItem('theme', 'dark');
    }
    document.querySelector('head').innerHTML += `<link rel="stylesheet" href="./css/${theme}-mode.css?v=0" id="themesheet">`;
    document.querySelector('body').classList.add(theme);
    if (window.location.href.startsWith('https://teamblitz.pages.dev/portal/login') || window.location.href.startsWith('http://127.0.0.1:3000/portal/login')) return;
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/account', {
            method: 'GET',
            credentials: 'include'
        });

        let data;

        if (response.ok) {
            data = await window.parseJSON(response, ['username', 'name', 'tokenid']);
            if (!data) return await window.showError('There was an unexpected error.', response, false, undefined, undefined, false, '#main-error');

            window.username = await data.username;
            window.name = await data.name;
            window.tokenid = await data.tokenid;

            const profileURL = await window.fetchProfile(window.username);
            document.querySelector('#profile p').innerText = await window.username;
            document.querySelector('#profile img').src = await profileURL;
            await window.waitForUsername();
        }
        else {
            await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
            if (!window.location.href.startsWith('https://teamblitz.pages.dev/portal/account')) {
                const url = new URL('https://teamblitz.pages.dev/portal/account');
                url.search = new URLSearchParams({ redirect: true });
                await window.showError(undefined, response, true, url, 403, false, '#main-error');
            }
        }
    }
    catch (error) {
        console.error(error);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
});