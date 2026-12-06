/* global grecaptcha */

window.switchActive = (newButton, parentDOM) => {
    const bg = parentDOM.querySelector('.active-indicator');
    bg.style.width = `${newButton.offsetWidth}px`;
    bg.style.height = `${newButton.offsetHeight}px`;
    bg.style.transform = `translate(${newButton.offsetLeft}px, ${newButton.offsetTop}px)`;
};

const editForm = document.querySelector('#edit');
const wheelEditForm = document.querySelector('#edit-wheel');

window.switchMode = (type) => {
    const themesheet = document.querySelector('#themesheet');
    if (type === 'dark') {
        window.switchActive(document.querySelector('#dark-mode'), document.querySelector('#slider'));
        localStorage.setItem('theme', 'dark');
        themesheet.href = './css/dark-mode.css';
        document.querySelector('body').classList.add('dark');
        document.querySelector('body').classList.remove('light');
    }
    else if (type === 'light') {
        window.switchActive(document.querySelector('#light-mode'), document.querySelector('#slider'));
        localStorage.setItem('theme', 'light');
        themesheet.href = './css/light-mode.css';
        document.querySelector('body').classList.add('light');
        document.querySelector('body').classList.remove('dark');
    }

    document.querySelector('#dark-mode').classList.toggle('picked');
    document.querySelector('#light-mode').classList.toggle('picked');
};

const form = document.querySelector('#formz');

