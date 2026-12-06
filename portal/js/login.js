/* global grecaptcha */
const form = document.querySelector('form');

form.addEventListener('submit', async (e) => {
    window.hideError('#main-error');
    e.preventDefault();

    const username = document.querySelector('#username');
    const password = document.querySelector('#password');
    const rememberMe = document.querySelector('#forever').checked;
    const submit = document.querySelector('#submit');
    const captchaToken = grecaptcha.enterprise.getResponse();

    try {
        if (!captchaToken) throw new Error('Please verify that you are a human.');
        if (!username.value || !password.value) throw new Error('You must provide both a username and password.');
        if (username.value.length > 25 || password.value.length > 128 || username.value.length < 3 || password.value.length < 10) throw new Error('Invalid username or password.');
        throw new Error();
    }
    catch (error) {
        if (error.message) window.showError(error, false, false, undefined, undefined, false, '#main-error');
        else {
            submit.disabled = true;
            try {
                const response = await fetch('https://back.teamblitz.workers.dev/api/auth', {
                    method: 'POST',
                    body: JSON.stringify({ username: username.value, password: password.value, rememberMe: rememberMe, captcha: captchaToken }),
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include'
                });

                if (response.ok) {
                    await window.showError('Logging in..', false, true, 'https://teamblitz.pages.dev/portal/', 200, true, '#main-error');
                    setTimeout(() => {
                        window.location.replace('https://teamblitz.pages.dev/portal/');
                    }, 1000);
                }
                else {
                    await window.showError(undefined, response, false, undefined, undefined, false, '#main-error');
                    submit.disabled = false;
                }
            }
            catch (error) {
                console.error(error);
                window.showError(error.message, false, false, undefined, undefined, false, '#main-error');
                submit.disabled = false;
            }
        }
    }
});

window.goAway = () => {
    const box = document.querySelector('#cookie-notice-box');
    box.className = 'slidAway';
    localStorage.setItem('cookies', 'agreed');
};

document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('redirect') === 'true') window.showError('Please log in again.', false, false, undefined, undefined, false, '#main-error');
    const cookies = localStorage.getItem('cookies');
    if (cookies === 'agreed') document.querySelector('#cookie-notice-box').style.display = 'none';

    const theme = localStorage.getItem('theme');
    if (theme === 'light') document.querySelector('#sign-in-with-microsoft img').src = './imgs/ms-symbollockup_signin_light.svg';
    else document.querySelector('#sign-in-with-microsoft img').src = './imgs/ms-symbollockup_signin_dark.svg';
});