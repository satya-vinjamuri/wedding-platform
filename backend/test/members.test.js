// People in a wedding: joining with an invitation or the wedding code, the
// couple's people list, invitations, role changes, removing and leaving.
// Firestore and firebase-admin are in-memory fakes (helpers/fakeFirestore.js).
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createDb, fakeAdmin, loadWithFakes, serve, Timestamp } = require('./helpers/fakeFirestore');

const DAY = 24 * 3600 * 1000;
let db; let api;

beforeEach(async () => {
  db = createDb({
    'weddingApps/owner': { brideName: 'Ann', groomName: 'Ben', websiteSlug: 'ann-and-ben', isPublished: true, weddingDate: '2027-06-12' },
    'weddingApps/draftowner': { brideName: 'Dee', websiteSlug: 'draft-wedding', isPublished: false },
    'weddingApps/owner/members/partner': { uid: 'partner', role: 'couple', displayName: 'Pat' },
    'weddingApps/owner/members/maid': { uid: 'maid', role: 'wedding_party', displayName: 'Mia' },
    'weddingApps/owner/members/florist': { uid: 'florist', role: 'vendor', displayName: 'Flo', vendorCategory: 'Flowers' },
    'users/maid/weddings/owner': { weddingId: 'owner', role: 'wedding_party' },
    'users/florist/weddings/owner': { weddingId: 'owner', role: 'vendor' },
    'users/newbie': { name: 'Nina New' },
    'weddingInvites/ABCDEFGH': { code: 'ABCDEFGH', weddingId: 'owner', role: 'wedding_party', name: 'Nina', expiresAt: Timestamp.fromMillis(Date.now() + DAY) },
    'weddingInvites/VENDRCDE': { code: 'VENDRCDE', weddingId: 'owner', role: 'vendor', name: 'Cake Co', vendorCategory: 'Cake', expiresAt: Timestamp.fromMillis(Date.now() + DAY) },
    'weddingInvites/EXPRDCDE': { code: 'EXPRDCDE', weddingId: 'owner', role: 'guest', expiresAt: Timestamp.fromMillis(Date.now() - DAY) },
    'weddingInvites/RVKDCDEF': { code: 'RVKDCDEF', weddingId: 'owner', role: 'guest', revokedAt: Timestamp.now() },
  });
  const admin = fakeAdmin({ users: { owner: { displayName: 'Ann Owner', email: 'ann@example.com' } } });
  const router = loadWithFakes(path.join(__dirname, '../routes/members.js'), { db, admin });
  api = await serve('/api/members', router);
});
afterEach(() => api.close());

const has = (p) => db.docs.has(p);
const doc = (p) => db.docs.get(p);

test('every route needs a signed-in account', async () => {
  assert.equal((await api.call('GET', '/me')).status, 401);
  const bad = await api.call('POST', '/join', { body: { code: 'x' } });
  assert.equal(bad.status, 401);
});

