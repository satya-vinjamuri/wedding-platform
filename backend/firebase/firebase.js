const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

// Service account credentials, in order:
// 1. FIREBASE_SERVICE_ACCOUNT: the key file's JSON, as an environment
//    variable (use this on Render).
// 2. GOOGLE_APPLICATION_CREDENTIALS: a path to the key file.
// 3. firebase/serviceAccount.json, for local development only. It is
//    git-ignored: never commit a key.
function credential() {
    // Tests run against the local Firebase emulators: never use a real key
    // then, so a test can't touch live data.
    if (process.env.FIRESTORE_EMULATOR_HOST) {
        return null;
    }
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        return admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
    }
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        return admin.credential.applicationDefault();
    }
    const local = path.join(__dirname, 'serviceAccount.json');
    if (fs.existsSync(local)) {
        return admin.credential.cert(require(local));
    }
    throw new Error('No Firebase credentials: set FIREBASE_SERVICE_ACCOUNT to the service account JSON.');
}

const cred = credential();
admin.initializeApp(cred ? { credential: cred } : { projectId: process.env.GCLOUD_PROJECT || 'demo-weddesigner' });

const db = admin.firestore();

module.exports = db;
