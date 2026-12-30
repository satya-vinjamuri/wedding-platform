// The codes people type to reach a wedding, in one place. The website and
// the mobile app don't keep their own copies of these rules: they send what
// the person typed to the backend, which applies the rules here.
//
// Two kinds of code:
//
//   Wedding code (weddingApps/{id}.websiteSlug): the couple choose it on the
//     website (Getting started). Lower-case letters, digits and dashes, any
//     length. Guests use it to find the wedding on the site and in the app,
//     and can join the wedding with it as a guest. Older weddings got a code
//     from both full names and the month (web/src/lib/generateSlug.ts) that
//     can hold other characters, so lookups also try the code as typed,
//     lower-cased.
//
//   Invitation code (weddingInvites/{code}): made by the backend for one
//     person and one role (routes/members.js). 8 characters from
//     INVITE_ALPHABET, shown as "ABCD-EFGH", typed in any case with or
//     without the dash.
//
// Used by routes/codes.js (/api/codes), routes/members.js (joining) and
// routes/wedding.js (the public site).

const crypto = require('crypto');

const INVITE_LENGTH = 8;
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L

// What the website lets a couple type for their wedding code. No length
// limit: the website has none.
const WEDDING_CODE_CHARS = 'a-z0-9-';

function asText(value) {
  return value === undefined || value === null ? '' : String(value);
}

// ── Invitation codes ───────────────────────────────────────────────────────

function newInviteCode() {
  let code = '';
  for (let i = 0; i < INVITE_LENGTH; i += 1) {
    code += INVITE_ALPHABET[crypto.randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

// "abcd-efgh", " ABCD EFGH " -> "ABCDEFGH".
function normalizeInviteCode(value) {
  return asText(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// Whether the text could be an invitation code (not whether one exists).
function looksLikeInviteCode(value) {
  const code = normalizeInviteCode(value);
  return code.length === INVITE_LENGTH && [...code].every((c) => INVITE_ALPHABET.includes(c));
}

// ── Wedding codes ──────────────────────────────────────────────────────────

// The same change the website makes as the couple type their code:
// lower case, spaces to dashes, anything else dropped.
// " Priya and Arjun! " -> "priya-and-arjun".
function normalizeWeddingCode(value) {
  return asText(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(new RegExp(`[^${WEDDING_CODE_CHARS}]`, 'g'), '');
}

function isValidWeddingCode(value) {
  const code = asText(value);
  return code.length > 0 && code === normalizeWeddingCode(code);
}

// The websiteSlug values to look for, best first: the code as the website
// would save it, then (for older name-based codes) as typed, lower-cased.
function weddingCodeCandidates(value) {
  const typed = asText(value).trim().toLowerCase().replace(/\s+/g, '-');
  return [...new Set([normalizeWeddingCode(value), typed])].filter(Boolean);
}

// Published sites are public. Sites published before the isPublished flag
// existed have no flag and stay public (as web/src/lib/publicWedding.ts).
function isPublished(data) {
  return typeof (data || {}).isPublished === 'boolean' ? data.isPublished : true;
}

// The wedding with this code, or null: { id, data }. Firestore reads only.
async function findWeddingByCode(db, value) {
  for (const code of weddingCodeCandidates(value)) {
    const snap = await db.collection('weddingApps').where('websiteSlug', '==', code).limit(1).get();
    if (!snap.empty) return { id: snap.docs[0].id, data: snap.docs[0].data() };
  }
  return null;
}

// Whether another wedding already has this code. weddingId is the wedding
// asking, which may keep its own code.
async function isWeddingCodeTaken(db, code, weddingId) {
  const snap = await db.collection('weddingApps').where('websiteSlug', '==', code).limit(2).get();
  return snap.docs.some((d) => d.id !== weddingId);
}

module.exports = {
  INVITE_LENGTH,
  INVITE_ALPHABET,
  WEDDING_CODE_CHARS,
  newInviteCode,
  normalizeInviteCode,
  looksLikeInviteCode,
  normalizeWeddingCode,
  isValidWeddingCode,
  weddingCodeCandidates,
  isPublished,
  findWeddingByCode,
  isWeddingCodeTaken,
};
