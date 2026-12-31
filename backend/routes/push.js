const express = require('express');
const admin = require('firebase-admin');
const db = require('../firebase/firebase'); // also initializes firebase-admin
const { roleInWedding, canEditWedding } = require('../lib/roles');
const push = require('../lib/push');

// /api/push: devices register here, and the couple send announcements.
// Every route needs a signed-in account (Firebase ID token).
const router = express.Router();

async function requireUser(req, res, next) {
  const match = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!match) return res.status(401).json({ error: 'Please sign in.' });
  try {
    req.user = await admin.auth().verifyIdToken(match[1]);
  } catch (error) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  return next();
}

const devicesOf = (uid) => db.collection('users').doc(uid).collection('pushDevices');
const validToken = (t) => typeof t === 'string' && t.length >= 20 && t.length <= 4096;

// POST /api/push/devices { token, platform }: this phone gets the person's pushes.
router.post('/devices', requireUser, async (req, res) => {
  const { token, platform } = req.body || {};
  if (!validToken(token)) return res.status(400).json({ error: 'Missing device token.' });
  try {
    await devicesOf(req.user.uid).doc(push.deviceId(token)).set({
      token,
      platform: ['ios', 'android'].includes(platform) ? platform : 'other',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Error registering a device:', error);
    return res.status(500).json({ error: 'Could not register this device.' });
  }
});

// POST /api/push/devices/remove { token }: on sign-out.
router.post('/devices/remove', requireUser, async (req, res) => {
  const { token } = req.body || {};
  if (!validToken(token)) return res.status(400).json({ error: 'Missing device token.' });
  try {
    await devicesOf(req.user.uid).doc(push.deviceId(token)).delete();
    return res.json({ ok: true });
  } catch (error) {
    console.error('Error removing a device:', error);
    return res.status(500).json({ error: 'Could not remove this device.' });
  }
});

// POST /api/push/test: a test push to the signed-in person's own phones.
router.post('/test', requireUser, async (req, res) => {
  try {
    const result = await push.sendToUser(db, admin.messaging(), req.user.uid,
      { title: 'WedDesigner test', body: 'Push notifications are working on this phone.' });
    if (result.devices === 0) return res.status(404).json({ error: 'No phones registered for this account yet. Open the app signed in.' });
    return res.json(result);
  } catch (error) {
    console.error('Error sending a test push:', error);
    return res.status(500).json({ error: 'Could not send the test push.' });
  }
});

// POST /api/push/:weddingId/announce { title, body }: the couple tell
// everyone following the wedding in the app.
router.post('/:weddingId/announce', requireUser, async (req, res) => {
  const { weddingId } = req.params;
  try {
    const role = await roleInWedding(db, weddingId, req.user.uid);
    if (!canEditWedding(role)) return res.status(403).json({ error: 'Only the couple can send updates for this wedding.' });
    const message = push.cleanMessage(req.body);
    if (!message) return res.status(400).json({ error: 'Add a title and a message.' });
    const id = await push.sendToWedding(admin.messaging(), weddingId, message);
    return res.json({ ok: true, id });
  } catch (error) {
    console.error('Error sending an announcement:', error);
    return res.status(500).json({ error: 'Could not send the update. Please try again.' });
  }
});

module.exports = router;