test('joining with an invitation gives its role, lists the wedding and adds the party chat', async () => {
  const r = await api.call('POST', '/join', { uid: 'newbie', body: { code: 'abcd-efgh' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.wedding, { weddingId: 'owner', role: 'wedding_party', isOwner: false, coupleName: 'Ann & Ben', appName: '', websiteSlug: 'ann-and-ben', weddingDate: '2027-06-12' });
  assert.equal(doc('weddingApps/owner/members/newbie').role, 'wedding_party');
  assert.equal(doc('weddingApps/owner/members/newbie').displayName, 'Nina New');
  assert.equal(doc('users/newbie/weddings/owner').role, 'wedding_party');
  assert.equal(doc('weddingInvites/ABCDEFGH').usedBy, 'newbie');
  assert.equal(doc('weddingApps/owner/chats/party').type, 'party');
});

test('an invitation works once; the same person can repeat it', async () => {
  await api.call('POST', '/join', { uid: 'newbie', body: { code: 'ABCDEFGH' } });
  assert.equal((await api.call('POST', '/join', { uid: 'newbie', body: { code: 'ABCDEFGH' } })).status, 200);
  const other = await api.call('POST', '/join', { uid: 'someone', body: { code: 'ABCDEFGH' } });
  assert.equal(other.status, 410);
  assert.match(other.body.error, /already been used/);
});

test('expired and cancelled invitations are refused', async () => {
  assert.match((await api.call('POST', '/join', { uid: 'newbie', body: { code: 'EXPRDCDE' } })).body.error, /expired/);
  assert.match((await api.call('POST', '/join', { uid: 'newbie', body: { code: 'RVKDCDEF' } })).body.error, /cancelled/);
});

test('a vendor invitation opens the vendor thread', async () => {
  await api.call('POST', '/join', { uid: 'baker', body: { code: 'VENDRCDE' } });
  assert.equal(doc('weddingApps/owner/members/baker').vendorCategory, 'Cake');
  assert.deepEqual(
    { type: doc('weddingApps/owner/chats/vendor_baker').type, active: doc('weddingApps/owner/chats/vendor_baker').active },
    { type: 'vendor', active: true },
  );
});

test('someone already in the wedding cannot take a second role by invitation', async () => {
  const r = await api.call('POST', '/join', { uid: 'maid', body: { code: 'ABCDEFGH' } });
  assert.equal(r.status, 409);
});

test('the wedding code joins a published wedding as a guest, with no chats', async () => {
  const r = await api.call('POST', '/join', { uid: 'newbie', body: { code: ' Ann and Ben ' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.wedding.role, 'guest');
  assert.equal(doc('weddingApps/owner/members/newbie').role, 'guest');
  assert.ok(!has('weddingApps/owner/chats/party'));
});

test('the wedding code of an unpublished wedding, an unknown code or your own wedding are refused', async () => {
  assert.equal((await api.call('POST', '/join', { uid: 'newbie', body: { code: 'draft-wedding' } })).status, 404);
  assert.equal((await api.call('POST', '/join', { uid: 'newbie', body: { code: 'nobody-here' } })).status, 404);
  assert.equal((await api.call('POST', '/join', { uid: 'owner', body: { code: 'ann-and-ben' } })).status, 409);
  assert.equal((await api.call('POST', '/join', { uid: 'newbie', body: { code: '  ' } })).status, 400);
});

test('/me lists the own wedding first and gives the owner a member record', async () => {
  db.docs.set('users/owner/weddings/draftowner', { weddingId: 'draftowner', role: 'guest' });
  db.docs.set('weddingApps/draftowner/members/owner', { uid: 'owner', role: 'guest' });
  const r = await api.call('GET', '/me', { uid: 'owner' });
  assert.equal(r.status, 200);
  assert.equal(r.body.hasOwnWedding, true);
  assert.deepEqual(r.body.weddings.map((w) => [w.weddingId, w.role, w.isOwner]), [['owner', 'couple', true], ['draftowner', 'guest', false]]);
  assert.equal(doc('weddingApps/owner/members/owner').displayName, 'Ann Owner');
});

test('/me drops weddings the person was removed from', async () => {
  db.docs.delete('weddingApps/owner/members/maid');
  const r = await api.call('GET', '/me', { uid: 'maid' });
  assert.deepEqual(r.body.weddings, []);
  assert.equal(r.body.hasOwnWedding, false);
});

test('only the couple see and manage people', async () => {
  assert.equal((await api.call('GET', '/owner/people', { uid: 'maid' })).status, 403);
  assert.equal((await api.call('GET', '/nowhere/people', { uid: 'owner' })).status, 404);
  const r = await api.call('GET', '/owner/people', { uid: 'partner' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.members.map((m) => m.role), ['couple', 'couple', 'wedding_party', 'vendor']);
  // Only open invitations: not the expired or cancelled ones.
  assert.deepEqual(r.body.invites.map((i) => i.code).sort(), ['ABCDEFGH', 'VENDRCDE']);
});

test('making an invitation: a role is required, and only the owner may invite a couple', async () => {
  assert.equal((await api.call('POST', '/owner/invites', { uid: 'owner', body: { role: 'boss' } })).status, 400);
  assert.equal((await api.call('POST', '/owner/invites', { uid: 'partner', body: { role: 'couple' } })).status, 403);
  const r = await api.call('POST', '/owner/invites', { uid: 'partner', body: { role: 'vendor', name: 'DJ Dan', vendorCategory: 'Music' } });
  assert.equal(r.status, 201);
  assert.match(r.body.invite.code, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.equal(r.body.invite.expiresAt - r.body.invite.createdAt, 30 * DAY);
  assert.equal(doc(`weddingInvites/${r.body.invite.code}`).weddingId, 'owner');
});

test('revoking: unused invitations of this wedding only', async () => {
  assert.equal((await api.call('POST', '/owner/invites/abcd-efgh/revoke', { uid: 'owner' })).status, 200);
  assert.ok(doc('weddingInvites/ABCDEFGH').revokedAt);
  db.docs.set('weddingInvites/USEDCODE', { weddingId: 'owner', role: 'guest', usedBy: 'x' });
  assert.equal((await api.call('POST', '/owner/invites/USEDCODE/revoke', { uid: 'owner' })).status, 409);
  db.docs.set('weddingInvites/OTHRCODE', { weddingId: 'draftowner', role: 'guest' });
  assert.equal((await api.call('POST', '/owner/invites/OTHRCODE/revoke', { uid: 'owner' })).status, 404);
});

test('changing a vendor to wedding party retires the vendor thread and adds the party chat', async () => {
  const r = await api.call('POST', '/owner/members/florist/role', { uid: 'owner', body: { role: 'wedding_party' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.member.role, 'wedding_party');
  assert.equal(r.body.member.vendorCategory, '');
  assert.equal(doc('weddingApps/owner/chats/vendor_florist').active, false);
  assert.equal(doc('users/florist/weddings/owner').role, 'wedding_party');
  assert.equal(doc('weddingApps/owner/chats/party').type, 'party');
});

test('role changes the owner alone may make', async () => {
  assert.equal((await api.call('POST', '/owner/members/owner/role', { uid: 'owner', body: { role: 'guest' } })).status, 400);
  assert.equal((await api.call('POST', '/owner/members/partner/role', { uid: 'partner', body: { role: 'guest' } })).status, 403);
  assert.equal((await api.call('POST', '/owner/members/maid/role', { uid: 'partner', body: { role: 'couple' } })).status, 403);
  assert.equal((await api.call('POST', '/owner/members/ghost/role', { uid: 'owner', body: { role: 'guest' } })).status, 404);
  assert.equal((await api.call('POST', '/owner/members/partner/role', { uid: 'owner', body: { role: 'guest' } })).status, 200);
});

test('removing people: never the owner; another couple member only by the owner', async () => {
  assert.equal((await api.call('POST', '/owner/members/owner/remove', { uid: 'owner' })).status, 400);
  assert.equal((await api.call('POST', '/owner/members/partner/remove', { uid: 'partner' })).status, 403);
  assert.equal((await api.call('POST', '/owner/members/florist/remove', { uid: 'partner' })).status, 200);
  assert.ok(!has('weddingApps/owner/members/florist'));
  assert.ok(!has('users/florist/weddings/owner'));
  assert.equal(doc('weddingApps/owner/chats/vendor_florist').active, false);
  assert.equal((await api.call('POST', '/owner/members/florist/remove', { uid: 'partner' })).status, 404);
});

test('leaving a wedding, but not your own', async () => {
  assert.equal((await api.call('POST', '/owner/leave', { uid: 'owner' })).status, 400);
  assert.equal((await api.call('POST', '/owner/leave', { uid: 'maid' })).status, 200);
  assert.ok(!has('weddingApps/owner/members/maid'));
  assert.ok(!has('users/maid/weddings/owner'));
});

test('deleting an account takes the person out of other weddings and clears their own', async () => {
  db.docs.set('weddingApps/owner/chats/party', { type: 'party' });
  db.docs.set('weddingApps/owner/chats/party/messages/m1', { text: 'hi' });
  db.docs.set('users/owner/weddings/draftowner', { weddingId: 'draftowner', role: 'guest' });
  db.docs.set('weddingApps/draftowner/members/owner', { uid: 'owner', role: 'guest' });
  const r = await api.call('POST', '/me/delete-data', { uid: 'owner' });
  assert.equal(r.status, 200);
  assert.ok(!has('weddingApps/draftowner/members/owner'));
  assert.ok(!has('users/owner/weddings/draftowner'));
  assert.ok(!has('users/maid/weddings/owner'), 'members lose the wedding from their list');
  assert.ok(!has('weddingInvites/ABCDEFGH'));
  assert.ok(![...db.docs.keys()].some((p) => p.startsWith('weddingApps/owner/members/') || p.startsWith('weddingApps/owner/chats/')));
  assert.ok(has('weddingApps/owner'), 'the wedding itself is deleted by the app, not here');
});
