const express = require('express');
const admin = require('firebase-admin');
const db = require('../firebase/firebase'); // also initializes firebase-admin
const {
  ROLES,
  isRole,
  canManagePeople,
  canUsePartyChat,
  PARTY_CHAT_ID,
  vendorChatId,
} = require('../lib/roles');
const {
  newInviteCode,
  normalizeInviteCode,
  looksLikeInviteCode,
  findWeddingByCode,
  isPublished,
} = require('../lib/codes');

// People in a wedding: who belongs to it, in what role, and invitations to
// join it. See docs/ROLES_AND_CHATS.md.
//
// Every route needs a signed-in account (Firebase ID token). Membership is
// only ever written here, with the Admin SDK, because joining touches two
// people's data at once (the wedding's member list and the person's own list
// of weddings) and an invitation code must be checked where the person can't
// read it. Chats themselves are read and written by the app straight to
// Firestore, guarded by firestore.rules.
//
// Data:
//   weddingApps/{weddingId}/members/{uid}
//     { uid, role, displayName, email, vendorCategory, invitedAs, joinedAt }
//   users/{uid}/weddings/{weddingId}       the person's own list, for the switcher
//     { weddingId, role, joinedAt }
//   weddingInvites/{code}                  single-use invitation, backend only
//     { code, weddingId, role, name, vendorCategory, createdBy, createdAt,
//       expiresAt, usedBy, usedAt, revokedAt }
//   weddingApps/{weddingId}/chats/{chatId} chat 'party', and 'vendor_{uid}' per vendor
//
// A wedding's id is its owner's uid (weddingApps/{uid}). The owner is always
// the couple there and can't be removed or demoted.

const router = express.Router();

// Invitation and wedding code rules: lib/codes.js.
const INVITE_DAYS = 30;
const MAX_NAME = 80;

const weddings = () => db.collection('weddingApps');
const invites = () => db.collection('weddingInvites');
const membersOf = (weddingId) => weddings().doc(weddingId).collection('members');
const chatsOf = (weddingId) => weddings().doc(weddingId).collection('chats');
const myWeddings = (uid) => db.collection('users').doc(uid).collection('weddings');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Codes are shown in groups ("ABCD-EFGH") and typed any old way.
const normalizeCode = normalizeInviteCode;

function cleanText(value, max = MAX_NAME) {
  return (value || '').toString().trim().slice(0, max);
}

function validId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && !id.includes('/');
}

function coupleNameOf(data) {
  const names = [data.brideName, data.groomName].map((n) => (n || '').trim()).filter(Boolean);
  return names.join(' & ');
}

function toMillis(ts) {
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
}

// ── Auth ────────────────────────────────────────────────────────────────────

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

// The person's role in a wedding, or null. The owner is the couple even
// before they have a member record.
async function roleIn(weddingId, uid) {
  if (weddingId === uid) return 'couple';
  const snap = await membersOf(weddingId).doc(uid).get();
  return snap.exists ? snap.data().role : null;
}

// Loads the wedding named in the URL and checks the signed-in person may
// manage its people.
async function requireCouple(req, res, next) {
  const { weddingId } = req.params;
  if (!validId(weddingId)) return res.status(404).json({ error: 'Wedding not found.' });
  try {
    const wedding = await weddings().doc(weddingId).get();
    if (!wedding.exists) return res.status(404).json({ error: 'Wedding not found.' });
    const role = await roleIn(weddingId, req.user.uid);
    if (!canManagePeople(role)) {
      return res.status(403).json({ error: 'Only the couple can manage people for this wedding.' });
    }
    req.wedding = wedding;
    req.isOwner = weddingId === req.user.uid;
    await ensureOwnerMember(wedding);
    return next();
  } catch (error) {
    console.error('Error checking wedding access:', error);
    return res.status(500).json({ error: 'Failed to check access.' });
  }
}

// ── Helpers that write ──────────────────────────────────────────────────────

async function displayNameFor(uid, token, fallback) {
  const profile = await db.collection('users').doc(uid).get();
  const name = profile.exists ? cleanText(profile.data().name) : '';
  return name || cleanText(token && token.name) || cleanText(fallback)
    || cleanText(token && token.email ? token.email.split('@')[0] : '') || 'Someone';
}

