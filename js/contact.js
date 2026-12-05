const format = () => {
    const embed = document.querySelector("embed");
    const company = document.querySelector("#company");
    const textarea = document.querySelector("textarea");

    if (embed && window.innerWidth >= 1000) embed.style.width = `${embed.offsetHeight * 0.96}px`;
    else if (embed) embed.style.width = "100%";

    if (!company || !textarea) return;

    if (window.innerWidth >= 1000) {
        const companyWidth = company.offsetWidth;
        textarea.style.width = `${companyWidth}px`;
        document.querySelector("#submit").style.width = `${companyWidth}px`;
        document.querySelector("#first-name").style.width = `calc(${companyWidth / 2}px - 1.75vh)`;
        document.querySelector("#last-name").style.width = `calc(${companyWidth / 2}px - 1.75vh)`;
        textarea.style.minHeight = `${companyWidth * 0.25}px`;
    }
    else {
        document.querySelector("#email").removeAttribute("size");
        company.removeAttribute("size");
        textarea.style.minHeight = `${company.offsetWidth * 0.5}px`;
    }
}

window.addEventListener('load', format);
window.addEventListener('resize', format);

const form = document.querySelector("#contact-form");

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    document.querySelector('#overall').style.display = 'none';
    const inputs = {};
    for (let i of ['first-name', 'last-name', 'email', 'company', 'message']) {
        inputs[i] = document.querySelector(`#${i}`);
    }

    const captchaToken = grecaptcha.enterprise.getResponse();

    try {
        if (!captchaToken) throw new Error('Please prove that you are a human.');
        for (let [key, value] of Object.entries(inputs)) {
            if (!value.value) throw new Error('You must fill in all fields.');
            if (key === 'first-name' || key === 'last-name' || key === 'company') {
                if (value.value.trim().length > 40 || value.value.trim().length < 3) throw new Error(`Please ensure that ${key.split('-').map(a => a[0].toUpperCase() + a.slice(1)).join(' ')} is between 3 and 40 characters long.`);
            }
            if (key === 'first-name' || key === 'last-name') {
                if (!/^[\p{L} '’-]+$/u.test(value.value.trim())) throw new Error(`Please ensure that ${key.split('-').map(a => a[0].toUpperCase() + a.slice(1)).join(' ')} does not contain any numbers or symbols.`);
            }
            if (key === 'email') {
                if (value.value.trim().length > 254 || value.value.trim().length < 3 || !value.value.includes('@') || !value.value.includes('.')) throw new Error('Please enter a valid email address.');
                if (value.value.split('@')[0].length > 64 || !value.value.split('@')[1].includes('.') || (value.value.split('@')[1].split('.').length - 1) !== 1) throw new Error('Please enter a valid email address.');
            }
            if (key === 'message') {
                if (value.value.trim().length > 3000 || value.value.trim().length < 3) throw new Error(`Please ensure that your message is between 3 and 3000 characters long.`); 
            }
        }
    }
    catch (error) {
        document.querySelector('#overall').innerText = error.message;
        document.querySelector('#overall').style.display = 'block';
        throw new Error();
    }

    const submit = document.querySelector('#submit');
    submit.disabled = true;
    
    try {
        const url = new URL('https://back.teamblitz.pages.dev/api/contact');
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: {
                firstName: inputs['first-name'].value.trim(),
                lastName: inputs['last-name'].value.trim(),
                email: inputs['email'].value.trim(),
                company: inputs['company'].value.trim(),
                message: inputs['message'].value.trim(),
                captcha: captchaToken
            }
        });

        if (response.ok) {
            document.querySelector('#overall').classList.add('success');
            document.querySelector('#overall').innerText = 'Message sent successfully.';
            document.querySelector('#overall').style.display = 'block';
        }
        else {
            let text;
            try {
                if (response.headers.get('Content-Type') === null) throw new Error('No Content-Type header');
                if (!response.headers.get('Content-Type').startsWith('application/json')) throw new Error('Content-Type header mismatch');
                if (Number(response.headers.get('Content-Length')) > 25000000) throw new Error('Content-Length header exceeds 25MB');
                text = await response.json();
                if (text === null) throw new Error('.json() returned null');
                if (typeof text !== 'object') throw new Error(".json() didn't return an object");
                if (Array.isArray(text)) throw new Error('.json() returned an object');
                if (!Object.hasOwn(text, 'message')) throw new Error('.json() does not have the message property');
                if (!text.message) throw new Error('Message property is falsy');
                if (typeof text.message !== 'string') throw new Error('Message property is not a string')
                if (text.message.length === 0) throw new Error('Message property is an empty string');
                if (text.message.length > 100) throw new Error('Message property exceeds 100 characters');
            }
            catch (error) {
                throw new Error(`JSON parsing failed: ${error.message}`);
            }
            throw new Error(`${response.status}: ${text}`);
        }
    }
    catch (error) {
        console.error(error);
        document.querySelector('#overall').innerText = 'There was an unexpected error. Please try again.';
        document.querySelector('#overall').style.display = 'block';
        submit.disabled = false;
    }
});