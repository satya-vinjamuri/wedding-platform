// Push notifications (lib/push.js, routes/push.js) with FCM and Firestore faked.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createDb, fakeAdmin, loadWithFakes, serve } = require('./helpers/fakeFirestore');
const push = require('../lib/push');

const TOKEN_A = 'token-a-'.padEnd(40, 'a');
const TOKEN_B = 'token-b-'.padEnd(40, 'b');
let db; let api; let sent;

beforeEach(async () => {
  sent = [];
  const messaging = {
    send: async (msg) => { sent.push(msg); return 'projects/p/messages/1'; },
    sendEach: async (msgs) => {
      sent.push(...msgs);
      const responses = msgs.map((m) => (m.token === TOKEN_B
        ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
        : { success: true }));
      return { responses, successCount: responses.filter((r) => r.success).length, failureCount: responses.filter((r) => !r.success).length };
    },
  };
  db = createDb({
    'weddingApps/owner': { brideName: 'Ann' },
    'weddingApps/owner/members/partner': { role: 'couple' },
    'weddingApps/owner/members/maid': { role: 'wedding_party' },
  });
  const router = loadWithFakes(path.join(__dirname, '../routes/push.js'), { db, admin: fakeAdmin({ messaging }) });
  api = await serve('/api/push', router);
});
afterEach(() => api.close());

test('topics and device ids are safe for FCM and Firestore', () => {
  assert.equal(push.topicFor('abc123XYZ'), 'wedding-abc123XYZ');
  assert.equal(push.topicFor('a/b c'), 'wedding-abc');
  assert.match(push.deviceId(TOKEN_A), /^[0-9a-f]{40}$/);
  assert.equal(push.deviceId(TOKEN_A), push.deviceId(TOKEN_A));
});

test('messages need a title and body, and are cut to length', () => {
  assert.equal(push.cleanMessage({ title: ' ', body: 'x' }), null);
  const m = push.cleanMessage({ title: 'T'.repeat(200), body: ' Hello ' });
  assert.equal(m.title.length, push.MAX_TITLE);
  assert.equal(m.body, 'Hello');
  const built = push.buildMessage({ topic: 't' }, m, { n: 1 });
  assert.deepEqual(built.data, { n: '1' });
  assert.equal(built.apns.payload.aps.sound, 'default');
});

test('a signed-in phone registers once per token, and can be removed', async () => {
  assert.equal((await api.call('POST', '/devices', { body: { token: TOKEN_A } })).status, 401);
  assert.equal((await api.call('POST', '/devices', { uid: 'maid', body: { token: 'short' } })).status, 400);
  await api.call('POST', '/devices', { uid: 'maid', body: { token: TOKEN_A, platform: 'ios' } });
  await api.call('POST', '/devices', { uid: 'maid', body: { token: TOKEN_A, platform: 'ios' } });
  const devices = [...db.docs.keys()].filter((p) => p.startsWith('users/maid/pushDevices/'));
  assert.equal(devices.length, 1);
  assert.equal(db.docs.get(devices[0]).platform, 'ios');
  await api.call('POST', '/devices/remove', { uid: 'maid', body: { token: TOKEN_A } });
  assert.ok(![...db.docs.keys()].some((p) => p.startsWith('users/maid/pushDevices/')));
});

test('the test push goes to your own phones only, and forgets dead tokens', async () => {
  assert.equal((await api.call('POST', '/test', { uid: 'maid' })).status, 404, 'no phones yet');
  await api.call('POST', '/devices', { uid: 'maid', body: { token: TOKEN_A } });
  await api.call('POST', '/devices', { uid: 'maid', body: { token: TOKEN_B } });
  await api.call('POST', '/devices', { uid: 'partner', body: { token: 'someone-else'.padEnd(40, 'z') } });
  const r = await api.call('POST', '/test', { uid: 'maid' });
  assert.deepEqual(r.body, { sent: 1, failed: 1, devices: 2 });
  assert.deepEqual(sent.map((m) => m.token).sort(), [TOKEN_A, TOKEN_B]);
  assert.ok(!db.docs.has(`users/maid/pushDevices/${push.deviceId(TOKEN_B)}`), 'dead token removed');
  assert.ok(db.docs.has(`users/maid/pushDevices/${push.deviceId(TOKEN_A)}`));
});

test("only the couple announce to the wedding's topic", async () => {
  const msg = { title: 'Shuttle', body: 'Leaves at 3pm' };
  assert.equal((await api.call('POST', '/owner/announce', { uid: 'maid', body: msg })).status, 403);
  assert.equal((await api.call('POST', '/owner/announce', { uid: 'stranger', body: msg })).status, 403);
  assert.equal((await api.call('POST', '/owner/announce', { uid: 'partner', body: { title: 'x' } })).status, 400);
  assert.equal(sent.length, 0);
  const r = await api.call('POST', '/owner/announce', { uid: 'owner', body: msg });
  assert.equal(r.status, 200);
  assert.equal(sent[0].topic, 'wedding-owner');
  assert.deepEqual(sent[0].notification, msg);
  assert.equal(sent[0].data.weddingId, 'owner');
  assert.equal((await api.call('POST', '/owner/announce', { uid: 'partner', body: msg })).status, 200);
});
