// RSVP reminder emails: who gets one, the email itself, the test allowlist,
// the couple's send and the daily automatic run. Firestore, firebase-admin
// and Resend are faked: nothing is sent.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createDb, fakeAdmin, loadWithFakes, serve, Timestamp } = require('./helpers/fakeFirestore');
const reminders = require('../lib/reminders');
const email = require('../lib/email');

const DAY = 24 * 3600 * 1000;
const isLive = (d) => d.isPublished !== false;
const g = (id, data) => ({ id, data });

test('only invitations with no reply and an email are due, once per address and not too often', () => {
  const now = Date.parse('2027-04-01T12:00:00Z');
  const guests = [
    g('a', { name: 'Ann', email: 'ann@example.com', rsvpStatus: 'pending' }),
    g('b', { name: 'Bo', email: 'bo@example.com', rsvpStatus: 'confirmed' }),
    g('c', { name: 'Cy', email: 'not-an-email', rsvpStatus: 'pending' }),
    g('d', { name: 'Di', email: 'ANN@example.com' }),
    g('e', { name: 'Ed', email: 'ed@example.com', rsvpStatus: 'pending', lastReminderAt: Timestamp.fromMillis(now - DAY) }),
    g('f', { name: 'Flo', email: 'flo@example.com', rsvpStatus: 'pending', lastReminderAt: Timestamp.fromMillis(now - 4 * DAY) }),
    g('h', { name: 'Hal', rsvpStatus: 'declined' }),
  ];
  assert.deepEqual(reminders.dueInvitations(guests, now).map((x) => x.id), ['a', 'f']);
  assert.equal(reminders.waitingWithoutEmail(guests), 1);
});

test('the email links to the RSVP page, gives the deadline and replies go to the couple', () => {
  const data = { brideName: 'Ann', groomName: 'Ben', websiteSlug: 'ann-and-ben', rsvpDeadline: '2027-05-01', contactInfo: [{ name: 'Ann', email: 'couple@example.com' }] };
  const m = reminders.reminderEmail(data, { name: 'Kim <Lee>', email: ' kim@example.com ' }, 'https://www.weddesigner.io');
  assert.equal(m.to, 'kim@example.com');
  assert.equal(m.subject, 'Please RSVP by May 1: Ann & Ben');
  assert.equal(m.reply_to, 'couple@example.com');
  assert.match(m.text, /RSVP here: https:\/\/www\.weddesigner\.io\/site\/ann-and-ben\/rsvp/);
  assert.match(m.html, /Hi Kim &lt;Lee&gt;,/, 'names are escaped in the HTML');
  assert.equal(reminders.reminderEmail({ websiteSlug: 'x' }, { email: 'a@b.co' }, 'https://s').reply_to, undefined);
});

test('reminders stop when the site is unpublished, RSVPs are off or closed', () => {
  const now = new Date('2027-05-03T00:00:00Z');
  assert.match(reminders.blockedReason({ websiteSlug: 'x', isPublished: false }, isLive), /Publish/);
  assert.match(reminders.blockedReason({ websiteSlug: 'x', enableRSVP: false }, isLive), /switched off/);
  assert.match(reminders.blockedReason({ websiteSlug: 'x', rsvpDeadline: '2027-05-01' }, isLive, now), /closed/);
  assert.equal(reminders.blockedReason({ websiteSlug: 'x', rsvpDeadline: '2027-05-01', rsvpSettings: { lockAtDeadline: false } }, isLive, now), null);
});

test('automatic reminders go 14 and 3 days before the deadline, once each', () => {
  const base = { rsvpDeadline: '2027-05-01', rsvpSettings: { autoReminders: true } };
  const at = (iso, extra = {}) => reminders.autoStageDue({ ...base, ...extra }, new Date(iso));
  assert.equal(at('2027-04-01T12:00:00Z'), null, 'too early');
  assert.equal(at('2027-04-18T12:00:00Z'), 14);
  assert.equal(at('2027-04-18T12:00:00Z', { rsvpRemindersSent: { 14: 'x' } }), null);
  assert.equal(at('2027-04-29T12:00:00Z', { rsvpRemindersSent: { 14: 'x' } }), 3);
  assert.equal(at('2027-04-29T12:00:00Z'), 3, 'switched on late: only the latest stage');
  assert.equal(at('2027-05-03T12:00:00Z'), null, 'closed');
  assert.equal(reminders.autoStageDue({ ...base, rsvpSettings: {} }, new Date('2027-04-29T12:00:00Z')), null, 'off');
});

