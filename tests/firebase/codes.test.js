// Wedding codes (from the website) and invitation codes, end to end through
// /api/codes and /api/members/join: a code the website saves, any length,
// works for guests in the app, and 8-character invitation codes still work.
// Rules: backend/lib/codes.js. Runs against the local emulators only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const backend = (m) => require(`../../backend/node_modules/${m}`);
const express = backend('express');
const admin = backend('firebase-admin');
const db = require('../../backend/firebase/firebase');
const membersRoute = require('../../backend/routes/members');
const codesRoute = require('../../backend/routes/codes');
const weddingRoute = require('../../backend/routes/wedding');

let server;
let base;
const tokens = {};

const LONG = 'ava-and-noah-lakeside-garden-wedding-under-the-pines-2099';
const VERY_LONG = `${'forever-'.repeat(40)}ava-noah`; // 328 characters

async function signUp(uid, name) {
  const email = `${uid}@example.test`;
  await admin.auth().createUser({ uid, email, password: 'secret123', displayName: name, emailVerified: true });
  await db.collection('users').doc(uid).set({ name, email });
  const res = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }),
  });
  tokens[uid] = (await res.json()).idToken;
}

async function call(uid, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(uid ? { Authorization: `Bearer ${tokens[uid]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

const join = (who, code) => call(who, 'POST', '/api/members/join', { code });
const resolve = (code) => call(null, 'GET', `/api/codes/${encodeURIComponent(code)}`);

before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'run with npm test (emulators only)');
  const app = express();
  app.use(express.json());
  app.use('/api/members', membersRoute);
  app.use('/api/codes', codesRoute);
  app.use('/api/wedding', weddingRoute);
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  for (const [uid, name] of [['cAva', 'Ava'], ['cMia', 'Mia'], ['cOld', 'Old'], ['cDraft', 'Draft'], ['gRavi', 'Ravi'], ['gJo', 'Jo']]) {
    await signUp(uid, name);
  }
  await db.doc('weddingApps/cAva').set({ brideName: 'Ava Lindqvist', groomName: 'Noah Okafor', websiteSlug: LONG, isPublished: true, weddingDate: '2099-06-12', weddingLocation: 'Lake Tahoe' });
  await db.doc('weddingApps/cMia').set({ brideName: 'Mia', groomName: 'Leo', websiteSlug: VERY_LONG, isPublished: true });
  await db.doc('weddingApps/cOld').set({ brideName: "Zoë O'Brien", groomName: 'Raj', websiteSlug: "zoë-o'brien-raj-2027-06", formCompleted: true });
  await db.doc('weddingApps/cDraft').set({ brideName: 'Dee', groomName: 'Max', websiteSlug: 'dee-and-max', isPublished: false });
});

after(() => server && server.close());

test('a long wedding code from the website opens the wedding', async () => {
  const r = await resolve(LONG);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { kind: 'wedding', code: LONG, coupleName: 'Ava Lindqvist & Noah Okafor' });
  // Typed loosely, as a guest might.
  assert.equal((await resolve(`  ${LONG.toUpperCase()} `)).body.code, LONG);
  assert.equal((await resolve(VERY_LONG)).body.code, VERY_LONG);
  // The public site reads it with the same rules.
  assert.equal((await call(null, 'GET', `/api/wedding/${encodeURIComponent(LONG.toUpperCase())}`)).body.id, 'cAva');
});

test('older name-based codes still open', async () => {
  const r = await resolve("Zoë O'Brien Raj 2027 06".replace(/ (\d)/g, '-$1'));
  assert.equal(r.status, 200);
  assert.equal(r.body.code, "zoë-o'brien-raj-2027-06");
});

test('unpublished and unknown weddings are not found', async () => {
  assert.equal((await resolve('dee-and-max')).status, 404);
  assert.equal((await resolve('no-such-wedding')).status, 404);
});

test('an invitation code is recognised as one', async () => {
  const r = await resolve('abcd-efgh');
  assert.deepEqual(r.body, { kind: 'invite', code: 'ABCDEFGH' });
});

test('a guest joins with a long wedding code', async () => {
  const r = await join('gRavi', LONG);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.wedding.weddingId, 'cAva');
  assert.equal(r.body.wedding.role, 'guest');
  assert.equal(r.body.wedding.websiteSlug, LONG);
  const member = (await db.doc('weddingApps/cAva/members/gRavi').get()).data();
  assert.equal(member.role, 'guest');
  assert.equal(member.weddingCode, LONG);
  assert.equal((await db.doc('users/gRavi/weddings/cAva').get()).data().role, 'guest');
  // Again: still a guest, nothing doubled.
  assert.equal((await join('gRavi', LONG)).body.wedding.role, 'guest');
  // A 328-character code works too.
  assert.equal((await join('gRavi', VERY_LONG)).body.wedding.weddingId, 'cMia');
});

test('joining with a wedding code keeps a role someone already has', async () => {
  const inv = await call('cAva', 'POST', '/api/members/cAva/invites', { role: 'wedding_party', name: 'Jo' });
  assert.equal((await join('gJo', inv.body.invite.code)).body.wedding.role, 'wedding_party');
  assert.equal((await join('gJo', LONG)).body.wedding.role, 'wedding_party');
});

test('wedding code joins that must fail', async () => {
  assert.equal((await join('gRavi', 'dee-and-max')).status, 404); // not published
  assert.equal((await join('gRavi', 'no-such-wedding')).status, 404);
  assert.equal((await join('cAva', LONG)).status, 409); // their own wedding
  assert.equal((await join('gRavi', '   ')).status, 400);
});

test('8-character invitation codes work as before', async () => {
  const inv = await call('cMia', 'POST', '/api/members/cMia/invites', { role: 'vendor', name: 'Jo', vendorCategory: 'DJ' });
  assert.match(inv.body.invite.code, /^[A-HJ-NP-Z2-9]{8}$/);
  const c = inv.body.invite.code;
  const r = await join('gJo', `${c.slice(0, 4).toLowerCase()}-${c.slice(4)}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.wedding.role, 'vendor');
  assert.equal((await join('gRavi', c)).status, 410); // single use
  // An invitation-shaped code that was never made isn't a wedding either.
  assert.equal((await join('gRavi', 'ABCD-EFGH')).status, 404);
});

