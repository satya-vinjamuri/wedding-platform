// Push notifications with Firebase Cloud Messaging (FCM), sent with the
// backend's service account (firebase-admin). Replaces OneSignal.
//
// How a phone gets them:
//   - The app subscribes to its wedding's topic (topicFor(weddingId)) when a
//     wedding is open, signed in or opened by its code. The couple's
//     announcements go to that topic.
//   - Signed in, the app also registers its device token
//     (users/{uid}/pushDevices/{id}), so a push can reach one person's
//     phones, such as the test push (scripts/send-test-push.js).
//
// iPhones only get pushes once an APNs key is uploaded in the Firebase
// console (Project settings > Cloud Messaging > Apple app configuration).

const crypto = require('crypto');

const MAX_TITLE = 80;
const MAX_BODY = 400;

// FCM topic names: letters, digits and -_.~% only. Wedding ids are uids.
function topicFor(weddingId) {
  return `wedding-${String(weddingId).replace(/[^A-Za-z0-9_.~-]/g, '')}`;
}

// A device's record id: the token itself is long and can't be a doc id.
function deviceId(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 40);
}

function cleanMessage(input) {
  const title = String((input && input.title) || '').trim().slice(0, MAX_TITLE);
  const body = String((input && input.body) || '').trim().slice(0, MAX_BODY);
  return title && body ? { title, body } : null;
}

// The FCM message, with the settings iOS and Android need to alert.
function buildMessage(target, { title, body }, data = {}) {
  return {
    ...target,
    notification: { title, body },
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    android: { priority: 'high', notification: { sound: 'default', channelId: 'wedding_updates' } },
    apns: { payload: { aps: { sound: 'default' } } },
  };
}

// Tokens FCM says are gone (app deleted, token replaced).
const DEAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

// Sends to every device a person registered, and forgets dead tokens.
// Returns { sent, failed, devices }.
async function sendToUser(db, messaging, uid, message, data) {
  const snap = await db.collection('users').doc(uid).collection('pushDevices').get();
  const devices = snap.docs.map((d) => ({ ref: d.ref, token: d.data().token })).filter((d) => d.token);
  if (devices.length === 0) return { sent: 0, failed: 0, devices: 0 };
  const result = await messaging.sendEach(devices.map((d) => buildMessage({ token: d.token }, message, data)));
  await Promise.all(result.responses.map((r, i) =>
    (!r.success && r.error && DEAD_TOKEN.has(r.error.code) ? devices[i].ref.delete() : null)));
  return { sent: result.successCount, failed: result.failureCount, devices: devices.length };
}

async function sendToWedding(messaging, weddingId, message, data) {
  return messaging.send(buildMessage({ topic: topicFor(weddingId) }, message, { weddingId, ...data }));
}

module.exports = { topicFor, deviceId, cleanMessage, buildMessage, sendToUser, sendToWedding, MAX_TITLE, MAX_BODY };