test('email settings come from the environment, and the allowlist blocks everyone else', async () => {
  const config = email.emailConfig({ RESEND_API_KEY: 'k', EMAIL_ALLOWLIST: 'example.com, me@test.dev' });
  assert.equal(config.from, 'WedDesigner RSVPs <rsvps@weddesigner.io>');
  assert.equal(config.siteUrl, 'https://www.weddesigner.io');
  assert.ok(email.allowed(config, 'x@example.com') && email.allowed(config, 'ME@test.dev'));
  assert.ok(!email.allowed(config, 'real.guest@gmail.com'));
  const calls = [];
  const fakeFetch = async (url, init) => { calls.push({ url, init }); return { ok: true }; };
  const r = await email.sendEmails(config, [{ to: 'x@example.com', subject: 's', text: 't' }, { to: 'real.guest@gmail.com', subject: 's', text: 't' }], fakeFetch);
  assert.deepEqual([r.sent, r.skipped, r.sentTo], [1, 1, ['x@example.com']]);
  assert.equal(calls[0].url, 'https://api.resend.com/emails/batch');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer k');
  assert.deepEqual(JSON.parse(calls[0].init.body)[0].to, ['x@example.com']);
  await assert.rejects(email.sendEmails(email.emailConfig({}), [], fakeFetch), /not set up/);
});

// ---- routes ----
let db; let api; let sentBatches; let savedFetch; const savedEnv = { ...process.env };

beforeEach(async () => {
  sentBatches = [];
  savedFetch = global.fetch;
  global.fetch = async (url, init) => {
    if (String(url).startsWith('https://api.resend.com')) { sentBatches.push(JSON.parse(init.body)); return { ok: true, text: async () => '' }; }
    return savedFetch(url, init);
  };
  Object.assign(process.env, { RESEND_API_KEY: 'test-key', EMAIL_ALLOWLIST: 'example.com', CRON_SECRET: 'cron-test', SITE_URL: 'https://www.weddesigner.io' });
  db = createDb({
    'weddingApps/owner': { brideName: 'Ann', groomName: 'Ben', websiteSlug: 'ann-and-ben', isPublished: true, rsvpDeadline: '2099-05-01', rsvpSettings: { autoReminders: true } },
    'weddingApps/owner/guests/g1': { name: 'Kim Lee', email: 'kim@example.com', rsvpStatus: 'pending' },
    'weddingApps/owner/guests/g2': { name: 'Real Guest', email: 'real@gmail.com', rsvpStatus: 'pending' },
    'weddingApps/owner/guests/g3': { name: 'Done', email: 'done@example.com', rsvpStatus: 'confirmed' },
    'weddingApps/owner/guests/g4': { name: 'No Email', rsvpStatus: 'pending' },
    'weddingApps/owner/members/maid': { role: 'wedding_party' },
  });
  // Nested-field queries (rsvpSettings.autoReminders) for the daily run.
  const plain = db.collection;
  db.collection = (name) => {
    const col = plain(name);
    if (name !== 'weddingApps') return col;
    return { ...col, where: (f, op, v) => (f === 'rsvpSettings.autoReminders'
      ? { get: async () => { const all = await col.get(); const docs = all.docs.filter((d) => (d.data().rsvpSettings || {}).autoReminders === v); return { docs, empty: !docs.length }; } }
      : col.where(f, op, v)) };
  };
  router = loadWithFakes(path.join(__dirname, '../routes/rsvp.js'), { db, admin: fakeAdmin() });
  api = await serve('/api/rsvp', router);
});
afterEach(async () => {
  global.fetch = savedFetch;
  for (const k of ['RESEND_API_KEY', 'EMAIL_ALLOWLIST', 'CRON_SECRET', 'SITE_URL']) {
    if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
  }
  await api.close();
});

