window.swap = (type, arg, dom) => {
    document.querySelector(`#${type}`).querySelector(`.enabled`).classList.remove('enabled');
    dom.classList.add('enabled');
    window.switchActive(dom, dom.parentElement);
    let m = type;
    let n = arg;

    if (type === 'type') {
        document.querySelectorAll('.active')[1].classList.remove('active');
        document.querySelectorAll('.scroll-container').forEach(a => {
            if (!a.classList.contains('type')) a.classList.add('hidden');
        });
        document.querySelector(`#${arg}`).classList.add('active');
        document.querySelector(`#${arg}`).parentElement.classList.remove('hidden');

        window.switchActive(document.querySelector(`#${arg}`).querySelector('.enabled'), document.querySelector(`#${arg}`));

        m = arg;
        n = document.querySelector(`#${arg}`).querySelector('.enabled').id;
    }

    document.querySelector('.shown').classList.remove('shown');
    document.querySelector(`.${m}.${n}`).classList.add('shown');
    window.switchActive(dom, document.querySelector(`#${type}`));
};

window.switchActive = (newButton, parentDOM) => {
    const bg = parentDOM.querySelector('.active-indicator');
    bg.style.width = `${newButton.offsetWidth}px`;
    bg.style.height = `${newButton.offsetHeight}px`;
    bg.style.transform = `translate(${newButton.offsetLeft}px, ${newButton.offsetTop}px)`;
};

window.initialiseLeaderboard = (userArray) => {
    const result = {};
    for (let i of userArray) {
        document.querySelector('#people').innerHTML += `<button onclick="swap('people', '${i.name.toLowerCase().split(' ').join('')}', this)" id="${i.name.toLowerCase().split(' ').join('')}">${i.name}</button>`;
        result[i.userid] = [];
    }

    return result;
};

window.mapUsernamesToProfile = async (users) => {
    let result = {};
    for (let i of users) {
        result[i.userid] = await window.fetchProfile(i.username);
    }
    return result;
};

window.sortAndCategorise = (criteria, array, categorisedObject, categories, type) => {
    let arr = window.sortBy(array, type, criteria);
    let obj = categorisedObject;

    for (let i of arr) {
        const creator = categories[categories.findIndex(a => a.userid === i.creatorid)];
        if (i['drag_force']) {
            if (creator.lowestDrag > i['drag_force']) creator.lowestDrag = i['drag_force'];
        }
        else if (i['moment_of_inertia']) {
            if (creator.lowestMOI > i['moment_of_inertia']) creator.lowestMOI = i['moment_of_inertia'];
        }

        obj[i.creatorid].push(i);
    }

    return obj;
};

