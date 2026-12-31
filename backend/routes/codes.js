const express = require('express');
const db = require('../firebase/firebase');
const codes = require('../lib/codes');

// Codes people type to reach a wedding (rules in lib/codes.js). Public: what
// these return is already public on the couple's published site.
//
//   GET  /api/codes/rules           the rules, for showing hints
//   GET  /api/codes/search?bride=&groom=&year=&month=
//                                   published weddings by the couple's names
//                                   and wedding month: { results, tooBroad }
//   GET  /api/codes/:code           what a typed code opens (guest "Find your
//                                   wedding" on the site and in the app)
//   POST /api/codes/check           { code, weddingId } -> { code (as the
//                                   rules write it), valid (already written
//                                   that way), available (no other wedding
//                                   has the code as sent) }. Website, before
//                                   saving or publishing.

const router = express.Router();

router.get('/rules', (req, res) => {
  res.json({
    weddingCode: { chars: codes.WEDDING_CODE_CHARS, maxLength: null },
    inviteCode: { length: codes.INVITE_LENGTH, alphabet: codes.INVITE_ALPHABET },
  });
});

router.post('/check', async (req, res) => {
  const body = req.body || {};
  const code = codes.normalizeWeddingCode(body.code);
  // As sent: an older wedding keeps a name-based code the rules wouldn't
  // write today, and must still be able to save it.
  const sent = String(body.code || '').trim();
  const weddingId = typeof body.weddingId === 'string' ? body.weddingId : '';
  if (!sent) return res.json({ code, valid: false, available: false });
  try {
    const taken = await codes.isWeddingCodeTaken(db, sent, weddingId);
    return res.json({ code, valid: codes.isValidWeddingCode(body.code), available: !taken });
  } catch (error) {
    console.error('Error checking a wedding code:', error);
    return res.status(500).json({ error: 'Could not check that code. Please try again.' });
  }
});

// Guests without the code: the couple's names (partial, any case, either
// box) and the month. Each result has the code that opens the wedding.
router.get('/search', async (req, res) => {
  const q = req.query || {};
  const text = (v) => (typeof v === 'string' ? v.slice(0, 120) : '');
  try {
    const found = await codes.searchWeddingsByNames(db, {
      bride: text(q.bride), groom: text(q.groom), year: text(q.year), month: text(q.month),
    });
    return res.json(found);
  } catch (error) {
    console.error('Error searching weddings by name:', error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// { kind: 'wedding', code, coupleName }: a published wedding; open it by code.
// { kind: 'invite', code }: an invitation code; sign in and join with it.
router.get('/:code', async (req, res) => {
  const typed = req.params.code;
  try {
    const wedding = await codes.findWeddingByCode(db, typed);
    if (wedding && codes.isPublished(wedding.data)) {
      const names = [wedding.data.brideName, wedding.data.groomName].map((n) => (n || '').trim()).filter(Boolean);
      return res.json({ kind: 'wedding', code: wedding.data.websiteSlug, coupleName: names.join(' & ') });
    }
    if (codes.looksLikeInviteCode(typed)) {
      return res.json({ kind: 'invite', code: codes.normalizeInviteCode(typed) });
    }
    return res.status(404).json({ error: 'No wedding found for that code.' });
  } catch (error) {
    console.error('Error looking up a code:', error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