test('the couple see who a reminder would reach; others cannot', async () => {
  assert.equal((await api.call('GET', '/mine/reminders')).status, 401);
  const forMaid = await api.call('GET', '/mine/reminders', { uid: 'maid' });
  assert.equal(forMaid.body.due, 0, "the wedding party's own (empty) list, not the couple's");
  const r = await api.call('GET', '/mine/reminders', { uid: 'owner' });
  assert.deepEqual([r.body.configured, r.body.blocked, r.body.due, r.body.withoutEmail, r.body.autoReminders], [true, null, 2, 1, true]);
  assert.equal(r.body.from, 'rsvps@weddesigner.io');
  assert.equal(r.body.repliesTo, null);
  process.env.RSVP_FROM_EMAIL = 'WedDesigner <noreply@weddesigner.io>';
  try {
    assert.equal((await api.call('GET', '/mine/reminders', { uid: 'owner' })).body.from, 'noreply@weddesigner.io', 'the sender is one setting');
  } finally { delete process.env.RSVP_FROM_EMAIL; }
});

test('Send now reminds those due, only through the test allowlist, and not again right away', async () => {
  const r = await api.call('POST', '/mine/reminders/send', { uid: 'owner' });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.sent, r.body.skipped, r.body.due], [1, 1, 2]);
  assert.deepEqual(sentBatches.flat().map((m) => m.to[0]), ['kim@example.com'], 'the real address was never sent to');
  assert.equal(sentBatches[0][0].from, 'WedDesigner RSVPs <rsvps@weddesigner.io>');
  assert.ok(db.docs.get('weddingApps/owner/guests/g1').lastReminderAt, 'marked reminded');
  assert.equal(db.docs.get('weddingApps/owner/guests/g2').lastReminderAt, undefined, 'skipped: not marked');
  const again = await api.call('POST', '/mine/reminders/send', { uid: 'owner' });
  assert.equal(again.body.sent, 0);
});

test('no sending when email is not set up, or RSVPs have closed', async () => {
  delete process.env.RESEND_API_KEY;
  assert.equal((await api.call('POST', '/mine/reminders/send', { uid: 'owner' })).status, 503);
  process.env.RESEND_API_KEY = 'test-key';
  db.docs.set('weddingApps/owner', { ...db.docs.get('weddingApps/owner'), rsvpDeadline: '2020-01-01' });
  const closed = await api.call('POST', '/mine/reminders/send', { uid: 'owner' });
  assert.equal(closed.status, 409);
  assert.match(closed.body.error, /closed/);
  assert.equal(sentBatches.length, 0);
});

test('the daily run needs its secret and sends each stage once', async () => {
  assert.equal((await api.call('POST', '/reminders/run')).status, 401);
  // Far from the deadline: nothing due.
  let r = await fetchRun();
  assert.deepEqual([r.status, r.body.weddings], [200, 0]);
  // 10 days before: the 14-day stage.
  const soon = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
  db.docs.set('weddingApps/owner', { ...db.docs.get('weddingApps/owner'), rsvpDeadline: soon });
  r = await fetchRun();
  assert.deepEqual(r.body.report.map((x) => [x.weddingId, x.stage, x.sent]), [['owner', 14, 1]]);
  assert.ok(db.docs.get('weddingApps/owner').rsvpRemindersSent['14']);
  r = await fetchRun();
  assert.equal(r.body.weddings, 0, 'the 14-day stage went once');
});

// serve() sends no custom headers, so the daily run gets its own server.
let router;
async function fetchRun() {
  const express = require('express');
  const http = require('http');
  const app = express();
  app.use(express.json());
  app.use('/api/rsvp', router);
  const server = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
  try {
    return await new Promise((ok, fail) => {
      const req = http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/rsvp/reminders/run', method: 'POST', agent: false, headers: { 'x-cron-secret': 'cron-test' } }, (res) => {
        let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => ok({ status: res.statusCode, body: JSON.parse(t) }));
      });
      req.on('error', fail); req.end();
    });
  } finally { server.closeAllConnections(); server.close(); }
}
