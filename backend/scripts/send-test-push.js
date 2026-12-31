#!/usr/bin/env node
// Sends a test push to one person's phones, or checks the setup.
//
//   node scripts/send-test-push.js you@example.com   # their registered phones
//   node scripts/send-test-push.js --token <fcm-token>
//   node scripts/send-test-push.js --check           # dry run, delivers nothing
//
// Uses the backend's service account (firebase/firebase.js). The person must
// have opened the app signed in, so their phone is registered.
const admin = require('firebase-admin');
const db = require('../firebase/firebase');
const push = require('../lib/push');

const message = { title: 'WedDesigner test', body: 'Test notification from the command line' };

async function main() {
  const [arg, value] = process.argv.slice(2);
  const messaging = admin.messaging();
  if (!arg) {
    console.log('Usage: node scripts/send-test-push.js <email> | --token <token> | --check');
    process.exit(1);
  }
  if (arg === '--check') {
    // Validates the credentials and that FCM is on for the project.
    const id = await messaging.send(push.buildMessage({ topic: 'setup-check' }, message), true);
    console.log('FCM accepted a dry-run message:', id);
    return;
  }
  if (arg === '--token') {
    const id = await messaging.send(push.buildMessage({ token: value }, message));
    console.log('Sent:', id);
    return;
  }
  const user = await admin.auth().getUserByEmail(arg);
  const result = await push.sendToUser(db, messaging, user.uid, message);
  if (result.devices === 0) console.log('No phones registered for that account yet: open the app signed in, allow notifications, then try again.');
  else console.log(`Sent to ${result.sent} of ${result.devices} phone(s); ${result.failed} failed.`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error('Failed:', e.errorInfo ? `${e.errorInfo.code}: ${e.errorInfo.message}` : e.message);
  process.exit(1);
});
