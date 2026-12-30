// Who can upload and read wedding photos under storage.rules. The rules look
// up the person's role in Firestore, so this needs the Firestore and Storage
// emulators together (npm test starts both). Local emulators only.
const { test, before, after } = require('node:test');
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, setLogLevel } = require('firebase/firestore');
const { ref, uploadString, getBytes } = require('firebase/storage');

setLogLevel('silent');

const W = 'couple1';
let env;

before(async () => {
  const [fHost, fPort] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  const [sHost, sPort] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-weddesigner',
    firestore: { host: fHost, port: Number(fPort), rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') },
    storage: { host: sHost, port: Number(sPort), rules: fs.readFileSync(path.join(__dirname, '../../storage.rules'), 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `weddingApps/${W}`), { brideName: 'Priya' });
    await setDoc(doc(db, `weddingApps/${W}/members/partner`), { role: 'couple', displayName: 'Arjun' });
    await setDoc(doc(db, `weddingApps/${W}/members/maid`), { role: 'wedding_party', displayName: 'Maya' });
    await setDoc(doc(db, `weddingApps/${W}/members/dj`), { role: 'vendor', displayName: 'DJ Sam' });
  });
});

after(async () => { await env.cleanup(); });

const photo = (uid, name) => ref(env.authenticatedContext(uid).storage(), `weddingApps/${W}/${name}`);

test('the couple and their creators/admins upload and read wedding photos', async () => {
  await assertSucceeds(uploadString(photo(W, 'owner.jpg'), 'img'));
  await assertSucceeds(uploadString(photo('partner', 'partner.jpg'), 'img'));
  await assertSucceeds(getBytes(photo('partner', 'owner.jpg')));
});

test('wedding party, vendors, strangers and signed-out visitors cannot', async () => {
  for (const uid of ['maid', 'dj', 'stranger']) {
    await assertFails(uploadString(photo(uid, `${uid}.jpg`), 'img'));
    await assertFails(getBytes(photo(uid, 'owner.jpg')));
  }
  await assertFails(uploadString(ref(env.unauthenticatedContext().storage(), `weddingApps/${W}/anon.jpg`), 'img'));
});
