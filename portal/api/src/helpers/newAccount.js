/* global process */
const crypto = require('node:crypto');
const readline = require('node:readline');
const iterations = 100000;
const digest = 'sha512';

const convert = (buffer) => {
    return Array.from(new Uint8Array(buffer)).map(x => x.toString(16).padStart(2, '0')).join('');
};

// account setup tool
const input = (y) => {
    return new Promise(function(resolve) {
        const thing = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        thing.question(`Enter ${y}: `, x => {
            resolve(x);
            thing.close();
        });
    });
};
const setup = async () => {
    console.log('Set up a new user account.');
    const uuid = convert(crypto.randomBytes(16));
    const username = await input('username');

    const password = await input('password');
    const salty = crypto.randomBytes(16);
    const derivedKey = crypto.pbkdf2Sync(password, salty, iterations, 64, digest);

    return {
        userID: uuid,
        username,
        passwordHash: convert(derivedKey),
        passwordSalt: convert(salty),
        lastLogin: new Date().toISOString(),
        active: 1,
        iterations: 0
    };
};

const a = async () => {
    console.log(await setup());
};

a().catch(error => {
    console.error(error);
    process.exitCode = 1;
});