window.fetchLowestDrag = (carArray, userArray, wheelArray) => {
    const users = [];
    for (let user of userArray) {
        users.push({ ...user, lowestDrag: 10, lowestMOI: 1000 });
    }
    for (let car of carArray) {
        for (let user of users) {
            if (user.userid === car.creatorid) {
                if (user.lowestDrag > car['drag_force']) {
                    user.lowestDrag = car['drag_force'];
                }
            }
        }
    }
    for (let wheel of wheelArray) {
        for (let user of users) {
            if (user.userid === wheel.creatorid) {
                if (user.lowestMOI > wheel['moment_of_inertia']) {
                    user.lowestMOI = wheel['moment_of_inertia'];
                }
            }
        }
    }
    for (let user of users) {
        if (!user.lowestDrag || user.lowestDrag === 10) user.lowestDrag = 'N/A';
        else user.lowestDrag = `${user.lowestDrag}N`;

        if (!user.lowestMOI || user.lowestMOI === 1000) user.lowestMOI = 'N/A';
        else user.lowestMOI = `${user.lowestMOI}g/mm2`;
    }
    return users;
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

window.addEventListener('load', async () => {
    try {
        window.toggleFullScreen();
        window.toggleLoading('Fetching data...', true);
        
        const response = await fetch('https://back.teamblitz.workers.dev/api/leaderboard', {
            method: 'GET',
            credentials: 'include'
        });

        if (!response.ok) throw new Error(await window.showError(undefined, response, true, 'https://teamblitz.pages.dev/portal/login', 401, false, '#main-error'));
        else {
            let data = await window.parseJSON(response, ['cars', 'users', 'wheels']);
            if (!data) throw new Error(await window.showError('There was an unexpected error.', false, false, undefined, undefined, false, '#main-error'));

            const container = document.querySelector('#leaderboard-container');
            const pfpMapping = await window.mapUsernamesToProfile(data.users);

            let add = '<div class="people all leaderboard shown"><h2></h2><h2>Stinky person</h2><h2>Cars created</h2><h2>Cars scrutineered</h2><h2>Lowest drag achieved</h2><h2>Wheels created</h2><h2>Lowest MoI achieved</h2>';
            let increment = 1;
            data.users = window.fetchLowestDrag(data.cars, data.users, data.wheels);

            for (let i of data.users) {
                add += `<p class="number">${increment}</p><div class="person a${i.userid}"><img src="${pfpMapping[i.userid]}"><p>${i.name}</p></div><p class="cars-created a${i.userid}">${i.iterations || '0'}</p><p class="cars-scrutineered a${i.userid}">${i.scrutineers || '0'}</p><p class="lowest-drag a${i.userid}">${i.lowestDrag || 'N/A'}</p><p class="wheels-created a${i.userid}">${i['wheel_iterations']}</p><p class="lowest-moi a${i.userid}">${i.lowestMOI}</p>`;
                increment++;
            }
            container.innerHTML += `${add}</div>`;

            add = '';
            const merged = [...data.cars, ...data.wheels];
            const initialisedUserObject = window.initialiseLeaderboard(data.users);
            const userCars = window.sortAndCategorise('date_created', merged, initialisedUserObject, data.users, 'descending');
            for (let i of data.users) {
                increment = 1;
                if (userCars[i.userid].length === 0) add += `<div class="people ${i.name.toLowerCase().split(' ').join('')} leaderboard empty"><div class="error" id="empty-error">There appears to be no data. Try changing some of the filters.</div></div>`;
                add += `<div class="people ${i.name.toLowerCase().split(' ').join('')} leaderboard"><h2></h2><h2>Design</h2><h2>Date created</h2><h2>Legality</h2><h2>Frontal area</h2><h2>Drag coefficient</h2><h2>Drag</h2><h2>Moment of inertia</h2><h2>Factor of safety</h2><h2>Options</h2>`;
                for (let j of userCars[i.userid]) {
                    let legality = 'N/A';
                    if (j.legal === 0) legality = 'No';
                    else if (j.legal === 1) legality = 'Yes';

                    let className = 'car';
                    if (j.wheelid) className = 'wheel';
                    add += `<p class="number">${increment}</p><p class="name ${className} a${j.carid || j.wheelid}">${j['car_name'] || j['wheel_name']}</p><p class="date ${className} a${j.carid || j.wheelid}">${new Date(j['date_created']).toDateString()}</p><p class="legality ${className} a${j.carid || j.wheelid}">${legality}</p><p class="frontal-area ${className} a${j.carid || j.wheelid}">${j['frontal_area'] ? `${j['frontal_area']}mm²` : 'N/A'}</p><p class="cd ${className} a${j.carid || j.wheelid}">${j['drag_coefficient'] || 'N/A'}</p><p class="drag ${className} a${j.carid || j.wheelid}">${j['drag_force'] ? `${j['drag_force']}N` : 'N/A'}</p><p class="moi ${className} a${j.carid || j.wheelid}">${j['moment_of_inertia'] ? `${j['moment_of_inertia']}g/mm²` : 'N/A'}</p><p class="fos ${className} a${j.carid || j.wheelid}">${j['factor_of_safety'] || 'N/A'}</p><button class="download ${className} a${j.carid || j.wheelid}" onclick="viewMore('${j.iteration}', this)"><i class="fa-solid fa-circle-info"></i> See more info</button>`;
                    increment++;
                }
                add += '</div>';
            }
            container.innerHTML += add;

            add = '';
            for (let i of ['drag', 'frontal-area', 'cd', 'car-date']) {
                let j;
                let order = 'ascending';
                if (i === 'drag') j = 'drag_force';
                else if (i === 'frontal-area') j = 'frontal_area';
                else if (i === 'cd') j = 'drag_coefficient';
                else if (i === 'car-date') {
                    order = 'descending';
                    j = 'date_created';
                }

                data.cars = window.sortBy(data.cars, order, j);
                increment = 1;

                add += `<div class="cars ${i} leaderboard"><h2></h2><h2>Design</h2><h2>Creator</h2><h2>Scrutineer</h2><h2>Date created</h2><h2>Legality</h2><h2>Frontal area</h2><h2>Drag coefficient</h2><h2>Drag</h2><h2>Options</h2>`;
                for (let j of data.cars) {
                    let legality;
                    if (j.legal === 0) legality = 'No';
                    if (j.legal === 1) legality = 'Yes';
                    add += `<p class="number">${increment}</p><p class="name car a${j.carid}">${j['car_name']}</p><div class="creator person a${j.creatorid}"><img src="${pfpMapping[j.creatorid]}"><p>${j.creatorName}</p></div><div class="scrutineer person a${j.scrutineerid}"><img src="${pfpMapping[j.scrutineerid]}"><p>${j.scrutineerName}</p></div><p class="date car a${j.carid}">${new Date(j['date_created']).toDateString()}</p><p class="legality car a${j.carid}">${legality}</p><p class="frontal-area car a${j.carid}">${j['frontal_area']}mm²</p><p class="cd car a${j.carid}">${j['drag_coefficient']}</p><p class="drag car a${j.carid}">${j['drag_force']}N</p><button class="download car a${j.carid}" onclick="viewMore('${j.iteration}', this)"><i class="fa-solid fa-circle-info"></i> See more info</button>`;
                    increment++;
                }
                add += '</div>';
            }

            container.innerHTML += add;

            // down
            add = '';
            for (let i of ['fos', 'moi', 'wheel-date']) {
                let j;
                let order = 'ascending';
                if (i === 'fos') {
                    j = 'factor_of_safety';
                    order = 'descending';
                }
                else if (i === 'moi') j = 'moment_of_inertia';
                else if (i === 'wheel-date') {
                    order = 'descending';
                    j = 'date_created';
                }

                data.wheels = window.sortBy(data.wheels, order, j);
                increment = 1;

                add += `<div class="wheels ${i} leaderboard"><h2></h2><h2>Design</h2><h2>Creator</h2><h2>Date created</h2><h2>Factor of Safety</h2><h2>Moment of Inertia</h2><h2>Options</h2>`;
                for (let j of data.wheels) {
                    add += `<p class="number">${increment}</p><p class="name wheel a${j.wheelid}">${j['wheel_name']}</p><div class="creator person a${j.creatorid}"><img src="${pfpMapping[j.creatorid]}"><p>${j.creatorName}</p></div><p class="date wheel a${j.wheelid}">${new Date(j['date_created']).toDateString()}</p><p class="factor-of-safety wheel a${j.wheelid}">${j['factor_of_safety']}</p><p class="moi wheel a${j.wheelid}">${j['moment_of_inertia']}g/mm2</p><button class="download wheel a${j.wheelid}" onclick="viewMore('${j.iteration}', this)"><i class="fa-solid fa-circle-info"></i> See more info</button>`;
                    increment++;
                }
                add += '</div>';
            }

            container.innerHTML += add;

            document.getElementById('options').style.display = 'flex';

            if (!document.querySelector('#themesheet')) window.wait(100);

            window.switchActive(document.querySelector('#type').querySelector('button'), document.querySelector('#type'));
            window.switchActive(document.querySelector('#people').querySelector('button'), document.querySelector('#people'));
            window.switchActive(document.querySelector('#cars').querySelector('button'), document.querySelector('#cars'));
            window.switchActive(document.querySelector('#wheels').querySelector('button'), document.querySelector('#wheels'));

            window.toggleFullScreen();
            window.toggleLoading('', false);
        }
    }
    catch (error) {
        await window.toggleLoading('', false);
        await window.showError(error, false, false, undefined, undefined, false, '#main-error');
    }
});

window.hidePopup = () => {
    document.querySelector('.popup-shroud').style.display = 'none';
    document.querySelector('.view').style.display = 'none';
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
                console.log(`${data.preview.data} 52 bomboclaat pussywagon chicken nugget`);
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
            if (data.legal === 1) legal = 'Legal';
            else if (data.legal === 0) legal = 'Illegal';

            container.querySelector('#legality').innerText = legal;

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
                console.log(`${data.preview.data} 52 bomboclaat pussywagon chicken nugget bomboclat wallahi`);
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
            container.querySelector('#drag-force').innerText = `Drag: ${data['moment_of_inertia']}g/mm2`;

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