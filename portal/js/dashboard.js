/* global grecaptcha */

const form = document.querySelector('#car-info');

window.unfurl = async (iteration, type) => {
    const details = document.querySelector(`.${type}${iteration}`);
    const button = details.parentNode.querySelector('.buttons .button button');
    const expanded = !details.classList.toggle('hidden');
    const icon = button.querySelector('i');

    button.lastChild.textContent = expanded ? ' See fewer details' : ' See more details';
    icon.className = expanded ? 'fa-solid fa-caret-up' : 'fa-solid fa-caret-down';
};

window.fetchSelects = async () => {
    try {
        const response = await fetch('https://back.teamblitz.workers.dev/api/all-cars', {
            method: 'GET',
            credentials: 'include'
        });

        if (response.ok) {
            const data = await window.parseJSON(response, ['message', 'cars']);
            const select = document.querySelector('#derived-car');
            for (let i of data.cars) {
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

window.showPopup = () => document.querySelector('.popup-shroud').classList.toggle('popup-open');

document.addEventListener('DOMContentLoaded', async () => {
    let setting = localStorage.getItem('dashboard');
    if (!setting) {
        setting = 'both';
        localStorage.setItem('dashboard', 'both');
    }

    const carModel = document.querySelector('#car-model');
    const iso = document.querySelector('#iso');
    const planes = document.querySelector('#planes');
    const preview = document.querySelector('#preview');

    if (setting === 'cars' || setting === 'both') await window.processFullCar(0);
    if (setting === 'wheels' || setting === 'both') await window.processFullWheel(0);

    await window.fetchSelects();

    document.querySelector('#development-container').style.display = 'block';
    document.getElementById('upload').style.display = 'inline-block';
    document.getElementById('title').innerText = 'Latest Designs';
    document.getElementById('loadMore').innerHTML = '<button onclick="loadMore(\'cars\')" id="car-button"><i class="fa-solid fa-chevron-down"></i> Load more cars</button><button id="wheel-button" onclick="loadMore(\'wheels\')"><i class="fa-solid fa-chevron-down"></i> Load more wheels</button>';
    document.getElementById('loadMore').style.display = 'flex';

    document.querySelectorAll('.model-viewer').forEach(x => x.style.height = '100%');
    document.querySelectorAll('.model-viewer').forEach(x => x.style.height = `${document.querySelector('.model-viewer').offsetHeight}px`);
    if (window.innerWidth < 1000) document.querySelectorAll('.model-viewer').forEach(x => x.style.height = '50vh');

    document.querySelector('#drag-coefficient').addEventListener('input', () => document.querySelector('#drag-calc').innerText = `Based on your values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag-coefficient').value, document.querySelector('#frontal-area').value)}N`);
    document.querySelector('#frontal-area').addEventListener('input', () => document.querySelector('#drag-calc').innerText = `Based on your values, we have calculated drag to be ${window.calcDrag(document.querySelector('#drag-coefficient').value, document.querySelector('#frontal-area').value)}N`);
    form.addEventListener('change', () => {
        const currentValue = form.elements['scrutineerer'].value;
        if (currentValue !== 'chen' && currentValue) document.querySelector('#funny').style.display = 'inline';
        else document.querySelector('#funny').style.display = 'none';
    });

    for (let [key, value] of Object.entries({ carModel: carModel, iso: iso, planes: planes, preview: preview })) {
        value.addEventListener('change', () => {
            if (value.files.length !== 0) {
                document.getElementById(`${key}-button`).innerText = `${key} File selected: ${value.files[0].name}, ${window.bytesToNormal(value.files[0].size)}`;
                if (key !== 'preview' && key !== 'carModel') {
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
            }
        });
    }

    window.hideError('#metadata-error');

    if (window.name) {
        document.querySelector('#greeting').innerText = `Hello, ${window.name}`;
        document.querySelector('#logged-username').innerText = `Logged in as ${window.username}`;
    }
});

form.addEventListener('submit', async (e) => {
    window.hideError('#metadata-error');
    e.preventDefault();

    const carName = document.querySelector('#name').value?.trim();
    const dateCreated = new Date(document.querySelector('#date').value);
    const scrutineerer = document.querySelector('input[name="scrutineerer"]:checked')?.value;
    const legality = document.querySelector('input[name="legality"]:checked')?.value;
    const derivedCar = document.querySelector('#derived-car').value;
    const changelog = document.querySelector('#changelog').value?.trim();
    const addDetails = document.querySelector('#add-notes').value?.trim();
    const frontalArea = document.querySelector('#frontal-area').valueAsNumber;
    const dragCoefficient = document.querySelector('#drag-coefficient').valueAsNumber;
    const carModel = document.querySelector('#car-model').files[0];
    const iso = document.querySelector('#iso').files[0];
    const planes = document.querySelector('#planes').files[0];
    const preview = document.querySelector('#preview').files[0];
    const submit = document.querySelector('#submit');
    const captchaToken = grecaptcha.enterprise.getResponse(0);

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        
        for (let i of [carName, dateCreated, scrutineerer, legality, derivedCar, changelog, frontalArea, dragCoefficient, carModel, iso, planes, preview]) {
            if (!i || i === '' || i === null) throw new Error('Please fill in all required fields. ');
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
        if (carModel.name.split('.')[1].toLowerCase() !== 'f3d' && carModel.name.split('.')[1].toLowerCase() !== 'f3z') throw new Error('Please ensure your car model file is either a .f3z or a .f3d file.');
        if (carModel.size > 100000000) throw new Error('Please ensure your car model file does not exceed 100MB.');
        if (iso.name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your iso surfaces file is a .png file.');
        if (iso.size > 5000000) throw new Error('Please ensure your iso surfaces file does not exceed 5MB.');
        if (planes.name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your planes file is a .png file.');
        if (planes.size > 5000000) throw new Error('Please ensure your planes file does not exceed 5MB.');
        if (preview.name.split('.')[1].toLowerCase() !== 'png' && preview.name.split('.')[1].toLowerCase() !== 'glb') throw new Error('Please ensure your car preview file is either a .png or a .glb file.');
        if (preview.size > 100000000) throw new Error('Please ensure your car preview file does not exceed 100MB.');
        if (!/^-?\d+$/.test(derivedCar)) throw new Error('There was an unexpected error. Please refresh the page.');
    }
    catch (error) {
        await window.showError(error.message, false, false, undefined, undefined, false, '#metadata-error');
        throw new Error('', { cause: error });
    }

    submit.disabled = true;
    await window.showError('Uploading data..', false, false, false, false, true, '#main-error');

    try {
        await window.toggleFullScreen();
        window.toggleLoading('Uploading data..', true);
        await window.upload('fullworks', {
            metadata: {
                carName: carName,
                dateCreated: dateCreated.toISOString(),
                frontalArea: frontalArea,
                dragCoefficient: dragCoefficient,
                scrutineerer: scrutineerer.toLowerCase(),
                derivedCar: Number(derivedCar),
                changelog: changelog,
                addDetails: addDetails,
                captcha: captchaToken,
                legal: legality
            },
            carModel: carModel,
            iso: iso,
            planes: planes,
            preview: preview
        }, { carModel: carModel.name.split('.')[1].toLowerCase(), preview: preview.name.split('.')[1].toLowerCase() });

        await window.showError('Upload successful!', false, false, false, false, true, '#main-error');
        setTimeout(() => {
            window.location.replace('https://teamblitz.pages.dev/portal/');
        }, 1000);
    }
    catch (error) {
        submit.disabled = false;
        window.toggleFullScreen();
        window.toggleLoading('', false);
        await window.showError(error.message, false, false, undefined, undefined, false, '#main-error');
    }
});

document.querySelectorAll('input[name="designType"]').forEach(a => {
    a.addEventListener('change', () => {
        if (document.querySelector('input[name="designType"]:checked')) {
            if (document.querySelector('input[name="designType"]:checked').value === 'wheel') {
                document.querySelector('#car-info').style.display = 'none';
                document.querySelector('#wheel-info').style.display = 'block';
            }
            else if (document.querySelector('input[name="designType"]:checked').value === 'car') {
                document.querySelector('#car-info').style.display = 'block';
                document.querySelector('#wheel-info').style.display = 'none';
            }
        }
    });
});

const wheelForm = document.querySelector('#wheel-info');

wheelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.hideError('#metadata-error');

    const wheelName = document.querySelector('#wheelname').value?.trim();
    const dateCreated = new Date(document.querySelector('#wheeldate').value);
    const features = document.querySelector('#features').value?.trim();
    const addDetails = document.querySelector('#wheeladd-notes').value?.trim();
    const moi = document.querySelector('#moment-of-inertia').valueAsNumber;
    const fos = document.querySelector('#factor-of-safety').valueAsNumber;
    const model = document.querySelector('#car-model').files[0];
    const preview = document.querySelector('#wheelpreview').files[0];
    const fea = document.querySelector('#fea').files[0];
    const submit = document.querySelector('#wheelsubmit');
    const captchaToken = grecaptcha.enterprise.getResponse(1);

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        
        for (let i of [wheelName, dateCreated, features, moi, fos, model, preview, fea]) {
            if (!i || i === '' || i === null) throw new Error('Please fill in all required fields. ');
        }

        const upperBound = new Date('2028-01-01');
        const lowerBound = new Date('2026-10-01');

        if (wheelName.length > 50 || (wheelName.length < 3 && wheelName.length > 0)) throw new Error('Please enter a car name between 3 and 50 characters long.');
        if (Number.isNaN(dateCreated.getTime())) throw new Error('There was an unexpected error. Please refresh the page.');
        if (dateCreated > upperBound || dateCreated < lowerBound) throw new Error('Please enter a valid date.');
        if (moi > 1000 || moi < 1) throw new Error('Please enter a valid moment of inertia.');
        if (fos > 50 || fos < 0) throw new Error('Please enter a valid factor of safety.');
        if (features.length < 10 || features.length > 1000) throw new Error('Please ensure your key features are between 10 and 1000 characters long.');  
        if (addDetails.length > 1000) throw new Error('Please ensure any additional information is less than 1000 characters long.');
        if (model.name.split('.')[1].toLowerCase() !== 'f3d' && model.name.split('.')[1].toLowerCase() !== 'f3z') throw new Error('Please ensure your wheel model file is either a .f3z or a .f3d file.');
        if (model.size > 100000000) throw new Error('Please ensure your wheel model file does not exceed 100MB.');
        if (fea.name.split('.')[1].toLowerCase() !== 'png') throw new Error('Please ensure your FEA file is a .png file.');
        if (fea.size > 5000000) throw new Error('Please ensure your FEA file does not exceed 5MB.');
        if (preview.name.split('.')[1].toLowerCase() !== 'png' && preview.name.split('.')[1].toLowerCase() !== 'glb') throw new Error('Please ensure your wheel preview file is either a .png or a .glb file.');
        if (preview.size > 100000000) throw new Error('Please ensure your wheel preview file does not exceed 100MB.');
    }
    catch (error) {
        await window.showError(error.message, false, false, undefined, undefined, false, '#metadata-error');
        throw new Error('', { cause: error });
    }

    submit.disabled = true;
    await window.showError('Uploading data..', false, false, false, false, true, '#main-error');

    try {
        await window.toggleFullScreen();
        window.toggleLoading('Uploading data..', true);
        await window.uploadWheel('fullworks', {
            metadata: {
                'wheel_name': wheelName,
                'date_created': dateCreated.toISOString(),
                'factor_of_safety': fos,
                'moment_of_inertia': moi,
                features: features,
                'additional_notes': addDetails,
                captcha: captchaToken,
            },
            model: model,
            fea: fea,
            preview: preview
        }, { model: model.name.split('.')[1].toLowerCase(), preview: preview.name.split('.')[1].toLowerCase() });

        await window.showError('Upload successful!', false, false, false, false, true, '#main-error');
        setTimeout(() => {
            window.location.replace('https://teamblitz.pages.dev/portal/');
        }, 1000);
    }
    catch (error) {
        submit.disabled = false;
        window.toggleFullScreen();
        window.toggleLoading('', false);
        await window.showError(error.message, false, false, undefined, undefined, false, '#main-error');
    }
});