// The owner gets a member record like everyone else, so chats can show their
// name and their wedding appears in their own list.
async function ensureOwnerMember(weddingSnap) {
  const weddingId = weddingSnap.id;
  const ref = membersOf(weddingId).doc(weddingId);
  const existing = await ref.get();
  if (existing.exists) return;

  let displayName = '';
  try {
    const user = await admin.auth().getUser(weddingId);
    displayName = cleanText(user.displayName);
    if (!displayName) displayName = await displayNameFor(weddingId, { email: user.email }, '');
  } catch (error) {
    displayName = await displayNameFor(weddingId, null, coupleNameOf(weddingSnap.data() || {}));
  }

  const now = admin.firestore.FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(ref, { uid: weddingId, role: 'couple', displayName, isOwner: true, joinedAt: now });
  batch.set(myWeddings(weddingId).doc(weddingId), { weddingId, role: 'couple', joinedAt: now });
  batch.set(chatsOf(weddingId).doc(PARTY_CHAT_ID), { type: 'party', title: 'Couple & wedding party' }, { merge: true });
  await batch.commit();
}

// Chat records a member's role needs. Chats are never deleted when someone
// leaves: firestore.rules stop them reading it, and the history stays with
// the couple.
function addChatsForRole(batch, weddingId, uid, role, member) {
  if (canUsePartyChat(role)) {
    batch.set(chatsOf(weddingId).doc(PARTY_CHAT_ID), { type: 'party', title: 'Couple & wedding party' }, { merge: true });
  }
  if (role === 'vendor') {
    batch.set(chatsOf(weddingId).doc(vendorChatId(uid)), {
      type: 'vendor',
      vendorUid: uid,
      vendorName: member.displayName,
      vendorCategory: member.vendorCategory || '',
      active: true,
    }, { merge: true });
  }
}

// Marks a vendor's thread inactive when they stop being a vendor here, so the
// couple's list can hide or grey it.
function retireVendorChat(batch, weddingId, uid) {
  batch.set(chatsOf(weddingId).doc(vendorChatId(uid)), { active: false }, { merge: true });
}

function memberView(doc) {
  const d = doc.data();
  return {
    uid: d.uid || doc.id,
    role: d.role,
    displayName: d.displayName || '',
    email: d.email || '',
    vendorCategory: d.vendorCategory || '',
    isOwner: !!d.isOwner,
    joinedAt: toMillis(d.joinedAt),
  };
}

function inviteView(doc) {
  const d = doc.data();
  return {
    code: d.code || doc.id,
    role: d.role,
    name: d.name || '',
    vendorCategory: d.vendorCategory || '',
    createdAt: toMillis(d.createdAt),
    expiresAt: toMillis(d.expiresAt),
  };
}

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      console.error('members route error:', error);
      return res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  };
}

// ── The signed-in person's own weddings ─────────────────────────────────────

// Every wedding the person belongs to, with their role there: the list the
// app's wedding switcher shows.
router.get('/me', requireUser, handle(async (req, res) => {
  const { uid } = req.user;

  // Their own wedding first: make sure it's listed even if it was saved
  // before roles existed.
  const own = await weddings().doc(uid).get();
  if (own.exists) await ensureOwnerMember(own);

  const mine = await myWeddings(uid).get();
  const rows = await Promise.all(mine.docs.map(async (doc) => {
    const { weddingId, role, joinedAt } = doc.data();
    const [wedding, member] = await Promise.all([
      weddings().doc(weddingId).get(),
      membersOf(weddingId).doc(uid).get(),
    ]);
    if (!wedding.exists || !member.exists) return null; // deleted, or removed
    const data = wedding.data() || {};
    return {
      weddingId,
      role: member.data().role || role,
      displayName: member.data().displayName || '',
      isOwner: weddingId === uid,
      coupleName: coupleNameOf(data),
      appName: data.appName || '',
      websiteSlug: data.websiteSlug || '',
      weddingDate: data.weddingDate || '',
      joinedAt: toMillis(joinedAt),
    };
  }));

  const list = rows.filter(Boolean).sort((a, b) => {
    if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
    return (a.weddingDate || '9999').localeCompare(b.weddingDate || '9999');
  });
  res.json({ weddings: list, hasOwnWedding: own.exists });
}));

