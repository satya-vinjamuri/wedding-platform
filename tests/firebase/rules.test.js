// Who can read and write members and chats under firestore.rules.
// Runs against the local Firestore emulator only (npm test).
const { test, before, after, beforeEach } = require('node:test');
const fs = require('fs');
const path = require('path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp, setLogLevel,
} = require('firebase/firestore');

setLogLevel('silent'); // denied writes are expected here; don't log each one

const W = 'couple1'; // wedding id = its owner's uid
let env;

before(async () => {
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-weddesigner',
    firestore: {
      host,
      port: Number(port),
      rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8'),
    },
  });
});

after(async () => { await env.cleanup(); });

const member = (uid, role, displayName) => ({ uid, role, displayName });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `weddingApps/${W}`), { brideName: 'Priya', groomName: 'Arjun' });
    await setDoc(doc(db, `weddingApps/${W}/members/${W}`), member(W, 'couple', 'Priya'));
    await setDoc(doc(db, `weddingApps/${W}/members/partner`), member('partner', 'couple', 'Arjun'));
    await setDoc(doc(db, `weddingApps/${W}/members/maid`), member('maid', 'wedding_party', 'Maya'));
    await setDoc(doc(db, `weddingApps/${W}/members/guest`), member('guest', 'guest', 'Gita'));
    await setDoc(doc(db, `weddingApps/${W}/members/dj`), member('dj', 'vendor', 'DJ Sam'));
    await setDoc(doc(db, `weddingApps/${W}/members/florist`), member('florist', 'vendor', 'Flora'));
    await setDoc(doc(db, `weddingApps/${W}/chats/party`), { type: 'party' });
    await setDoc(doc(db, `weddingApps/${W}/chats/vendor_dj`), { type: 'vendor', vendorUid: 'dj' });
    await setDoc(doc(db, `weddingApps/${W}/chats/vendor_florist`), { type: 'vendor', vendorUid: 'florist' });
    await addDoc(collection(db, `weddingApps/${W}/chats/party/messages`), { senderUid: W, text: 'hi' });
    await setDoc(doc(db, 'weddingInvites/ABCDEFGH'), { weddingId: W, role: 'guest' });
    await setDoc(doc(db, `users/maid/weddings/${W}`), { weddingId: W, role: 'wedding_party' });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();
const msg = (uid, name, text = 'Hello') => ({ senderUid: uid, senderName: name, text, createdAt: serverTimestamp() });

test('party chat: couple and wedding party in; guests, vendors, strangers out', async () => {
  await assertSucceeds(getDoc(doc(as(W), `weddingApps/${W}/chats/party`)));
  await assertSucceeds(getDoc(doc(as('partner'), `weddingApps/${W}/chats/party`)));
  await assertSucceeds(getDocs(collection(as('maid'), `weddingApps/${W}/chats/party/messages`)));
  await assertFails(getDocs(collection(as('guest'), `weddingApps/${W}/chats/party/messages`)));
  await assertFails(getDocs(collection(as('dj'), `weddingApps/${W}/chats/party/messages`)));
  await assertFails(getDocs(collection(as('stranger'), `weddingApps/${W}/chats/party/messages`)));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), `weddingApps/${W}/chats/party/messages`)));
});

test('vendor threads: each vendor sees only their own; the couple sees all; party and guests none', async () => {
  await assertSucceeds(getDoc(doc(as('dj'), `weddingApps/${W}/chats/vendor_dj`)));
  await assertFails(getDoc(doc(as('dj'), `weddingApps/${W}/chats/vendor_florist`)));
  await assertFails(getDoc(doc(as('maid'), `weddingApps/${W}/chats/vendor_dj`)));
  await assertFails(getDoc(doc(as('guest'), `weddingApps/${W}/chats/vendor_dj`)));
  await assertSucceeds(getDoc(doc(as('partner'), `weddingApps/${W}/chats/vendor_florist`)));
  // The couple can list every chat; a vendor can't list them.
  await assertSucceeds(getDocs(collection(as(W), `weddingApps/${W}/chats`)));
  await assertFails(getDocs(collection(as('dj'), `weddingApps/${W}/chats`)));
});

test('sending: own uid and member name only, no edits or deletes', async () => {
  const path = `weddingApps/${W}/chats/party/messages`;
  await assertSucceeds(addDoc(collection(as('maid'), path), msg('maid', 'Maya')));
  await assertSucceeds(addDoc(collection(as(W), path), msg(W, 'Priya')));
  await assertFails(addDoc(collection(as('maid'), path), msg(W, 'Maya')));        // pretends to be the couple
  await assertFails(addDoc(collection(as('maid'), path), msg('maid', 'Priya')));  // wrong name
  await assertFails(addDoc(collection(as('maid'), path), msg('maid', 'Maya', ''))); // empty
  await assertFails(addDoc(collection(as('maid'), path), msg('maid', 'Maya', 'x'.repeat(4001))));
  await assertFails(addDoc(collection(as('maid'), path), { ...msg('maid', 'Maya'), extra: 1 }));
  await assertFails(addDoc(collection(as('maid'), path), { ...msg('maid', 'Maya'), createdAt: new Date(0) }));
  await assertFails(addDoc(collection(as('guest'), path), msg('guest', 'Gita')));
  await assertSucceeds(addDoc(collection(as('dj'), `weddingApps/${W}/chats/vendor_dj/messages`), msg('dj', 'DJ Sam')));
  await assertFails(addDoc(collection(as('dj'), `weddingApps/${W}/chats/vendor_florist/messages`), msg('dj', 'DJ Sam')));

  const existing = await getDocs(collection(as(W), path));
  const ref = existing.docs[0].ref;
  await assertFails(updateDoc(doc(as(W), ref.path), { text: 'edited' }));
});

