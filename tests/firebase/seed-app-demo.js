// Seeds the LOCAL Firebase emulators with a few people and weddings so the
// app can be tried end to end (see README.md). Refuses to run unless both
// emulators are set, so it can never write to the live project.
//
// Maya is wedding party at Priya & Arjun's, a guest at Lena & Tom's, and the
// couple of her own wedding. Rio is the DJ (vendor) at Priya & Arjun's.
// Everyone's password is secret123.
//
//   node seed-app-demo.js            seed (backend must be running on :4000)
//   node seed-app-demo.js check      print the chats, to check what the app sent

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Refusing to run: set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST to the local emulators.');
  process.exit(1);
}

const admin = require('../../backend/node_modules/firebase-admin');
const db = require('../../backend/firebase/firebase');

const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000';
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;

async function token(email) {
  const res = await fetch(`${AUTH}/accounts:signInWithPassword?key=local`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }),
  });
  return (await res.json()).idToken;
}

async function api(email, path, body) {
  const res = await fetch(`${BACKEND}/api/members${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token(email)}` },
    body: JSON.stringify(body || {}),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${json.error}`);
  return json;
}

async function seed() {
  const people = [
    ['priya', 'priya@example.test', 'Priya'],
    ['lena', 'lena@example.test', 'Lena'],
    ['maya', 'maya@example.test', 'Maya'],
    ['rio', 'rio@example.test', 'Rio'],
  ];
  for (const [uid, email, name] of people) {
    await admin.auth().createUser({ uid, email, password: 'secret123', displayName: name, emailVerified: true })
      .catch((e) => { if (e.code !== 'auth/uid-already-exists') throw e; });
    await db.doc(`users/${uid}`).set({ name, email });
  }
  const wedding = (bride, groom, slug, date) => ({
    brideName: bride, groomName: groom, websiteSlug: slug, weddingDate: date,
    appName: `${bride} & ${groom}`, isPublished: true, enableStory: false, enableItinerary: false,
  });
  await db.doc('weddingApps/priya').set(wedding('Priya', 'Arjun', 'priya-arjun', '2027-05-01T16:00:00'));
  await db.doc('weddingApps/lena').set(wedding('Lena', 'Tom', 'lena-tom', '2027-03-06T15:00:00'));
  await db.doc('weddingApps/maya').set(wedding('Maya', 'Noor', 'maya-noor', '2027-09-12T17:00:00'));

  const invite = async (owner, role, extra = {}) =>
    (await api(`${owner}@example.test`, `/${owner}/invites`, { role, ...extra })).invite.code;
  await api('maya@example.test', '/join', { code: await invite('priya', 'wedding_party', { name: 'Maya' }) });
  await api('maya@example.test', '/join', { code: await invite('lena', 'guest', { name: 'Maya' }) });
  await api('rio@example.test', '/join', { code: await invite('priya', 'vendor', { name: 'Rio', vendorCategory: 'DJ' }) });
  // What the app calls on sign-in; lists Maya's own wedding too.
  await fetch(`${BACKEND}/api/members/me`, { headers: { Authorization: `Bearer ${await token('maya@example.test')}` } });
  console.log('Seeded: log in as maya@example.test, rio@example.test or priya@example.test (password secret123).');
}

async function check() {
  for (const w of ['priya', 'lena', 'maya']) {
    const chats = await db.collection(`weddingApps/${w}/chats`).get();
    for (const c of chats.docs) {
      const msgs = await c.ref.collection('messages').orderBy('createdAt').get();
      msgs.docs.forEach((m) => console.log(`${w}/${c.id}: ${m.data().senderName}: ${m.data().text}`));
    }
  }
}

(process.argv[2] === 'check' ? check() : seed()).then(() => process.exit(0), (e) => {
  console.error(e);
  process.exit(1);
});