// What the app and the dashboard get back after joining.
function joinedView(result) {
  const wedding = result.wedding || {};
  return {
    weddingId: result.weddingId,
    role: result.role,
    isOwner: false,
    coupleName: coupleNameOf(wedding),
    appName: wedding.appName || '',
    websiteSlug: wedding.websiteSlug || '',
    weddingDate: wedding.weddingDate || '',
  };
}

// Joins a published wedding as a guest with the couple's wedding code (the
// code from the website: lib/codes.js). Someone already in the wedding keeps
// their role. Only public things come with the guest role, the same as
// opening the wedding by its code without an account.
async function joinByWeddingCode(uid, token, typed) {
  const found = await findWeddingByCode(db, typed);
  if (!found || !isPublished(found.data)) {
    throw new HttpError(404, 'That code was not found. Check it with the couple.');
  }
  const weddingId = found.id;
  if (weddingId === uid) throw new HttpError(409, 'This is your own wedding.');
  const displayName = await displayNameFor(uid, token, '');

  // Guests have no chats (lib/roles.js), so there are none to create.
  return db.runTransaction(async (tx) => {
    const weddingRef = weddings().doc(weddingId);
    const memberRef = membersOf(weddingId).doc(uid);
    const [wedding, existing] = await Promise.all([tx.get(weddingRef), tx.get(memberRef)]);
    if (!wedding.exists) throw new HttpError(404, 'That wedding no longer exists.');
    if (existing.exists) return { weddingId, role: existing.data().role, wedding: wedding.data() };

    const now = admin.firestore.FieldValue.serverTimestamp();
    const member = {
      uid,
      role: 'guest',
      displayName,
      email: (token.email || '').toLowerCase(),
      vendorCategory: '',
      invitedAs: '',
      weddingCode: wedding.data().websiteSlug || '',
      joinedAt: now,
    };
    tx.set(memberRef, member);
    tx.set(myWeddings(uid).doc(weddingId), { weddingId, role: 'guest', joinedAt: now });
    return { weddingId, role: 'guest', wedding: wedding.data() };
  });
}

