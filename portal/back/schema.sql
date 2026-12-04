DROP TABLE IF EXISTS sessiontokens;
DROP TABLE IF EXISTS cars;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS ipbans;

CREATE TABLE IF NOT EXISTS users (
    userid TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    last_login TEXT,
    active INTEGER NOT NULL,
    iterations INTEGER,
    wheel_iterations INTEGER,
    force_password_change INTEGER NOT NULL,
    scrutineers INTEGER,
    permissions TEXT
);
CREATE TABLE IF NOT EXISTS cars (
    creatorid TEXT NOT NULL,
    scrutineerid TEXT NOT NULL,
    carid TEXT PRIMARY KEY,
    derived_carid TEXT,
    car_name TEXT NOT NULL,
    iteration INTEGER UNIQUE NOT NULL,
    date_created TEXT NOT NULL,
    frontal_area REAL NOT NULL,
    drag_coefficient REAL NOT NULL,
    drag_force REAL NOT NULL,
    changelog TEXT NOT NULL,
    additional_notes TEXT,
    FOREIGN KEY(derived_carid) REFERENCES cars(carid),
    FOREIGN KEY(creatorid) REFERENCES users(userid),
    FOREIGN KEY(scrutineerid) REFERENCES users(userid),
    legal INTEGER
);
CREATE TABLE IF NOT EXISTS wheels (
    wheelid TEXT NOT NULL PRIMARY KEY,
    wheel_name TEXT NOT NULL,
    creatorid TEXT NOT NULL,
    factor_of_safety REAL NOT NULL,
    moment_of_inertia REAL NOT NULL,
    iteration INTEGER UNIQUE NOT NULL,
    features TEXT NOT NULL,
    additional_notes TEXT,
    date_created TEXT NOT NULL,
    FOREIGN KEY(creatorid) REFERENCES users(userid)
);
CREATE TABLE IF NOT EXISTS ipbans (
    ip TEXT PRIMARY KEY,
    date_banned TEXT
);
CREATE TABLE IF NOT EXISTS sessiontokens (
    token_id TEXT PRIMARY KEY,
    session_token_hash TEXT,
    userid TEXT NOT NULL,
    expiration_date TEXT NOT NULL,
    browser TEXT NOT NULL,
    ip TEXT NOT NULL,
    geolocation TEXT NOT NULL,
    last_accessed TEXT NOT NULL,
    FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE
);