form.addEventListener('submit', async (e) => {
    window.hideError('#password-error');
    e.preventDefault();

    const currentPassword = document.querySelector('#current-password').value;
    const newPassword = document.querySelector('#new-password').value;
    const confirmPassword = document.querySelector('#confirm-password').value;
    const submit = document.querySelector('#submit');
    const captchaToken = grecaptcha.enterprise.getResponse(0);

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        for (let i of [currentPassword, newPassword, confirmPassword]) {
            if (!i || i === '' || i === null) throw new Error('Please fill in all required fields. ');
        }

        if (currentPassword.length > 128) throw new Error('Incorrect current password.');
        if (newPassword.length < 10 || newPassword.length > 128) throw new Error('Please ensure your new password is between 10 and 128 characters long.');
        if (newPassword.toLowerCase() === newPassword) throw new Error('Please ensure your new password contains at least one uppercase letter.');
        if (newPassword.toUpperCase() === newPassword) throw new Error('Please ensure your new password contains at least one lowercase letter.');
        if (!/\d/.test(newPassword)) throw new Error('Please ensure your new password contains at least one number.');
        if (!/^[a-zA-Z0-9!@#$%^&*)(+=._-]+$/g.test(newPassword)) throw new Error('Please ensure your new password contains at least one special character.');
        if (newPassword.includes('password') || newPassword.includes('abc') || newPassword.includes('qwerty') || newPassword.includes('admin') || newPassword.includes('welcome') || newPassword.includes('letmein') || newPassword.includes('blitz') || newPassword.includes('login') || newPassword.includes('test')) throw new Error('Please ensure your password does not contain any easily guessable words or phrases.');
        if (newPassword !== confirmPassword) throw new Error('Please ensure your new password and confirm password fields match.');
    }
    catch (error) {
        await window.showError(error.message, false, false, undefined, undefined, false, '#password-error');
        throw new Error('', { cause: error });
    }

    submit.disabled = true;
    window.showError('Updating password..', false, false, undefined, undefined, true, '#password-error');

    try {
        await window.toggleFullScreen();
        await window.toggleLoading('Processing..', true);
        const response = await fetch('https://back.teamblitz.workers.dev/api/change-password', {
            method: 'POST',
            body: JSON.stringify({ currentPassword: currentPassword, newPassword: newPassword, captcha: captchaToken }),
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include'
        });

        if (!response.ok) {
            submit.disabled = false;
            await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#password-error');
            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        else {
            await window.toggleLoading('', false);
            await window.toggleFullScreen();
            await window.showError('Password change successful.', false, false, undefined, undefined, true, '#password-error');
            setTimeout(() => {
                window.location.replace('https://teamblitz.pages.dev/portal/');
            }, 1000);
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.toggleFullScreen();
        submit.disabled = false;
        await window.showError(error.message, false, false, undefined, undefined, false, '#password-error');
    }
});

window.switchMenu = (menu, dom) => {
    for (let i of ['security', 'designs', 'settings']) {
        const j = document.querySelector(`#${i}`);
        j.style.display = 'none';
    }
    document.querySelector(`#${menu}`).style.display = 'flex';
    window.switchActive(dom, document.querySelector('#sidebar'));
};

window.sortBy = (array, type, criteria) => {
    let arr;
    if (criteria === 'date_created') {
        if (type === 'ascending') arr = array.toSorted((a, b) => new Date(a[criteria]) - new Date(b[criteria]));
        else if (type === 'descending') arr = array.toSorted((a, b) => new Date(b[criteria]) - new Date(a[criteria]));
    }
    else {
        if (type === 'ascending') arr = array.toSorted((a, b) => a[criteria] - b[criteria]);
        else if (type === 'descending') arr = array.toSorted((a, b) => b[criteria] - a[criteria]);
    }

    return arr;
};

window.hidePopup = () => {
    document.querySelector('.popup-shroud').style.display = 'none';
    document.querySelectorAll('.popup').forEach(a => a.style.display = 'none');
};

document.addEventListener('DOMContentLoaded', async () => {
    try {
        await window.toggleFullScreen();
        await window.toggleLoading('Fetching account data..', true);
        const response = await fetch('https://back.teamblitz.workers.dev/api/sessions', {
            method: 'GET',
            credentials: 'include'
        });

        if (!response.ok) {
            const msg = await window.showError(undefined, response, false, undefined, undefined, false, '#main-error');
            throw new Error(msg);
        }
        else {
            let data;
            data = await window.parseJSON(response, ['message', 'array']);

            if (!data) {
                const msg = await window.showError('There was an unexpected error.', false, false, undefined, undefined, false, '#main-error');
                throw new Error(msg);
            }
            else {
                const box = document.querySelector('#sessions');
                for (let session of data.array) {
                    const id = await window.waitFor('tokenid');
                    if (id === session['token_id']) box.innerHTML += `<div class="session a${session['token_id']}"><h1>${session.browser || 'Unknown device'}</h1><p class="current-session success">Your device</p><p><i class="fa-solid fa-location-dot"></i> ${session.geolocation || 'Location not available'}</p><p><i class="fa-solid fa-mobile-screen-button"></i> ${session.ip || 'IP address not available'}</p><p><i class="fa-solid fa-calendar-days"></i> Last accessed ${session['last_accessed'] || 'on an unknown day'}</p></div>`;
                    else box.innerHTML += `<div class="session a${session['token_id']}"><h1>${session.browser || 'Unknown device'}</h1><p><i class="fa-solid fa-location-dot"></i> ${session.geolocation || 'Location not available'}</p><p><i class="fa-solid fa-mobile-screen-button"></i> ${session.ip || 'IP address not available'}</p><p><i class="fa-solid fa-calendar-days"></i> Last accessed ${session['last_accessed'] || 'on an unknown day'}</p><button onclick="logoutDevice('${session['token_id']}')" class="kick">Log out of this device</button></div>`;
                }
                box.innerHTML += '<div class="session"><button onclick="logoutAll()"><i class="fa-solid fa-right-from-bracket"></i> Log out of all devices (causes sign-out)</button></div>';
            }
            const params = new URLSearchParams(window.location.search);
            if (params.get('redirect') === 'true') window.showError('Your password has expired; please change it.', false, false, undefined, undefined, false, '#password-error');

            window.switchActive(document.querySelector('#sidebar').querySelector('button'), document.querySelector('#sidebar'));
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
    try {
        window.toggleLoading('Fetching designs data...', true);
        await window.fetchSelects();
                
        const response = await fetch('https://back.teamblitz.workers.dev/api/leaderboard', {
            method: 'GET',
            credentials: 'include'
        });

        if (!response.ok) throw new Error(await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error'));
        else {
            let data = await window.parseJSON(response, ['cars', 'users', 'wheels']);
            if (!data) throw new Error(await window.showError('There was an unexpected error.', false, false, undefined, undefined, false, '#main-error'));
                    
            let user;
            for (let i of data.users) {
                if (i.username === window.username) {
                    user = i;
                    break;
                }
            }
            const unsortedCars = [];
            for (let i of data.cars) {
                if (i.creatorid === user.userid) unsortedCars.push(i);
            }
            const unsortedWheels = [];
            for (let i of data.wheels) {
                if (i.creatorid === user.userid) unsortedWheels.push(i);
            }

            const cars = window.sortBy(unsortedCars, 'ascending', 'drag_force');
            let add = '<h2>Name</h2><h2>Date created</h2><h2>Drag (N)</h2><h2>Options</h2>';

            for (let i of cars) {
                add += `<p class="name i${i.iteration}">${i['car_name']}</p><p class="date i${i.iteration}">${new Date(i['date_created']).toDateString()}</p><p class="drag i${i.iteration}">${i['drag_force']}</p><div class="options i${i.iteration}"><button onclick="viewMore('${i.iteration}', this)" class="view-button car"><i class="fa-solid fa-eye"></i></button><button onclick="edit('${i.iteration}', this)" class="edit-button car"><i class="fa-solid fa-pen-to-square"></i></button><button onclick="deleete('${i.iteration}', this)" class="delete-button car"><i class="fa-solid fa-trash-can"></i></button></div>`;
            }

            if (cars.length === 0) {
                add = '<div class="error" id="empty-error">There appears to be no data. Try uploading a car!</div>';
                document.querySelector('#designs-container').classList.add('empty');
            }

            document.querySelector('#designs-container').innerHTML = add;
            document.querySelector('#frontal_area').addEventListener('change', () => document.querySelector('#drag-calc').innerText = `Based on these values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag_coefficient'), document.querySelector('#frontal_area'))}`);
            document.querySelector('#drag_coefficient').addEventListener('change', () => document.querySelector('#drag-calc').innerText = `Based on these values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag_coefficient'), document.querySelector('#frontal_area'))}`);

            const wheels = window.sortBy(unsortedWheels, 'ascending', 'moment_of_inertia');
            add = '<h2>Name</h2><h2>Date created</h2><h2>Moment of Inertia</h2><h2>Factor of Safety</h2><h2>Options</h2>';

            for (let i of wheels) {
                add += `<p class="name i${i.iteration}">${i['wheel_name']}</p><p class="date i${i.iteration}">${new Date(i['date_created']).toDateString()}</p><p class="moi i${i.iteration}">${i['moment_of_inertia']}g/mm2</p><p class="fos i${i.iteration}">${i['factor_of_safety']}</p><div class="options i${i.iteration}"><button onclick="viewMore('${i.iteration}', this)" class="view-button wheel"><i class="fa-solid fa-eye"></i></button><button onclick="edit('${i.iteration}', this)" class="edit-button wheel"><i class="fa-solid fa-pen-to-square"></i></button><button onclick="deleteWheel('${i.iteration}', this)" class="delete-button wheel"><i class="fa-solid fa-trash-can"></i></button></div>`;
            }

            if (wheels.length === 0) {
                add = '<div class="error" id="empty-error">There appears to be no data. Try uploading a set of wheels!</div>';
                document.querySelector('#wheeldesigns-container').classList.add('empty');
            }

            document.querySelector('#wheeldesigns-container').innerHTML = add;

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
    const theme = localStorage.getItem('theme');

    if (!document.querySelector('#themesheet')) window.wait(100);
    window.switchActive(document.querySelector(`#${theme}-mode`), document.querySelector('#slider'));
    window.switchActive(document.querySelector('#sidebar').querySelector('button'), document.querySelector('#sidebar'));

    const carModel = document.querySelector('#f3d');
    const iso = document.querySelector('#iso-edit');
    const planes = document.querySelector('#planes-edit');
    const preview = document.querySelector('#preview');
    const wheelModel = document.querySelector('#wheelf3d');
    const wheelPreview = document.querySelector('#wheelpreview');
    const fea = document.querySelector('#fea-edit');

    document.querySelector('#drag_coefficient').addEventListener('input', () => document.querySelector('#drag-calc').innerText = `Based on your values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag_coefficient').value, document.querySelector('#frontal_area').value)}N`);
    document.querySelector('#frontal_area').addEventListener('input', () => document.querySelector('#drag-calc').innerText = `Based on your values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag_coefficient').value, document.querySelector('#frontal_area').value)}N`);
    editForm.addEventListener('change', () => {
        const currentValue = editForm.elements['scrutineerName'].value;
        if (currentValue !== 'chen' && currentValue) document.querySelector('#funny').style.display = 'inline';
        else document.querySelector('#funny').style.display = 'none';
    });

    for (let [key, value] of Object.entries({ carModel: carModel, iso: iso, planes: planes, preview: preview, wheelModel: wheelModel, fea: fea, wheelPreview: wheelPreview })) {
        value.addEventListener('change', () => {
            if (value.files.length !== 0) {
                let a;
                if (key === 'carModel') a = 'Fusion';
                else if (key === 'iso') a = 'Iso surfaces screenshot';
                else if (key === 'planes') a = 'Planes screenshot';
                else if (key === 'preview') a = 'Preview';
                else if (key === 'wheelModel') a = 'Fusion';
                else if (key === 'wheelPreview') a = 'Preview';
                else if (key === 'fea') a = 'FEA';
                document.getElementById(`${key}-button`).innerText = `${a} file selected: ${value.files[0].name}, ${window.bytesToNormal(value.files[0].size)}`;
                if (key !== 'preview' && key !== 'carModel' && key !== 'wheelModel' && key !== 'wheelPreview') {
                    document.querySelector(`#${key}-preview-png`).src = URL.createObjectURL(value.files[0]);
                    document.querySelector(`#${key}-preview-png`).style.display = 'block';
                }
                else if (key === 'preview') {
                    const extension = value.files[0].name.split('.')[1];
                    if (extension === 'png') {
                        document.querySelector(`#${key}-preview-png`).src = URL.createObjectURL(value.files[0]);
                        document.querySelector('#preview-preview-png').style.display = 'block';
                        document.querySelector('#preview-preview-glb').style.display = 'none';
                    }
                    else if (extension === 'glb') {
                        document.querySelector(`#${key}-preview-glb`).src = URL.createObjectURL(value.files[0]);
                        document.querySelector('#preview-preview-glb').style.display = 'block';
                        document.querySelector('#preview-preview-png').style.display = 'none';
                    }
                }
                else if (key === 'wheelPreview') {
                    const extension = value.files[0].name.split('.')[1];
                    if (extension === 'png') {
                        document.querySelector(`#wheelpreview-preview-png`).src = URL.createObjectURL(value.files[0]);
                        document.querySelector('#wheelpreview-preview-png').style.display = 'block';
                        document.querySelector('#wheelpreview-preview-glb').style.display = 'none';
                    }
                    else if (extension === 'glb') {
                        document.querySelector(`#wheelpreview-preview-glb`).src = URL.createObjectURL(value.files[0]);
                        document.querySelector('#wheelpreview-preview-glb').style.display = 'block';
                        document.querySelector('#wheelpreview-preview-png').style.display = 'none';
                    }
                }
            }
            else {
                if (key === 'carModel') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload Fusion file (.f3d/f3z)';
                }
                else if (key === 'preview') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload preview file (.glb/png)';
                    document.querySelector('#preview-preview-png').src = '';
                    document.querySelector('#preview-preview-glb').style.display = 'none';
                    document.querySelector('#preview-preview-png').style.display = 'none';
                }
                else if (key === 'iso') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload iso surfaces screenshot (.png)';
                    document.querySelector('#iso-preview-png').src = '';
                    document.querySelector('#iso-preview-png').style.display = 'none';
                }
                else if (key === 'planes') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload planes screenshot (.png)';
                    document.querySelector('#planes-preview-png').src = '';
                    document.querySelector('#planes-preview-png').style.display = 'none';
                }
                else if (key === 'wheelPreview') {
                    document.getElementById(`wheelpreview-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload preview file (.glb/png)';
                    document.querySelector('#wheelpreview-preview-png').src = '';
                    document.querySelector('#wheelpreview-preview-glb').style.display = 'none';
                    document.querySelector('#wheelpreview-preview-png').style.display = 'none';
                }
                else if (key === 'wheelModel') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload Fusion file (.f3d/f3z)';
                }
                else if (key === 'fea') {
                    document.getElementById(`${key}-button`).innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload FEA screenshot (.png)';
                    document.querySelector('#fea-preview-png').src = '';
                    document.querySelector('#fea-preview-png').style.display = 'none';
                }
            }
        });
    }
});

window.showAuth = () => {
    document.querySelector('#authentication').parentElement.style.display = 'block';
    document.querySelector('.delete').style.display = 'none';
};

window.deleete = async (iterationNumber) => {
    try {
        window.toggleFullScreen();
        window.toggleLoading('Fetching details..', true);
        const data = await window.getData('text', iterationNumber);
        document.querySelector('#deletion-carname').innerText = `Are you sure you would like to delete ${data.data['car_name']}?`;
        document.querySelector('#authentication').parentElement.id = `bwheel${data.data.carid}`;
        document.querySelector('.delete').classList.add(`i${data.data.iteration}`);

        window.toggleFullScreen();
        window.toggleLoading('', false);
        if (window.innerWidth >= 1000) {
            document.querySelector('.popup-container').style.height = 'fit-content';
            document.querySelector('.popup-container').style.width = 'fit-content';
        }
        else {
            document.querySelector('.popup-container').style.height = 'fit-content';
            document.querySelector('.popup-container').style.width = '90%';
        }
        document.querySelector('.popup-shroud').style.display = 'flex';
        document.querySelector('.delete').style.display = 'block';
    }
    catch (error) {
        window.toggleFullScreen();
        window.toggleLoading('', false);
        window.showError(error, false);
    }
};

window.deleteWheel = async (iterationNumber) => {
    try {
        window.toggleFullScreen();
        window.toggleLoading('Fetching details..', true);
        const data = await window.getWheelData('metadata', iterationNumber);
        document.querySelector('#deletion-carname').innerText = `Are you sure you would like to delete ${data.data['wheel_name']}?`;
        document.querySelector('#authentication').parentElement.id = `wb${data.data.wheelid}`;
        document.querySelector('.delete').classList.add(`i${data.data.iteration}`);

        window.toggleFullScreen();
        window.toggleLoading('', false);
        if (window.innerWidth >= 1000) {
            document.querySelector('.popup-container').style.height = 'fit-content';
            document.querySelector('.popup-container').style.width = 'fit-content';
        }
        else {
            document.querySelector('.popup-container').style.height = 'fit-content';
            document.querySelector('.popup-container').style.width = '90%';
        }
        document.querySelector('.popup-shroud').style.display = 'flex';
        document.querySelector('.delete').style.display = 'block';
    }
    catch (error) {
        window.toggleFullScreen();
        window.toggleLoading('', false);
        window.showError(error, false);
    }
};

window.logoutDevice = async (tokenID) => {
    const buttons = document.querySelectorAll('.kick');
    for (let i of buttons) {
        i.disabled = true;
    }

    await window.toggleFullScreen();
    await window.toggleLoading('Processing..', true);
    
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/sessions', {
            method: 'POST',
            body: JSON.stringify({ tokenID: tokenID }),
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include'
        });

        if (!response.ok) {
            await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#session-error');
            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        else {
            const box = document.querySelector(`.a${tokenID}`);
            await window.showError(`Successfully logged out of ${box.querySelector('h1').textContent}.`, false, false, undefined, undefined, true, '#session-error');
            box.remove();

            await window.toggleLoading('', false);
            await window.toggleFullScreen();
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.toggleFullScreen();
        await window.showError(error.message, false, false, undefined, undefined, false, '#session-error');
    }

    for (let i of buttons) {
        i.disabled = false;
    }
};

window.logoutAll = async () => {
    const buttons = document.querySelectorAll('.kick');
    for (let i of buttons) {
        i.disabled = true;
    }

    await window.toggleFullScreen();
    await window.toggleLoading('Processing..', true);
    
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/clear-all-sessions', {
            method: 'POST',
            credentials: 'include'
        });

        if (!response.ok) {
            await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#session-error');
            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        else {
            await window.toggleLoading('', false);
            await window.toggleFullScreen();
            await window.showError('Successfully logged out of all devices. Please log in again.', false, false, undefined, undefined, true, '#session-error');
            setTimeout(() => {
                window.location.replace('https://teamblitz.pages.dev/portal/login');
            });
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.toggleFullScreen();
        await window.showError(error.message, false, false, undefined, undefined, false, '#session-error');
    }

    for (let i of buttons) {
        i.disabled = false;
    }
};

window.viewMore = async (iterationNumber, button) => {
    if (button.classList.contains('car')) {
        try {
            window.toggleFullScreen();
            window.toggleLoading('Fetching data...', true);
            const data = await window.getData('fullworks', iterationNumber);
            const container = document.querySelector('.view');
            container.querySelector('#car-name').innerText = `${data['car_name']} - iteration #${data.iteration}`;
            container.querySelector('#download').href = data.model.data;
            container.querySelector('#download').download = `${data['car_name']}.${data.model.contentDisposition?.split('=')[1]}`;
            if (data.preview.contentType === 'model/gltf-binary') {
                container.querySelector('.view model-viewer').src = data.preview.data;
                container.querySelector('.view model-viewer').style.display = 'block';
                container.querySelector('#model').style.display = 'none';
            }
            else if (data.preview.contentType === 'image/png') {
                container.querySelector('#model').src = data.preview.data;
                container.querySelector('.view model-viewer').style.display = 'none';
                container.querySelector('#model').style.display = 'block';
            }
            container.querySelector('#changes').innerHTML = '';
            container.querySelector('#creator').innerText = `Created by ${data.creatorName}`;
            container.querySelector('#creation').innerText = `Created ${new Date(data['date_created']).toDateString()}`;
            container.querySelector('#scrutineer').innerText = `Scrutineered by ${data.scrutineerName}`;
            container.querySelector('#frontal-area').innerText = `Frontal area: ${data['frontal_area']}mm²`;
            container.querySelector('#drag-coefficient').innerText = `Drag coefficient: ${data['drag_coefficient']}`;
            container.querySelector('#drag-force').innerText = `Drag: ${data['drag_force']}N`;
            container.querySelector('#iso').src = data.iso.data;
            container.querySelector('#planes').src = data.planes.data;

            let legal = '';
            if (data.legal === 1) legal = '<i class="fa-solid fa-circle-check"></i> Legal';
            else if (data.legal === 0) legal = '<i class="fa-solid fa-circle-xmark"></i> Illegal';

            container.querySelector('#legality').innerHTML = legal;

            if (data['derived_carid'] !== null) container.querySelector('#derived').innerText = `This car was derived from ${data.derivedCarName}, iteration #${data.derivedCarIteration}. Changes include:`;
            else container.querySelector('#derived').innerText = `Key features include:`;

            for (let i of data.changelog) {
                container.querySelector('#changes').innerHTML += `<li>${i}</li>`;
            }
            if (data['additional_notes'] === null) container.querySelector('#notes-title').style.display = 'none';
            else {
                container.querySelector('#notes').innerText = data['additional_notes'];
                container.querySelector('#notes-title').style.display = 'inline';
            }

            document.querySelector('#scrutineer').parentElement.style.display = 'inline';
            document.querySelector('#legality').parentElement.style.display = 'inline';
            document.querySelector('#planes-title').style.display = 'inline';
            document.querySelector('#planes').style.display = 'block';
            document.querySelector('#changes-title').innerText = 'Changes';

            document.querySelector('.popup-shroud').style.display = 'flex';
            document.querySelector('.view').style.display = 'block';
            document.querySelector('.view model-viewer').style.height = `${document.querySelector('model-viewer').offsetWidth / 1.4}px`;

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        catch (error) {
            window.toggleLoading('', false);
            await window.showError(error, false, false, undefined, undefined, false, '#main-error');
        }
    }
    else if (button.classList.contains('wheel')) {
        try {
            window.toggleFullScreen();
            window.toggleLoading('Fetching data...', true);
            const data = await window.getWheelData('fullworks', iterationNumber);
            const container = document.querySelector('.view');
            container.querySelector('#car-name').innerText = `${data['wheel_name']} - iteration #${data.iteration}`;
            container.querySelector('#download').href = data.model.data;
            if (data.preview.contentType === 'model/gltf-binary') {
                container.querySelector('.view model-viewer').src = data.preview.data;
                container.querySelector('.view model-viewer').style.display = 'block';
                container.querySelector('#model').style.display = 'none';
            }
            else if (data.preview.contentType === 'image/png') {
                container.querySelector('#model').src = data.preview.data;
                container.querySelector('.view model-viewer').style.display = 'none';
                container.querySelector('#model').style.display = 'block';
            }

            container.querySelector('#creator').innerText = `Created by ${data.creatorName}`;
            container.querySelector('#creation').innerText = `Created ${new Date(data['date_created']).toDateString()}`;
            container.querySelector('#frontal-area').innerText = `Factor of Safety: ${data['factor_of_safety']}`;
            container.querySelector('#drag-coefficient').innerText = '';
            container.querySelector('#drag-force').innerText = `Moment of Inertia: ${data['moment_of_inertia']}g/mm2`;

            document.querySelector('.popup-shroud').style.display = 'flex';
            document.querySelector('.view').style.display = 'block';
            document.querySelector('.view model-viewer').style.height = `${document.querySelector('model-viewer').offsetWidth / 1.4}px`;

            document.querySelector('#scrutineer').parentElement.style.display = 'none';
            document.querySelector('#legality').parentElement.style.display = 'none';
            document.querySelector('#planes-title').style.display = 'none';
            document.querySelector('#planes').style.display = 'none';
            document.querySelector('#iso-title').innerText = 'FEA';
            document.querySelector('#iso').src = data.fea.data;
            document.querySelector('#changes-title').innerText = 'Key Features';
            document.querySelector('#derived').innerText = '';
            container.querySelector('#changes').innerHTML = '';
            for (let i of data.features) {
                container.querySelector('#changes').innerHTML += `<li>${i}</li>`;
            }

            if (data['additional_notes'] === null) container.querySelector('#notes-title').style.display = 'none';
            else {
                container.querySelector('#notes').innerText = data['additional_notes'];
                container.querySelector('#notes-title').style.display = 'inline';
            }

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        catch (error) {
            window.toggleLoading('', false);
            await window.showError(error, false, false, undefined, undefined, false, '#main-error');
        }
    }
};

window.edit = async (iterationNumber, button) => {
    if (button.classList.contains('car')) {
        try {
            window.toggleFullScreen();
            window.toggleLoading('Fetching data...', true);
            const data = await window.getData('fullworks', iterationNumber);
            const container = document.querySelector('.edit.car');
            container.querySelector('#aname').innerText = `Editing ${data['car_name']}`;
            container.querySelector('#car_name').value = data['car_name'];
            const date = new Date(data['date_created']);
            container.querySelector('#date_created').value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            container.querySelector(`#${data.scrutineerName.toLowerCase()}`).checked = true;
            container.querySelector('#frontal_area').value = data['frontal_area'];
            container.querySelector('#drag_coefficient').value = data['drag_coefficient'];

            let val;
            if (data.legal === 1) val = 'yes';
            else if (data.legal === 0) val = 'no';

            container.querySelector(`#${val}`).checked = true;

            for (let i of container.querySelector('#derivedCar').querySelectorAll('option')) {
                if (Number(i.value) === data.iteration) i.remove();
                if (Number(i.value) === data.derivedCarIteration) {
                    i.selected = true;
                    break;
                }
            }

            container.querySelector('#changelog').value = data.changelog.join('[BRK;]');
            container.querySelector('#additional_notes').value = data['additional_notes'];
            container.id = `i${data.carid}`;

            const fusion = document.querySelector('#f3d');
            const iso = document.querySelector('#iso-edit');
            const planes = document.querySelector('#planes-edit');
            const preview = document.querySelector('#preview');

            const fusionResponse = await fetch(data.model.data);
            const fusionBlob = await fusionResponse.blob();
            const fusionFile = new File([fusionBlob], `${data['car_name']}.${data.model.contentDisposition?.split('=')[1]}`, {
                type: fusionBlob.type,
                lastModified: Date.now()
            });
            const fusionTransfer = new DataTransfer();
            fusionTransfer.items.add(fusionFile);
            fusion.files = fusionTransfer.files;

            fusion.dispatchEvent(new Event('change', { bubbles: true }));

            const isoResponse = await fetch(data.iso.data);
            const isoBlob = await isoResponse.blob();
            const isoFile = new File([isoBlob], `${data['car_name']}.png`, {
                type: 'image/png',
                lastModified: Date.now()
            });
            const isoTransfer = new DataTransfer();
            isoTransfer.items.add(isoFile);
            iso.files = isoTransfer.files;

            iso.dispatchEvent(new Event('change', { bubbles: true }));

            const planesResponse = await fetch(data.planes.data);
            const planesBlob = await planesResponse.blob();
            const planesFile = new File([planesBlob], `${data['car_name']}.png`, {
                type: 'image/png',
                lastModified: Date.now()
            });
            const planesTransfer = new DataTransfer();
            planesTransfer.items.add(planesFile);
            planes.files = planesTransfer.files;

            planes.dispatchEvent(new Event('change', { bubbles: true }));

            const previewResponse = await fetch(data.preview.data);
            const previewBlob = await previewResponse.blob();
            const previewFile = new File([previewBlob], `${data['car_name']}.${data.preview.contentDisposition?.split('=')[1]}`, {
                type: previewBlob.type,
                lastModified: Date.now()
            });
            const previewTransfer = new DataTransfer();
            previewTransfer.items.add(previewFile);
            preview.files = previewTransfer.files;

            preview.dispatchEvent(new Event('change', { bubbles: true }));

            document.querySelector('.popup-shroud').style.display = 'flex';
            document.querySelector('.edit.car').style.display = 'block';
            document.querySelector('.popup-container').style.height = '90vh';
            if (window.innerWidth >= 1000) document.querySelector('.popup-container').style.width = '60vw';
            else document.querySelector('.popup-container').style.width = '90%';
            document.querySelector('.view').style.display = 'none';

            if (window.innerWidth >= 1000) document.querySelectorAll('model-viewer').forEach(a => a.style.height = `${document.querySelector('model-viewer').offsetWidth / 1.4}px`);
            else document.querySelectorAll('model-viewer').forEach(a => a.style.height = `${document.querySelector('model-viewer').offsetWidth}px`);

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        catch (error) {
            window.toggleLoading('', false);
            await window.showError(error, false, false, undefined, undefined, false, '#main-error');
        }
    }
    else if (button.classList.contains('wheel')) {
        try {
            window.toggleFullScreen();
            window.toggleLoading('Fetching data...', true);
            const data = await window.getWheelData('fullworks', iterationNumber);
            const container = document.querySelector('.edit.wheel');
            container.querySelector('#aname').innerText = `Editing ${data['wheel_name']}`;
            container.querySelector('#wheel_name').value = data['wheel_name'];
            const date = new Date(data['date_created']);
            container.querySelector('#wheeldate_created').value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            container.querySelector('#factor_of_safety').value = data['factor_of_safety'];
            container.querySelector('#moment_of_inertia').value = data['moment_of_inertia'];

            container.querySelector('#features').value = data.features.join('[BRK;]');
            container.querySelector('#wheeladditional_notes').value = data['additional_notes'];
            container.id = `i${data.wheelid}`;

            const fusion = document.querySelector('#wheelf3d');
            const fea = document.querySelector('#fea-edit');
            const preview = document.querySelector('#wheelpreview');

            const fusionResponse = await fetch(data.model.data);
            const fusionBlob = await fusionResponse.blob();
            const fusionFile = new File([fusionBlob], `${data['wheel_name']}.${data.model.contentDisposition?.split('=')[1]}`, {
                type: fusionBlob.type,
                lastModified: Date.now()
            });
            const fusionTransfer = new DataTransfer();
            fusionTransfer.items.add(fusionFile);
            fusion.files = fusionTransfer.files;

            fusion.dispatchEvent(new Event('change', { bubbles: true }));

            const feaResponse = await fetch(data.fea.data);
            const feaBlob = await feaResponse.blob();
            const feaFile = new File([feaBlob], `${data['wheel_name']}.png`, {
                type: 'image/png',
                lastModified: Date.now()
            });
            const feaTransfer = new DataTransfer();
            feaTransfer.items.add(feaFile);
            fea.files = feaTransfer.files;

            fea.dispatchEvent(new Event('change', { bubbles: true }));

            const previewResponse = await fetch(data.preview.data);
            console.log(data.preview);;
            const previewBlob = await previewResponse.blob();
            const previewFile = new File([previewBlob], `${data['wheel_name']}.${data.preview.contentDisposition?.split('=')[1]}`, {
                type: previewBlob.type,
                lastModified: Date.now()
            });
            const previewTransfer = new DataTransfer();
            previewTransfer.items.add(previewFile);
            preview.files = previewTransfer.files;

            preview.dispatchEvent(new Event('change', { bubbles: true }));

            document.querySelector('.popup-shroud').style.display = 'flex';
            document.querySelector('.edit.wheel').style.display = 'block';
            document.querySelector('.popup-container').style.height = '90vh';
            if (window.innerWidth >= 1000) document.querySelector('.popup-container').style.width = '60vw';
            else document.querySelector('.popup-container').style.width = '90%';
            document.querySelector('.view').style.display = 'none';

            if (window.innerWidth >= 1000) document.querySelectorAll('model-viewer').forEach(a => a.style.height = `${document.querySelector('model-viewer').offsetWidth / 1.4}px`);
            else document.querySelectorAll('model-viewer').forEach(a => a.style.height = `${document.querySelector('model-viewer').offsetWidth}px`);

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
        catch (error) {
            window.toggleLoading('', false);
            await window.showError(error, false, false, undefined, undefined, false, '#main-error');
        }
    }
};

editForm.addEventListener('submit', async (e) => {
    window.hideError('#edit-error');
    e.preventDefault();
    const carName = document.querySelector('#car_name').value?.trim();
    const dateCreated = new Date(document.querySelector('#date_created').value);
    const scrutineerer = document.querySelector('input[name="scrutineerName"]:checked')?.value;
    const legality = document.querySelector('input[name="legality"]:checked')?.value;
    const derivedCar = document.querySelector('#derivedCar').value;
    const changelog = document.querySelector('#changelog').value?.trim();
    const addDetails = document.querySelector('#additional_notes').value?.trim();
    const frontalArea = document.querySelector('#frontal_area').valueAsNumber;
    const dragCoefficient = document.querySelector('#drag_coefficient').valueAsNumber;
    const carModel = document.querySelector('#f3d').files;
    const iso = document.querySelector('#iso-edit').files;
    const planes = document.querySelector('#planes-edit').files;
    const preview = document.querySelector('#preview').files;
    const submit = document.querySelector('#edit-submit');
    const carid = document.querySelector('.car.edit').id.slice(1);
    const captchaToken = grecaptcha.enterprise.getResponse(1);

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        for (let i of [carName, dateCreated, scrutineerer, derivedCar, changelog, frontalArea, dragCoefficient, legality]) {
            if (!i || i === '' || i === null) throw new Error('Please ensure all fields are filled in.');
        }

        const upperBound = new Date('2028-01-01');
        const lowerBound = new Date('2026-10-01');

        if (carName.length > 50 || (carName.length < 3 && carName.length > 0)) throw new Error('Please enter a car name between 3 and 50 characters long.');
        if (Number.isNaN(dateCreated.getTime())) throw new Error('There was an unexpected error. Please refresh the page.');
        if (dateCreated > upperBound || dateCreated < lowerBound) throw new Error('Please enter a valid date.');
        if (frontalArea > 5000 || frontalArea < 1000) throw new Error('Please enter a valid frontal area.');
        if (dragCoefficient > 2 || dragCoefficient < 0) throw new Error('Please enter a valid drag coefficient.');
        if (!['chen', 'yash', 'pranit', 'josh'].includes(scrutineerer)) throw new Error('There was an unexpected error. Please refresh the page.');
        if (!['0', '1'].includes(legality)) throw new Error('There was an unexpected error. Please refresh the page.');
        if (changelog.length < 10 || changelog.length > 1000) throw new Error('Please ensure your changelog is between 10 and 1000 characters long.');  
        if (addDetails.length > 1000) throw new Error('Please ensure any additional information is less than 1000 characters long.');
        if (carModel.length !== 0) {
            if (carModel[0].name.split('.')[1].toLowerCase() !== 'f3d' && carModel.name.split('.')[1].toLowerCase() !== 'f3z') throw new Error('Please ensure your car model file is either a .f3z or a .f3d file.');
            if (carModel[0].size > 100000000) throw new Error('Please ensure your car model file does not exceed 100MB.');
        }
        if (iso.length !== 0) {
            if (iso[0].name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your iso surfaces file is a .png file.');
            if (iso[0].size > 5000000) throw new Error('Please ensure your iso surfaces file does not exceed 5MB.');
        }
        if (planes.length !== 0) {
            if (planes[0].name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your planes file is a .png file.');
            if (planes[0].size > 5000000) throw new Error('Please ensure your planes file does not exceed 5MB.');
        }
        if (preview.length !== 0) {
            if (preview[0].name.split('.')[1].toLowerCase() !== 'png' && preview.name.split('.')[1].toLowerCase() !== 'glb') throw new Error('Please ensure your car preview file is either a .png or a .glb file.');
            if (preview[0].size > 100000000) throw new Error('Please ensure your car preview file does not exceed 100MB.');
        }
        if (!/^-?\d+$/.test(derivedCar)) throw new Error('There was an unexpected error. Please refresh the page.');
    }
    catch (error) {
        await window.showError(error.message, false, false, undefined, undefined, false, '#edit-error');
        throw new Error('', { cause: error });
    }

    submit.disabled = true;
    await window.showError('Uploading data..', false, false, false, false, true, '#main-error');

    try {
        await window.toggleFullScreen();
        window.toggleLoading('Uploading data..', true);

        const metadata = {
            carName: carName,
            dateCreated: dateCreated.toISOString(),
            scrutineerer: scrutineerer.toLowerCase(),
            frontalArea: frontalArea,
            dragCoefficient: dragCoefficient,
            derivedCar: Number(derivedCar),
            changelog: changelog,
            addDetails: addDetails,
            captcha: captchaToken,
            legal: legality
        };
        let isos;
        let planess;
        let previews;
        let fusions;

        if (carModel.length !== 0) fusions = { file: carModel[0], extension: carModel[0].name.split('.')[1].toLowerCase() };
        if (preview.length !== 0) previews = { file: preview[0], extension: preview[0].name.split('.')[1].toLowerCase() };
        if (iso.length !== 0) isos = iso[0];
        if (planes.length !== 0) planess = planes[0];

        await window.sendEdit('fullworks', carid, metadata, fusions, isos, planess, previews);

        await window.showError('Upload successful!', false, false, false, false, true, '#main-error');
        setTimeout(() => {
            window.location.replace('https://teamblitz.pages.dev/portal/account');
        }, 1000);
    }
    catch (error) {
        submit.disabled = false;
        window.toggleLoading('', false);
        await window.showError(error.message, false, false, undefined, undefined, false, '#main-error');
    }
});

wheelEditForm.addEventListener('submit', async (e) => {
    window.hideError('#edit-wheel-error');
    e.preventDefault();
    const wheelName = document.querySelector('#wheel_name').value?.trim();
    const dateCreated = new Date(document.querySelector('#wheeldate_created').value);
    const features = document.querySelector('#features').value?.trim();
    const addDetails = document.querySelector('#wheeladditional_notes').value?.trim();
    const fos = document.querySelector('#factor_of_safety').valueAsNumber;
    const moi = document.querySelector('#moment_of_inertia').valueAsNumber;
    const wheelModel = document.querySelector('#wheelf3d').files;
    const fea = document.querySelector('#fea-edit').files;
    const preview = document.querySelector('#wheelpreview').files;
    const submit = document.querySelector('#edit-submit');
    const wheelid = document.querySelector('.wheel.edit').id.slice(1);
    const captchaToken = grecaptcha.enterprise.getResponse(2);

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        for (let i of [wheelName, dateCreated, features, addDetails, fos, moi]) {
            if (!i || i === '' || i === null) throw new Error('Please ensure all fields are filled in.');
        }

        const upperBound = new Date('2028-01-01');
        const lowerBound = new Date('2026-10-01');

        if (wheelName.length > 50 || (wheelName.length < 3 && wheelName.length > 0)) throw new Error('Please enter a wheel name between 3 and 50 characters long.');
        if (Number.isNaN(dateCreated.getTime())) throw new Error('There was an unexpected error. Please refresh the page.');
        if (dateCreated > upperBound || dateCreated < lowerBound) throw new Error('Please enter a valid date.');
        if (fos > 50 || fos < 0) throw new Error('Please enter a valid factor of safety.');
        if (moi > 1000 || moi < 1) throw new Error('Please enter a valid moment of inertia.');
        if (features.length < 10 || features.length > 1000) throw new Error('Please ensure any written key features are between 10 and 1000 characters long.');  
        if (addDetails.length > 1000) throw new Error('Please ensure any additional information is less than 1000 characters long.');
        if (wheelModel.length !== 0) {
            if (wheelModel[0].name.split('.')[1].toLowerCase() !== 'f3d' && wheelModel.name.split('.')[1].toLowerCase() !== 'f3z') throw new Error('Please ensure your wheel model file is either a .f3z or a .f3d file.');
            if (wheelModel[0].size > 100000000) throw new Error('Please ensure your wheel model file does not exceed 100MB.');
        }
        if (fea.length !== 0) {
            if (fea[0].name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your FEA file is a .png file.');
            if (fea[0].size > 5000000) throw new Error('Please ensure your FEA file does not exceed 5MB.');
        }
        if (preview.length !== 0) {
            if (preview[0].name.split('.')[1].toLowerCase() !== 'png' && preview.name.split('.')[1].toLowerCase() !== 'glb') throw new Error('Please ensure your wheel preview file is either a .png or a .glb file.');
            if (preview[0].size > 100000000) throw new Error('Please ensure your wheel preview file does not exceed 100MB.');
        }
    }
    catch (error) {
        await window.showError(error.message, false, false, undefined, undefined, false, '#edit-wheel-error');
        throw new Error('', { cause: error });
    }

    submit.disabled = true;
    await window.showError('Uploading data..', false, false, false, false, true, '#main-error');

    try {
        await window.toggleFullScreen();
        window.toggleLoading('Uploading data..', true);

        const metadata = {
            wheelName: wheelName,
            dateCreated: dateCreated.toISOString(),
            factorOfSafety: fos,
            momentOfInertia: moi,
            features: features,
            addDetails: addDetails,
            captcha: captchaToken,
        };
        let feas;
        let previews;
        let fusions;

        if (wheelModel.length !== 0) fusions = { file: wheelModel[0], extension: wheelModel[0].name.split('.')[1].toLowerCase() };
        if (preview.length !== 0) previews = { file: preview[0], extension: preview[0].name.split('.')[1].toLowerCase() };
        if (fea.length !== 0) feas = fea[0];

        await window.sendWheelEdit('fullworks', wheelid, metadata, fusions, feas, previews);

        await window.showError('Upload successful!', false, false, false, false, true, '#main-error');
        setTimeout(() => {
            window.location.replace('https://teamblitz.pages.dev/portal/account');
        }, 1000);
    }
    catch (error) {
        submit.disabled = false;
        window.toggleLoading('', false);
        await window.showError(error.message, false, false, undefined, undefined, false, '#main-error');
    }
});

window.sendEdit = async (type, carid, metadata, fusion, iso, planes, preview) => {
    if (type === 'fullworks') {
        await window.sendEdit('text', carid, metadata, 'application/json');
        if (fusion) await window.sendEdit('f3d', carid, fusion, 'application/octet-stream');
        if (iso) await window.sendEdit('iso', carid, iso, 'image/png');
        if (planes) await window.sendEdit('planes', carid, planes, 'image/png');
        if (preview) {
            if (preview.extension === 'glb') await window.sendEdit('previews', carid, preview, 'model/gltf-binary');
            else if (preview.extension === 'png') await window.sendEdit('previews', carid, preview, 'image/png');
        }
    }
    else {
        try {
            const url = new URL(`https://back.teamblitz.workers.dev/api/dashboard/${type}`);
            url.search = new URLSearchParams({ carid: carid, type: 'edit', fileType: metadata.extension });
            const response = await fetch(url, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': fusion
                },
                body: JSON.stringify(metadata)
            });

            if (!response.ok) {
                const err = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
                throw new Error(err);
            }
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
    }
};

window.sendWheelEdit = async (type, wheelid, metadata, fusion, fea, preview) => {
    if (type === 'fullworks') {
        await window.sendEdit('metadata', wheelid, metadata, 'application/json');
        if (fusion) await window.sendEdit('f3d', wheelid, fusion, 'application/octet-stream');
        if (fea) await window.sendEdit('fea', wheelid, fea, 'image/png');
        if (preview) {
            if (preview.extension === 'glb') await window.sendEdit('previews', wheelid, preview, 'model/gltf-binary');
            else if (preview.extension === 'png') await window.sendEdit('previews', wheelid, preview, 'image/png');
        }
    }
    else {
        try {
            const url = new URL(`https://back.teamblitz.workers.dev/api/dashboard/wheels/${type}`);
            url.search = new URLSearchParams({ wheelid: wheelid, type: 'edit', fileType: metadata.extension });
            const response = await fetch(url, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': fusion
                },
                body: JSON.stringify(metadata)
            });

            if (!response.ok) {
                const err = await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error');
                throw new Error(err);
            }
        }
        catch (error) {
            throw new Error(error.message, { cause: error });
        }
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
            const select = document.querySelector('#derivedCar');
            for (let i of data.cars) {
                if (i.creatorUsername !== window.username) continue;
                const newOption = document.createElement('option');
                newOption.innerText = i;
                newOption.value = i.split('#')[1].split(')')[0];

                if (i === data.cars.at(-1)) newOption.innerText = `Latest iteration: ${i.split('(')[0].trim()}`;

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

const deleteForm = document.querySelector('#authentication');

deleteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('password');
    const confirm = document.getElementById('confirm');
    const submit = document.querySelector('#deletion-submit');
    let id = deleteForm.parentElement.id.slice(1);
    let type = 'car';
    if (id.startsWith('wheel')) {
        type = 'wheel';
        id = id.slice(5);
    }
    const captchaToken = grecaptcha.enterprise.getResponse(3);

    try {
        if (!confirm.value || !password.value) throw new Error('You must fill in all fields.');
        if (confirm.value !== password.value) throw new Error('Password and confirm password must match.');
        if (password.value.length > 25 || password.value.length > 128) throw new Error('Invalid username or password.');
        if (!id) throw new Error('There was an unexpected error. Please refresh the page.');
        throw new Error();
    }
    catch (error) {
        if (error.message) window.showError(error, false, false, undefined, undefined, false, '#auth-error');
        else {
            window.toggleFullScreen();
            window.toggleLoading('Processing..', true);
            submit.disabled = true;
            try {
                let url = new URL('https://back.teamblitz.workers.dev/api/delete-car');
                if (type === 'wheel') {
                    url = new URL('https://back.teamblitz.workers.dev/api/delete-wheel');
                    url.search = new URLSearchParams({ wheelid: id });
                }
                else if (type === 'car') {
                    url.search = new URLSearchParams({ carid: id });
                }
                const response = await fetch(url, {
                    method: 'POST',
                    body: JSON.stringify({ username: window.username, password: password.value, captcha: captchaToken }),
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });

                if (!response.ok) {
                    window.toggleFullScreen();
                    window.toggleLoading('', false);
                    await window.showError(undefined, response, false, 'https://teamblitz.pages.dev/portal/login', 401, false, '#auth-error');
                }
                else {
                    window.toggleFullScreen();
                    window.toggleLoading('', false);
                    window.showError('Successfully deleted design!', false, false, false, false, true, '#auth-error');
                    setTimeout(() => {
                        window.hidePopup();
                        const tableValues = document.querySelectorAll(`.${document.querySelector('.delete').classList.values()[2]}`);
                        for (let i of tableValues) {
                            if (i.classList.contains('popup')) continue;
                            i.remove();
                        }
                    }, 1000);
                }
            }
            catch (error) {
                window.toggleLoading('', false);
                console.error(error);
                window.showError(error, false, false, undefined, undefined, false, '#main-error');
                submit.disabled = false;
            }
        }
    }
});

const customisation = document.querySelector('#carwheel-form');

customisation.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.hideError('#custom-error');
    const selected = document.querySelector('input[name="dashboard"]:checked');
    if (selected) {
        try {
            localStorage.setItem('dashboard', selected.value);
            window.showError('Updated successfully', false, false, false, false, true, '#custom-error');
        }
        catch (error) {
            window.showError(error, false, false, false, false, false, '#custom-error');
        }
    }
    else {
        document.querySelector('#custom-error').innerText = 'Select an option before pressing submit.';
        document.querySelector('#custom-error').style.display = 'block';
    }
});