// Joins a wedding with an invitation code (the role on the invitation) or
// with the couple's wedding code (as a guest). Rules for both: lib/codes.js.
router.post('/join', requireUser, handle(async (req, res) => {
  const { uid } = req.user;
  const typed = req.body && req.body.code;
  if (!String(typed || '').trim()) throw new HttpError(400, 'Enter the code the couple sent you.');
  const code = normalizeCode(typed);

  // Outside the transaction: reads only the joiner's own profile.
  const inviteSnap = looksLikeInviteCode(typed) ? await invites().doc(code).get() : null;
  if (!inviteSnap || !inviteSnap.exists) {
    const joined = await joinByWeddingCode(uid, req.user, typed);
    return res.json({ wedding: joinedView(joined) });
  }
  const fallbackName = inviteSnap.data().name;
  const displayName = await displayNameFor(uid, req.user, fallbackName);

  const result = await db.runTransaction(async (tx) => {
    const inviteRef = invites().doc(code);
    const invite = await tx.get(inviteRef);
    if (!invite.exists) throw new HttpError(404, 'That invitation code was not found. Check it with the couple.');
    const inv = invite.data();
    if (inv.revokedAt) throw new HttpError(410, 'That invitation was cancelled. Ask the couple for a new one.');
    if (inv.usedBy && inv.usedBy !== uid) throw new HttpError(410, 'That invitation has already been used. Ask the couple for a new one.');
    if (toMillis(inv.expiresAt) && toMillis(inv.expiresAt) < Date.now()) {
      throw new HttpError(410, 'That invitation has expired. Ask the couple for a new one.');
    }

    const { weddingId } = inv;
    const weddingRef = weddings().doc(weddingId);
    const memberRef = membersOf(weddingId).doc(uid);
    const [wedding, existing] = await Promise.all([tx.get(weddingRef), tx.get(memberRef)]);
    if (!wedding.exists) throw new HttpError(404, 'That wedding no longer exists.');
    if (weddingId === uid) throw new HttpError(409, 'This is your own wedding.');
    if (existing.exists) {
      if (inv.usedBy === uid) return { weddingId, role: existing.data().role, wedding: wedding.data() };
      throw new HttpError(409, `You're already in this wedding as ${existing.data().role.replace('_', ' ')}. Ask the couple to change your role.`);
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    const member = {
      uid,
      role: inv.role,
      displayName,
      email: (req.user.email || '').toLowerCase(),
      vendorCategory: inv.role === 'vendor' ? (inv.vendorCategory || '') : '',
      invitedAs: inv.name || '',
      inviteCode: code,
      joinedAt: now,
    };
    tx.set(memberRef, member);
    tx.set(myWeddings(uid).doc(weddingId), { weddingId, role: inv.role, joinedAt: now });
    tx.update(inviteRef, { usedBy: uid, usedAt: now });
    // Chat records are created after; a transaction can't take a batch.
    return { weddingId, role: inv.role, wedding: wedding.data(), member };
  });

  if (result.member) {
    const batch = db.batch();
    addChatsForRole(batch, result.weddingId, uid, result.role, result.member);
    await batch.commit();
  }

  return res.json({ wedding: joinedView(result) });
}));

// Before the app deletes an account: takes the person out of every wedding
// they belong to and, if they made a wedding, removes its people, invitations
// and chats. (Messages they sent in other weddings' chats stay there; see
// docs/ROLES_AND_CHATS.md, open questions.)
router.post('/me/delete-data', requireUser, handle(async (req, res) => {
  const { uid } = req.user;
  const mine = await myWeddings(uid).get();
  for (const doc of mine.docs) {
    if (doc.id === uid) continue;
    await removeMember(doc.id, uid).catch((error) => {
      if (!(error instanceof HttpError)) throw error;
    });
    await doc.ref.delete();
  }

  const ownMembers = await membersOf(uid).get();
  const batch = db.batch();
  ownMembers.docs.forEach((m) => batch.delete(myWeddings(m.id).doc(uid)));
  const ownInvites = await invites().where('weddingId', '==', uid).get();
  ownInvites.docs.forEach((i) => batch.delete(i.ref));
  await batch.commit();
  await db.recursiveDelete(chatsOf(uid));
  await db.recursiveDelete(membersOf(uid));
  res.json({ ok: true });
}));

// Leaves a wedding. The owner can't leave their own.
router.post('/:weddingId/leave', requireUser, handle(async (req, res) => {
  const { uid } = req.user;
  const { weddingId } = req.params;
  if (!validId(weddingId)) throw new HttpError(404, 'Wedding not found.');
  if (weddingId === uid) throw new HttpError(400, "You can't leave your own wedding.");
  await removeMember(weddingId, uid);
  res.json({ ok: true });
}));

async function removeMember(weddingId, uid) {
  const ref = membersOf(weddingId).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, 'That person is not in this wedding.');
  const batch = db.batch();
  batch.delete(ref);
  batch.delete(myWeddings(uid).doc(weddingId));
  if (snap.data().role === 'vendor') retireVendorChat(batch, weddingId, uid);
  await batch.commit();
}

// ── The couple: people and invitations ──────────────────────────────────────

router.get('/:weddingId/people', requireUser, requireCouple, handle(async (req, res) => {
  const { weddingId } = req.params;
  const [members, pending] = await Promise.all([
    membersOf(weddingId).get(),
    invites().where('weddingId', '==', weddingId).get(),
  ]);
  const now = Date.now();
  const open = pending.docs.filter((d) => {
    const v = d.data();
    return !v.usedBy && !v.revokedAt && !(toMillis(v.expiresAt) && toMillis(v.expiresAt) < now);
  });
  const order = (r) => ROLES.indexOf(r);
  res.json({
    members: members.docs.map(memberView).sort((a, b) => order(a.role) - order(b.role)
      || a.displayName.localeCompare(b.displayName)),
    invites: open.map(inviteView).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
  });
}));

