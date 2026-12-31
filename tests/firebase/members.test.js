// The members API (backend/routes/members.js) end to end: invitations,
// joining, roles across several weddings, chats created per role, leaving and
// removal. Runs against the local Firestore and Auth emulators only.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const backend = (m) => require(`../../backend/node_modules/${m}`);
const express = backend('express');
const admin = backend('firebase-admin');
const db = require('../../backend/firebase/firebase');
const membersRoute = require('../../backend/routes/members');

let server;
let base;
const tokens = {};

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
    headers: {
      'Content-Type': 'application/json',
      ...(uid ? { Authorization: `Bearer ${tokens[uid]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

const invite = (by, wedding, body) => call(by, 'POST', `/api/members/${wedding}/invites`, body);
const join = (who, code) => call(who, 'POST', '/api/members/join', { code });
const me = (who) => call(who, 'GET', '/api/members/me');

before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'run with npm test (emulators only)');
  const app = express();
  app.use(express.json());
  app.use('/api/members', membersRoute);
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  // Two couples, and Sam, who is in both their weddings and has their own.
  for (const [uid, name] of [['priya', 'Priya'], ['lena', 'Lena'], ['sam', 'Sam'], ['dj', 'DJ Rio'], ['arjun', 'Arjun'], ['nobody', 'Nobody']]) {
    await signUp(uid, name);
  }
  await db.doc('weddingApps/priya').set({ brideName: 'Priya', groomName: 'Arjun', websiteSlug: 'priya-arjun', weddingDate: '2027-05-01' });
  await db.doc('weddingApps/lena').set({ brideName: 'Lena', groomName: 'Tom', websiteSlug: 'lena-tom', weddingDate: '2027-03-01' });
  await db.doc('weddingApps/sam').set({ brideName: 'Sam', groomName: 'Alex', websiteSlug: 'sam-alex', weddingDate: '2027-09-01' });
});

after(() => server && server.close());

test('needs a signed-in account', async () => {
  assert.equal((await call(null, 'GET', '/api/members/me')).status, 401);
});

test('one person, three weddings, three roles', async () => {
  const party = await invite('priya', 'priya', { role: 'wedding_party', name: 'Sam' });
  assert.equal(party.status, 201);
  assert.match(party.body.invite.code, /^[A-HJ-NP-Z2-9]{8}$/);
  const guest = await invite('lena', 'lena', { role: 'guest', name: 'Sam' });

  // Codes are accepted with dashes and lower case.
  const c = party.body.invite.code;
  assert.equal((await join('sam', `${c.slice(0, 4)}-${c.slice(4)}`.toLowerCase())).status, 200);
  assert.equal((await join('sam', guest.body.invite.code)).status, 200);

  const list = (await me('sam')).body.weddings;
  assert.deepEqual(list.map((w) => [w.weddingId, w.role, w.isOwner]), [
    ['sam', 'couple', true], // own wedding first
    ['lena', 'guest', false], // then by date
    ['priya', 'wedding_party', false],
  ]);
  assert.equal(list[2].coupleName, 'Priya & Arjun');

  const party2 = await db.doc('weddingApps/priya/members/sam').get();
  assert.equal(party2.data().displayName, 'Sam');
  assert.ok((await db.doc('weddingApps/priya/chats/party').get()).exists);
});

test('an invitation works once, and not for the couple\'s own wedding', async () => {
  const { body } = await invite('priya', 'priya', { role: 'guest' });
  assert.equal((await join('priya', body.invite.code)).status, 409);
  assert.equal((await join('nobody', body.invite.code)).status, 200);
  assert.equal((await join('nobody', body.invite.code)).status, 200); // same person retrying is fine
  assert.equal((await join('dj', body.invite.code)).status, 410);
  assert.equal((await join('dj', 'ZZZZZZZZ')).status, 404);
  // Any length can be a wedding code from the website (codes.test.js), so a
  // short code is looked up, not refused for its length.
  assert.equal((await join('dj', 'abc')).status, 404);
  assert.equal((await join('dj', '  ')).status, 400);
});

test('already a member: a second invitation does not change the role', async () => {
  const { body } = await invite('priya', 'priya', { role: 'vendor' });
  const res = await join('sam', body.invite.code);
  assert.equal(res.status, 409);
  assert.equal((await db.doc('weddingApps/priya/members/sam').get()).data().role, 'wedding_party');
});

test('vendors get their own thread with the couple', async () => {
  const { body } = await invite('priya', 'priya', { role: 'vendor', name: 'Rio', vendorCategory: 'DJ' });
  assert.equal((await join('dj', body.invite.code)).status, 200);
  const chat = (await db.doc('weddingApps/priya/chats/vendor_dj').get()).data();
  assert.equal(chat.type, 'vendor');
  assert.equal(chat.vendorName, 'DJ Rio');
  assert.equal(chat.vendorCategory, 'DJ');
  assert.equal(chat.active, true);
});

test('only the couple manage people', async () => {
  assert.equal((await invite('sam', 'priya', { role: 'guest' })).status, 403);   // wedding party
  assert.equal((await invite('dj', 'priya', { role: 'guest' })).status, 403);    // vendor
  assert.equal((await invite('nobody', 'lena', { role: 'guest' })).status, 403); // outsider
  assert.equal((await call('sam', 'GET', '/api/members/priya/people')).status, 403);
  assert.equal((await invite('priya', 'priya', { role: 'admin' })).status, 400);
  assert.equal((await invite('priya', 'nope', { role: 'guest' })).status, 404);
});

test('the couple see people and open invitations; can revoke one', async () => {
  const { body } = await invite('priya', 'priya', { role: 'guest', name: 'Aunt Meera' });
  let people = (await call('priya', 'GET', '/api/members/priya/people')).body;
  assert.ok(people.invites.some((i) => i.code === body.invite.code && i.name === 'Aunt Meera'));
  assert.deepEqual(people.members.map((m) => m.role), ['couple', 'wedding_party', 'guest', 'vendor']);

  assert.equal((await call('priya', 'POST', `/api/members/priya/invites/${body.invite.code}/revoke`)).status, 200);
  people = (await call('priya', 'GET', '/api/members/priya/people')).body;
  assert.ok(!people.invites.some((i) => i.code === body.invite.code));
  assert.equal((await join('lena', body.invite.code)).status, 410);
});

test('a second couple account: can manage people, but not add or remove the couple', async () => {
  const { body } = await invite('priya', 'priya', { role: 'couple', name: 'Arjun' });
  assert.equal((await join('arjun', body.invite.code)).status, 200);
  assert.equal((await invite('arjun', 'priya', { role: 'guest' })).status, 201);
  assert.equal((await invite('arjun', 'priya', { role: 'couple' })).status, 403);
  assert.equal((await call('arjun', 'POST', '/api/members/priya/members/priya/remove')).status, 400);
  assert.equal((await call('priya', 'POST', '/api/members/priya/members/priya/role', { role: 'guest' })).status, 400);
});

test('changing a role moves chats with it', async () => {
  // Vendor becomes wedding party: their vendor thread is retired.
  let res = await call('priya', 'POST', '/api/members/priya/members/dj/role', { role: 'wedding_party' });
  assert.equal(res.status, 200);
  assert.equal(res.body.member.role, 'wedding_party');
  assert.equal((await db.doc('weddingApps/priya/chats/vendor_dj').get()).data().active, false);
  assert.equal((await db.doc('users/dj/weddings/priya').get()).data().role, 'wedding_party');
  // And back.
  res = await call('priya', 'POST', '/api/members/priya/members/dj/role', { role: 'vendor', vendorCategory: 'DJ' });
  assert.equal((await db.doc('weddingApps/priya/chats/vendor_dj').get()).data().active, true);
});

test('leaving and removal', async () => {
  assert.equal((await call('sam', 'POST', '/api/members/lena/leave')).status, 200);
  assert.ok(!(await me('sam')).body.weddings.some((w) => w.weddingId === 'lena'));
  assert.equal((await call('sam', 'POST', '/api/members/sam/leave')).status, 400); // own wedding

  assert.equal((await call('priya', 'POST', '/api/members/priya/members/dj/remove')).status, 200);
  assert.equal((await db.doc('weddingApps/priya/members/dj').get()).exists, false);
  assert.equal((await db.doc('users/dj/weddings/priya').get()).exists, false);
  assert.equal((await db.doc('weddingApps/priya/chats/vendor_dj').get()).data().active, false);
});

test('the switcher gets each person\'s chat name', async () => {
  const priya = (await me('priya')).body.weddings;
  assert.equal(priya[0].displayName, 'Priya');
  assert.equal((await me('sam')).body.weddings.find((w) => w.weddingId === 'priya').displayName, 'Sam');
});

test('deleting an account clears its memberships and, for a couple, its wedding\'s people and chats', async () => {
  // Lena's wedding has Sam as a guest again.
  const { body } = await invite('lena', 'lena', { role: 'guest' });
  await join('sam', body.invite.code);
  await db.doc('weddingApps/lena/chats/party/messages/m1').set({ text: 'hi' });

  // Sam deletes their account: out of Priya's and Lena's weddings.
  assert.equal((await call('sam', 'POST', '/api/members/me/delete-data')).status, 200);
  assert.equal((await db.doc('weddingApps/priya/members/sam').get()).exists, false);
  assert.equal((await db.doc('weddingApps/lena/members/sam').get()).exists, false);
  assert.equal((await db.collection('users/sam/weddings').get()).size, 0);

  // Lena deletes hers: her wedding's people, chats and messages go too.
  const { body: open } = await invite('lena', 'lena', { role: 'guest' });
  assert.equal((await call('lena', 'POST', '/api/members/me/delete-data')).status, 200);
  assert.equal((await db.collection('weddingApps/lena/members').get()).size, 0);
  assert.equal((await db.doc('weddingApps/lena/chats/party/messages/m1').get()).exists, false);
  assert.equal((await db.doc(`weddingInvites/${open.invite.code}`).get()).exists, false);
});