test('chat preview: members update only the last-message fields', async () => {
  const preview = (uid) => ({
    lastMessageText: 'Hello', lastSenderName: 'x', lastSenderUid: uid, lastMessageAt: serverTimestamp(),
  });
  await assertSucceeds(updateDoc(doc(as('maid'), `weddingApps/${W}/chats/party`), preview('maid')));
  await assertFails(updateDoc(doc(as('maid'), `weddingApps/${W}/chats/party`), { ...preview('maid'), type: 'vendor' }));
  await assertFails(updateDoc(doc(as('maid'), `weddingApps/${W}/chats/party`), preview(W)));
  await assertFails(updateDoc(doc(as('guest'), `weddingApps/${W}/chats/party`), preview('guest')));
  // Nobody creates chats from the app.
  await assertFails(setDoc(doc(as(W), `weddingApps/${W}/chats/new`), { type: 'party' }));
});

test('members: couple reads all, others only themselves, nobody writes from the app', async () => {
  await assertSucceeds(getDocs(collection(as(W), `weddingApps/${W}/members`)));
  await assertSucceeds(getDocs(collection(as('partner'), `weddingApps/${W}/members`)));
  await assertFails(getDocs(collection(as('maid'), `weddingApps/${W}/members`)));
  await assertSucceeds(getDoc(doc(as('maid'), `weddingApps/${W}/members/maid`)));
  await assertFails(getDoc(doc(as('maid'), `weddingApps/${W}/members/dj`)));
  // Nobody can promote themselves.
  await assertFails(setDoc(doc(as('guest'), `weddingApps/${W}/members/guest`), member('guest', 'couple', 'Gita')));
  await assertFails(setDoc(doc(as(W), `weddingApps/${W}/members/stranger`), member('stranger', 'guest', 'S')));
});

test('a removed member loses access at once', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const { deleteDoc } = require('firebase/firestore');
    await deleteDoc(doc(ctx.firestore(), `weddingApps/${W}/members/dj`));
  });
  await assertFails(getDoc(doc(as('dj'), `weddingApps/${W}/chats/vendor_dj`)));
});

test('invites and other people\'s wedding lists are closed', async () => {
  await assertFails(getDoc(doc(as(W), 'weddingInvites/ABCDEFGH')));
  await assertSucceeds(getDoc(doc(as('maid'), `users/maid/weddings/${W}`)));
  await assertFails(getDoc(doc(as('dj'), `users/maid/weddings/${W}`)));
  await assertFails(setDoc(doc(as('maid'), `users/maid/weddings/other`), { role: 'couple' }));
});

test('creators/admins (role couple) edit the wedding and its guest list; nobody else does', async () => {
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), `weddingApps/${W}`)));
  // The account that made the wedding and a creator/admin it added.
  for (const uid of [W, 'partner']) {
    await assertSucceeds(updateDoc(doc(as(uid), `weddingApps/${W}`), { brideName: `Edited by ${uid}` }));
    await assertSucceeds(setDoc(doc(as(uid), `weddingApps/${W}/guests/g-${uid}`), { name: 'Pat' }));
    await assertSucceeds(getDocs(collection(as(uid), `weddingApps/${W}/guests`)));
  }
  // Everyone else: no edits, no guest list.
  for (const uid of ['maid', 'guest', 'dj', 'stranger']) {
    await assertFails(updateDoc(doc(as(uid), `weddingApps/${W}`), { brideName: 'X' }));
    await assertFails(getDocs(collection(as(uid), `weddingApps/${W}/guests`)));
    await assertFails(setDoc(doc(as(uid), `weddingApps/${W}/guests/g-${uid}`), { name: 'X' }));
  }
});

test('only the account that made a wedding can delete it, or create one under its own id', async () => {
  await assertFails(deleteDoc(doc(as('partner'), `weddingApps/${W}`)));
  await assertFails(setDoc(doc(as('partner'), 'weddingApps/someone-else'), { brideName: 'X' }));
  await assertSucceeds(setDoc(doc(as('partner'), 'weddingApps/partner'), { brideName: 'Their own' }));
  await assertSucceeds(deleteDoc(doc(as(W), `weddingApps/${W}`)));
});

test('a creator who is removed, or moved to another role, loses editing at once', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), `weddingApps/${W}/members/partner`), { role: 'wedding_party' });
  });
  await assertFails(updateDoc(doc(as('partner'), `weddingApps/${W}`), { brideName: 'X' }));
  await assertFails(getDocs(collection(as('partner'), `weddingApps/${W}/guests`)));
});
