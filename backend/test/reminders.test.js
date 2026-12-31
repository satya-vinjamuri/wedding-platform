// RSVP reminder emails: who gets one, the email itself, the test allowlist,
// the couple's send and the daily automatic run. Firestore, firebase-admin
// and Amazon SES are faked (SES by a local server that answers like it):
// nothing is sent.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createDb, fakeAdmin, loadWithFakes, serve, Timestamp } = require('./helpers/fakeFirestore');
const reminders = require('../lib/reminders');
const email = require('../lib/email');
const http = require('http');

// A local stand-in for SES: it records each SendEmail request (body and
// signature header) and answers like SES does. failFor: addresses to refuse.
async function startFakeSes({ failFor = [] } = {}) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (c) => { text += c; });
    req.on('end', () => {
      const body = JSON.parse(text || '{}');
      requests.push({ method: req.method, path: req.url, authorization: req.headers.authorization || '', body });
      const to = (body.Destination && body.Destination.ToAddresses || [])[0];
      if (failFor.includes(to)) {
        res.writeHead(400, { 'content-type': 'application/json', 'x-amzn-errortype': 'MessageRejected' });
        return res.end(JSON.stringify({ message: 'Email address is not verified.' }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ MessageId: `fake-${requests.length}` }));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    requests,
    endpoint: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }),
  };
}
const SES_ENV = { AWS_ACCESS_KEY_ID: 'AKIATESTONLY', AWS_SECRET_ACCESS_KEY: 'test-secret', AWS_REGION: 'us-east-1' };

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

test('email settings come from the environment, and the allowlist blocks everyone else', () => {
  const config = email.emailConfig({ ...SES_ENV, EMAIL_ALLOWLIST: 'example.com, me@test.dev' });
  assert.ok(email.isConfigured(config));
  assert.equal(config.from, 'WedDesigner RSVPs <rsvps@weddesigner.io>');
  assert.equal(config.siteUrl, 'https://www.weddesigner.io');
  assert.equal(email.emailConfig({ ...SES_ENV, SES_REGION: 'eu-west-1' }).region, 'eu-west-1', 'SES_REGION wins');
  assert.equal(email.emailConfig({ ...SES_ENV, RSVP_FROM_EMAIL: 'WedDesigner <noreply@weddesigner.io>' }).from, 'WedDesigner <noreply@weddesigner.io>');
  assert.ok(email.allowed(config, 'x@example.com') && email.allowed(config, 'ME@test.dev'));
  assert.ok(!email.allowed(config, 'real.guest@gmail.com'));
  for (const missing of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION']) {
    assert.ok(!email.isConfigured(email.emailConfig({ ...SES_ENV, [missing]: '' })), `needs ${missing}`);
  }
});

test('each guest gets their own SES email, with the reply address and optional configuration set', () => {
  const config = email.emailConfig({ ...SES_ENV, SES_CONFIGURATION_SET: 'rsvp-reminders' });
  const r = email.sendRequest(config, { to: 'kim@example.com', subject: 'S', text: 'T', html: '<p>H</p>', reply_to: 'us@example.com' });
  assert.deepEqual(r, {
    FromEmailAddress: 'WedDesigner RSVPs <rsvps@weddesigner.io>',
    Destination: { ToAddresses: ['kim@example.com'] },
    ReplyToAddresses: ['us@example.com'],
    Content: { Simple: { Subject: { Data: 'S', Charset: 'UTF-8' }, Body: { Text: { Data: 'T', Charset: 'UTF-8' }, Html: { Data: '<p>H</p>', Charset: 'UTF-8' } } } },
    ConfigurationSetName: 'rsvp-reminders',
  });
  const plain = email.sendRequest(email.emailConfig(SES_ENV), { to: 'a@b.co', subject: 'S', text: 'T' });
  assert.equal(plain.ReplyToAddresses, undefined);
  assert.equal(plain.ConfigurationSetName, undefined);
  assert.equal(plain.Content.Simple.Body.Html, undefined);
});

test('sending goes through the real SES library, signed, skipping blocked and counting refused addresses', async () => {
  const ses = await startFakeSes({ failFor: ['bad@example.com'] });
  try {
    const config = email.emailConfig({ ...SES_ENV, SES_ENDPOINT: ses.endpoint, EMAIL_ALLOWLIST: 'example.com' });
    const msg = (to) => ({ to, subject: 's', text: 't' });
    const r = await email.sendEmails(config, [msg('x@example.com'), msg('real.guest@gmail.com'), msg('bad@example.com'), msg('y@example.com')]);
    assert.deepEqual([r.sent, r.skipped, r.failed], [2, 1, 1]);
    assert.deepEqual(r.sentTo.sort(), ['x@example.com', 'y@example.com']);
    const sentTo = ses.requests.map((q) => q.body.Destination.ToAddresses[0]).sort();
    assert.deepEqual(sentTo, ['bad@example.com', 'x@example.com', 'y@example.com'], 'the gmail address never reached SES');
    for (const q of ses.requests) {
      assert.equal(q.method, 'POST');
      assert.equal(q.path, '/v2/email/outbound-emails');
      assert.match(q.authorization, /^AWS4-HMAC-SHA256 Credential=AKIATESTONLY\/\d{8}\/us-east-1\/ses\/aws4_request/);
      assert.ok(!q.authorization.includes('test-secret'), 'the secret is never sent');
    }
  } finally { await ses.close(); }
  await assert.rejects(email.sendEmails(email.emailConfig({}), []), /not set up/);
});

// ---- routes ----
let db; let api; let ses; let sentBatches; const savedEnv = { ...process.env };
const ENV_KEYS = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'SES_REGION', 'SES_ENDPOINT', 'SES_CONFIGURATION_SET', 'RSVP_FROM_EMAIL', 'EMAIL_ALLOWLIST', 'CRON_SECRET', 'SITE_URL'];

beforeEach(async () => {
  ses = await startFakeSes();
  sentBatches = ses.requests; // one SES request per email
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, SES_ENV, { SES_ENDPOINT: ses.endpoint, EMAIL_ALLOWLIST: 'example.com', CRON_SECRET: 'cron-test', SITE_URL: 'https://www.weddesigner.io' });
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
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
  }
  await api.close();
  await ses.close();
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
  assert.deepEqual(sentBatches.map((q) => q.body.Destination.ToAddresses[0]), ['kim@example.com'], 'the real address was never sent to');
  assert.equal(sentBatches[0].body.FromEmailAddress, 'WedDesigner RSVPs <rsvps@weddesigner.io>');
  assert.match(sentBatches[0].body.Content.Simple.Body.Text.Data, /\/site\/ann-and-ben\/rsvp/);
  assert.ok(db.docs.get('weddingApps/owner/guests/g1').lastReminderAt, 'marked reminded');
  assert.equal(db.docs.get('weddingApps/owner/guests/g2').lastReminderAt, undefined, 'skipped: not marked');
  const again = await api.call('POST', '/mine/reminders/send', { uid: 'owner' });
  assert.equal(again.body.sent, 0);
});

test('no sending when email is not set up, or RSVPs have closed', async () => {
  delete process.env.AWS_SECRET_ACCESS_KEY;
  assert.equal((await api.call('POST', '/mine/reminders/send', { uid: 'owner' })).status, 503);
  process.env.AWS_SECRET_ACCESS_KEY = 'test-secret';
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