// Creates a single-use invitation. The couple share the code however they
// like; the person signs in to the app and enters it.
router.post('/:weddingId/invites', requireUser, requireCouple, handle(async (req, res) => {
  const { weddingId } = req.params;
  const role = req.body && req.body.role;
  if (!isRole(role)) throw new HttpError(400, `Role must be one of: ${ROLES.join(', ')}.`);
  if (role === 'couple' && !req.isOwner) throw new HttpError(403, 'Only the account that made the wedding can add someone as the couple.');
  const name = cleanText(req.body.name);
  const vendorCategory = role === 'vendor' ? cleanText(req.body.vendorCategory, 40) : '';

  const now = admin.firestore.Timestamp.now();
  const expiresAt = admin.firestore.Timestamp.fromMillis(now.toMillis() + INVITE_DAYS * 24 * 3600 * 1000);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newInviteCode();
    try {
      await invites().doc(code).create({
        code, weddingId, role, name, vendorCategory,
        createdBy: req.user.uid, createdAt: now, expiresAt,
        usedBy: null, usedAt: null, revokedAt: null,
      });
      return res.status(201).json({ invite: { code, role, name, vendorCategory, createdAt: now.toMillis(), expiresAt: expiresAt.toMillis() } });
    } catch (error) {
      if (error.code !== 6) throw error; // 6 = ALREADY_EXISTS: try another code
    }
  }
  throw new HttpError(500, 'Could not make an invitation code. Please try again.');
}));

router.post('/:weddingId/invites/:code/revoke', requireUser, requireCouple, handle(async (req, res) => {
  const ref = invites().doc(normalizeCode(req.params.code));
  const snap = await ref.get();
  if (!snap.exists || snap.data().weddingId !== req.params.weddingId) throw new HttpError(404, 'Invitation not found.');
  if (snap.data().usedBy) throw new HttpError(409, 'That invitation was already used. Remove the person instead.');
  await ref.update({ revokedAt: admin.firestore.FieldValue.serverTimestamp() });
  res.json({ ok: true });
}));

// Changes someone's role, e.g. a guest who becomes a bridesmaid.
router.post('/:weddingId/members/:uid/role', requireUser, requireCouple, handle(async (req, res) => {
  const { weddingId, uid } = req.params;
  const role = req.body && req.body.role;
  if (!isRole(role)) throw new HttpError(400, `Role must be one of: ${ROLES.join(', ')}.`);
  if (!validId(uid)) throw new HttpError(404, 'That person is not in this wedding.');
  if (uid === weddingId) throw new HttpError(400, 'The account that made the wedding is always the couple.');

  const ref = membersOf(weddingId).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, 'That person is not in this wedding.');
  const before = snap.data();
  if ((role === 'couple' || before.role === 'couple') && !req.isOwner) {
    throw new HttpError(403, 'Only the account that made the wedding can change who is the couple.');
  }
  if (before.role === role) return res.json({ member: memberView(snap) });

  const vendorCategory = role === 'vendor' ? cleanText(req.body.vendorCategory || before.vendorCategory, 40) : '';
  const batch = db.batch();
  batch.update(ref, { role, vendorCategory });
  batch.set(myWeddings(uid).doc(weddingId), { role }, { merge: true });
  if (before.role === 'vendor') retireVendorChat(batch, weddingId, uid);
  addChatsForRole(batch, weddingId, uid, role, { ...before, vendorCategory });
  await batch.commit();

  res.json({ member: memberView(await ref.get()) });
}));

router.post('/:weddingId/members/:uid/remove', requireUser, requireCouple, handle(async (req, res) => {
  const { weddingId, uid } = req.params;
  if (!validId(uid)) throw new HttpError(404, 'That person is not in this wedding.');
  if (uid === weddingId) throw new HttpError(400, "The account that made the wedding can't be removed.");
  const snap = await membersOf(weddingId).doc(uid).get();
  if (snap.exists && snap.data().role === 'couple' && !req.isOwner) {
    throw new HttpError(403, 'Only the account that made the wedding can remove the couple.');
  }
  await removeMember(weddingId, uid);
  res.json({ ok: true });
}));

module.exports = router;
module.exports.normalizeCode = normalizeCode;
module.exports.newInviteCode = newInviteCode;
