// lib/roles.js, and the small routes: /api/codes, /api/wedding/:code and
// /api/gallery/:folderId. Firestore and Google Drive are faked.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Module = require('module');
const { createDb, fakeAdmin, loadWithFakes, serve } = require('./helpers/fakeFirestore');
const roles = require('../lib/roles');

const db = createDb({
  'weddingApps/w1': { brideName: 'Ann', groomName: 'Ben', websiteSlug: 'ann-and-ben', isPublished: true },
  'weddingApps/w2': { brideName: 'Dee', websiteSlug: 'draft-one', isPublished: false },
  'weddingApps/w3': { brideName: 'Old', groomName: 'Site', websiteSlug: 'old.site-0612' },
  'weddingApps/w1/members/maid': { role: 'wedding_party' },
});
const admin = fakeAdmin();
const servers = [];
after(() => Promise.all(servers.map((s) => s.close())));
const mount = async (base, file) => {
  const s = await serve(base, loadWithFakes(path.join(__dirname, '..', file), { db, admin }));
  servers.push(s);
  return s.call;
};

test('roles: what each role may do', async () => {
  assert.deepEqual(roles.ROLES, ['couple', 'wedding_party', 'guest', 'vendor']);
  assert.ok(roles.isRole('vendor') && !roles.isRole('admin'));
  assert.ok(roles.canManagePeople('couple') && !roles.canManagePeople('wedding_party'));
  assert.ok(roles.canEditWedding('couple') && !roles.canEditWedding('vendor'));
  assert.deepEqual(roles.ROLES.filter(roles.canUsePartyChat), ['couple', 'wedding_party']);
  assert.equal(roles.vendorChatId('u9'), 'vendor_u9');
});

test('roles: the owner is the couple; others by member record', async () => {
  assert.equal(await roles.roleInWedding(db, 'w1', 'w1'), 'couple');
  assert.equal(await roles.roleInWedding(db, 'w1', 'maid'), 'wedding_party');
  assert.equal(await roles.roleInWedding(db, 'w1', 'stranger'), null);
  assert.equal(await roles.roleInWedding(db, '', 'maid'), null);
});

test('/api/codes/rules gives the code rules the site and app use', async () => {
  const call = await mount('/api/codes', 'routes/codes.js');
  const r = await call('GET', '/rules');
  assert.deepEqual(r.body.inviteCode, { length: 8, alphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' });
  assert.equal(r.body.weddingCode.maxLength, null);
});

test('/api/codes/check: valid and available, taken, own code, empty', async () => {
  const call = await mount('/api/codes', 'routes/codes.js');
  assert.deepEqual((await call('POST', '/check', { body: { code: 'new-code' } })).body, { code: 'new-code', valid: true, available: true });
  assert.deepEqual((await call('POST', '/check', { body: { code: 'ann-and-ben', weddingId: 'w9' } })).body.available, false);
  assert.deepEqual((await call('POST', '/check', { body: { code: 'ann-and-ben', weddingId: 'w1' } })).body.available, true);
  assert.deepEqual((await call('POST', '/check', { body: { code: 'Has Caps' } })).body, { code: 'has-caps', valid: false, available: true });
  assert.deepEqual((await call('POST', '/check', { body: {} })).body, { code: '', valid: false, available: false });
});

test('/api/codes/:code tells a published wedding from an invitation code', async () => {
  const call = await mount('/api/codes', 'routes/codes.js');
  assert.deepEqual((await call('GET', '/ANN%20AND%20BEN')).body, { kind: 'wedding', code: 'ann-and-ben', coupleName: 'Ann & Ben' });
  assert.deepEqual((await call('GET', '/abcd-efgh')).body, { kind: 'invite', code: 'ABCDEFGH' });
  assert.equal((await call('GET', '/draft-one')).status, 404, 'unpublished weddings are not found');
  assert.equal((await call('GET', '/nothing-here')).status, 404);
});

test('/api/wedding/:code serves a wedding by code, including older name codes', async () => {
  const call = await mount('/api/wedding', 'routes/wedding.js');
  const r = await call('GET', '/ann-and-ben');
  assert.equal(r.status, 200);
  assert.equal(r.body.id, 'w1');
  assert.equal(r.body.brideName, 'Ann');
  assert.equal((await call('GET', '/Old.Site-0612')).body.id, 'w3');
  assert.equal((await call('GET', '/missing')).status, 404);
});

test('/api/gallery lists Drive images with the server key, which never reaches the client', async () => {
  const seen = [];
  const axios = { get: async (url, opts) => { seen.push(opts.params); if (opts.params.q.includes('broken')) throw new Error('drive down'); return { data: { files: [{ id: 'a1', name: 'x.jpg' }] } }; } };
  const orig = Module._load;
  Module._load = function load(req, parent, isMain) { return req === 'axios' ? axios : orig.call(this, req, parent, isMain); };
  delete require.cache[require.resolve('../routes/gallery')];
  const router = require('../routes/gallery');
  Module._load = orig;
  const s = await serve('/api/gallery', router);
  servers.push(s);

  const saved = process.env.GOOGLE_DRIVE_API_KEY;
  try {
    delete process.env.GOOGLE_DRIVE_API_KEY;
    assert.equal((await s.call('GET', '/folder1')).status, 500, 'no key set: not configured');
    process.env.GOOGLE_DRIVE_API_KEY = 'test-key';
    const r = await s.call('GET', '/folder1');
    assert.deepEqual(r.body, { imageUrls: ['https://drive.google.com/uc?export=view&id=a1'] });
    assert.ok(!JSON.stringify(r.body).includes('test-key'));
    assert.equal(seen.at(-1).key, 'test-key');
    assert.match(seen.at(-1).q, /'folder1' in parents/);
    assert.equal((await s.call('GET', '/broken')).status, 500);
  } finally {
    if (saved === undefined) delete process.env.GOOGLE_DRIVE_API_KEY; else process.env.GOOGLE_DRIVE_API_KEY = saved;
  }
});
