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
// Name search (searchWeddingsByNames): guests who don't have the code find a
// published wedding by the couple's names and the wedding month. Partial
// names, any case, accents ignored, either partner's name in either box.
// Older name-based codes are still found by building that code.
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
// existed are live once completed: the same rule as isLive in
// web/src/lib/publicWedding.ts and WeddingConfig.isPublished in the app.
function isPublished(data) {
  const d = data || {};
  if (typeof d.isPublished === 'boolean') return d.isPublished;
  return !!(d.formCompleted || d.isSubmitted);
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

// ── Name search ────────────────────────────────────────────────────────────

const MAX_RESULTS = 10;
// Weddings read for one month before names are matched. Far more than any
// month holds today; a cap keeps one search cheap.
const MAX_SCANNED = 1000;

// Lower case, accents dropped, split into words: "Zoë O'Brien" -> ["zoe", "obrien"].
function nameWords(value) {
  return asText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// "2027", "6" -> { year: 2027, month: 6 }, or null.
function parseMonth(year, month) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || y < 1900 || y > 2200 || !Number.isInteger(m) || m < 1 || m > 12) return null;
  return { year: y, month: m };
}

// The code older weddings got from both full names and the month
// (web/src/lib/generateSlug.ts): "priya-shah-arjun-rao-2027-06".
function legacyNameCode(bride, groom, year, month) {
  const norm = (s) => asText(s).trim().toLowerCase().replace(/\s+/g, '-');
  return `${norm(bride)}-${norm(groom)}-${year}-${String(month).padStart(2, '0')}`;
}

// Every word typed starts a word of the couple's names, in any order and in
// either box: "pri", "rao" find Priya Shah & Arjun Rao.
function namesMatch(typedWords, data) {
  const words = [...nameWords(data.brideName), ...nameWords(data.groomName)];
  return typedWords.every((t) => words.some((w) => w.startsWith(t)));
}

// What a guest sees in the list: enough to recognise the couple, and the
// code that opens the wedding. A password-protected site keeps its place.
function searchResult(data) {
  const names = [data.brideName, data.groomName].map((n) => asText(n).trim()).filter(Boolean);
  return {
    code: data.websiteSlug,
    coupleName: names.join(' & '),
    weddingDate: asText(data.weddingDate),
    location: data.enablePassword ? '' : asText(data.weddingLocation).trim(),
  };
}

/**
 * Published weddings in that month whose couple's names match, best first:
 * { results: [...], tooBroad }. bride and groom are what the guest typed
 * (either may be empty, but at least two letters in all).
 */
async function searchWeddingsByNames(db, { bride, groom, year, month }) {
  const when = parseMonth(year, month);
  const typed = [...nameWords(bride), ...nameWords(groom)];
  if (!when || typed.join('').length < 2) return { results: [], tooBroad: false };

  const mm = String(when.month).padStart(2, '0');
  const snap = await db.collection('weddingApps')
    .where('weddingDate', '>=', `${when.year}-${mm}-01`)
    .where('weddingDate', '<=', `${when.year}-${mm}-31`)
    .limit(MAX_SCANNED)
    .get();

  const found = new Map();
  for (const doc of snap.docs) {
    const data = doc.data();
    if (!data.websiteSlug || !isPublished(data) || !namesMatch(typed, data)) continue;
    found.set(doc.id, data);
  }

  // An older wedding whose code was made from the names, whatever its date says.
  if (asText(bride).trim() && asText(groom).trim()) {
    const legacy = await findWeddingByCode(db, legacyNameCode(bride, groom, when.year, when.month));
    if (legacy && legacy.data.websiteSlug && isPublished(legacy.data)) found.set(legacy.id, legacy.data);
  }

  // Whole-word matches first, then by date and name.
  const exactness = (d) => {
    const words = [...nameWords(d.brideName), ...nameWords(d.groomName)];
    return typed.filter((t) => words.includes(t)).length;
  };
  const sorted = [...found.values()].sort((a, b) =>
    exactness(b) - exactness(a)
    || asText(a.weddingDate).localeCompare(asText(b.weddingDate))
    || asText(a.brideName).localeCompare(asText(b.brideName)));
  return { results: sorted.slice(0, MAX_RESULTS).map(searchResult), tooBroad: sorted.length > MAX_RESULTS };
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
  nameWords,
  legacyNameCode,
  searchWeddingsByNames,
};