test('checking a wedding code before saving', async () => {
  const free = await call(null, 'POST', '/api/codes/check', { code: VERY_LONG.replace('ava', 'eve'), weddingId: 'cOld' });
  assert.deepEqual(free.body, { code: VERY_LONG.replace('ava', 'eve'), valid: true, available: true });
  assert.equal((await call(null, 'POST', '/api/codes/check', { code: LONG, weddingId: 'cOld' })).body.available, false);
  assert.equal((await call(null, 'POST', '/api/codes/check', { code: LONG, weddingId: 'cAva' })).body.available, true);
  const loose = (await call(null, 'POST', '/api/codes/check', { code: 'Eve and Sam!', weddingId: 'cOld' })).body;
  assert.equal(loose.code, 'eve-and-sam');
  assert.equal(loose.valid, false); // not as the site would save it
  // An older wedding can keep (and save) its name-based code.
  assert.equal((await call(null, 'POST', '/api/codes/check', { code: "zoë-o'brien-raj-2027-06", weddingId: 'cOld' })).body.available, true);
  assert.equal((await call(null, 'POST', '/api/codes/check', { code: "zoë-o'brien-raj-2027-06", weddingId: 'cAva' })).body.available, false);
});

const search = (q) => call(null, 'GET', `/api/codes/search?${new URLSearchParams(q)}`);

test('name search: partial names, any case, the wedding month', async () => {
  await db.doc('weddingApps/sAvaDraft').set({ brideName: 'Ava Draft', groomName: 'Noah', websiteSlug: 'ava-draft', isPublished: false, weddingDate: '2099-06-20' });
  await db.doc('weddingApps/sAvaJuly').set({ brideName: 'Ava Other', groomName: 'Leo', websiteSlug: 'ava-july', isPublished: true, weddingDate: '2099-07-01' });

  let r = await search({ bride: 'ava', groom: 'OKA', year: '2099', month: '6' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    results: [{ code: LONG, coupleName: 'Ava Lindqvist & Noah Okafor', weddingDate: '2099-06-12', location: 'Lake Tahoe' }],
    tooBroad: false,
  });
  // Either name in either box; one name is enough.
  assert.equal((await search({ bride: 'noah', groom: '', year: '2099', month: '06' })).body.results[0].code, LONG);
  // Unpublished and other months stay out.
  const codesFound = (await search({ bride: 'ava', groom: '', year: '2099', month: '6' })).body.results.map((x) => x.code);
  assert.deepEqual(codesFound, [LONG]);
  assert.equal((await search({ bride: 'nobody', groom: '', year: '2099', month: '6' })).body.results.length, 0);
  assert.equal((await search({ bride: 'a', groom: '', year: '2099', month: '6' })).body.results.length, 0);
});

test('name search: older name-based code is still found', async () => {
  await db.doc('weddingApps/sLegacy').set({ brideName: 'Ann Lee', groomName: 'Ben Cho', websiteSlug: 'ann-lee-ben-cho-2027-06', formCompleted: true });
  const r = await search({ bride: 'Ann Lee', groom: 'Ben Cho', year: '2027', month: '6' });
  assert.deepEqual(r.body.results.map((x) => x.code), ['ann-lee-ben-cho-2027-06']);
});
