// Gift registry on WedDesigner.
//
// The couple's gifts are the wedding's registryItems (saved with the rest of
// the wedding). When a guest buys one from the store, they mark it here so
// nobody buys it twice. Those marks live in weddingApps/{id}/registryClaims,
// written only by this server (the Firestore rules deny every client).
//
//   GET    /w/:weddingId/claims        guests: how many of each gift are bought
//   POST   /w/:weddingId/claim         guests: "I bought this"
//   GET    /mine/claims                couple: who bought what
//   DELETE /mine/claims/:claimId       couple: undo a mark
//   POST   /mine/preview               couple: read a product link
//   GET    /mine/amazon/search?q=      couple: search Amazon (when set up)

const express = require('express');
const db = require('../firebase/firebase');
const { requireOwner, getWeddingById, isLive } = require('./rsvp');
const { previewLink } = require('../lib/linkPreview');
const amazon = require('../lib/amazonCreators');

const router = express.Router();

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function itemsOf(data) {
  return (Array.isArray(data.registryItems) ? data.registryItems : []).filter((i) => i && typeof i.id === 'string' && i.id);
}

// Funds take any number of gifts; items stop at the number the couple wants.
const wanted = (item) => (item.kind === 'fund' ? Infinity : Math.max(1, Math.floor(Number(item.quantity) || 1)));

function countClaims(docs) {
  const counts = {};
  for (const d of docs) {
    const c = d.data();
    counts[c.itemId] = (counts[c.itemId] || 0) + (Number(c.quantity) || 1);
  }
  return counts;
}

async function liveWedding(req, res) {
  const wedding = await getWeddingById(req.params.weddingId);
  if (!wedding || !isLive(wedding.data)) {
    res.status(404).json({ error: "We couldn't find this wedding. Check the link with the couple." });
    return null;
  }
  return wedding;
}

router.get('/w/:weddingId/claims', async (req, res) => {
  try {
    const wedding = await liveWedding(req, res);
    if (!wedding) return;
    const snap = await wedding.ref.collection('registryClaims').get();
    // Counts only: guests don't see who gave what.
    res.json({ counts: countClaims(snap.docs) });
  } catch (error) {
    console.error('Error loading registry claims:', error);
    res.status(500).json({ error: 'Failed to load the registry.' });
  }
});

router.post('/w/:weddingId/claim', async (req, res) => {
  const itemId = clean(req.body?.itemId, 100);
  const name = clean(req.body?.name, 80);
  const note = clean(req.body?.note, 500);
  const quantity = Math.floor(Number(req.body?.quantity) || 1);
  if (!itemId) return res.status(400).json({ error: 'Which gift?' });
  if (!name) return res.status(400).json({ error: 'Add your name so the couple knows who to thank.' });
  if (quantity < 1 || quantity > 20) return res.status(400).json({ error: 'Choose how many you bought.' });

  try {
    const wedding = await liveWedding(req, res);
    if (!wedding) return;
    const item = itemsOf(wedding.data).find((i) => i.id === itemId);
    if (!item) return res.status(404).json({ error: 'That gift is no longer on the registry.' });

    const claims = wedding.ref.collection('registryClaims');
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(claims.where('itemId', '==', itemId));
      const bought = countClaims(snap.docs)[itemId] || 0;
      const left = wanted(item) - bought;
      if (left <= 0) return { error: 'Someone has already bought this one. Thank you for checking!', status: 409 };
      if (quantity > left) return { error: `Only ${left} still needed.`, status: 409 };
      const ref = claims.doc();
      tx.set(ref, { itemId, itemTitle: clean(item.title, 200), name, note, quantity, createdAt: new Date().toISOString() });
      return { bought: bought + quantity };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ ok: true, itemId, bought: result.bought });
  } catch (error) {
    console.error('Error saving registry claim:', error);
    res.status(500).json({ error: "That didn't go through. Please try again." });
  }
});

router.get('/mine/claims', requireOwner, async (req, res) => {
  try {
    const snap = await req.weddingRef.collection('registryClaims').get();
    const claims = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    res.json({ claims, counts: countClaims(snap.docs) });
  } catch (error) {
    console.error('Error loading registry claims:', error);
    res.status(500).json({ error: 'Failed to load who bought what.' });
  }
});

router.delete('/mine/claims/:claimId', requireOwner, async (req, res) => {
  const claimId = clean(req.params.claimId, 200);
  if (!claimId || claimId.includes('/')) return res.status(404).json({ error: 'Not found.' });
  try {
    await req.weddingRef.collection('registryClaims').doc(claimId).delete();
    res.json({ ok: true });
  } catch (error) {
    console.error('Error removing registry claim:', error);
    res.status(500).json({ error: 'Failed to remove it.' });
  }
});

router.post('/mine/preview', requireOwner, async (req, res) => {
  const url = clean(req.body?.url, 2000);
  if (!url) return res.status(400).json({ error: 'Paste a link to the gift.' });
  try {
    const preview = await previewLink(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    res.json({ ...preview, url: amazon.withPartnerTag(preview.url) });
  } catch (error) {
    // Many stores block automatic reads; the couple can still fill it in.
    res.status(422).json({ error: `We couldn't read that page: ${error.message} You can fill in the details yourself.` });
  }
});

router.get('/mine/amazon/search', requireOwner, async (req, res) => {
  if (!amazon.isEnabled()) return res.json({ enabled: false, items: [] });
  const q = clean(req.query.q, 120);
  if (!q) return res.json({ enabled: true, items: [] });
  try {
    const items = await amazon.searchAmazon(q, { page: Number(req.query.page) || 1 });
    res.json({ enabled: true, items, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Amazon search failed:', error.message);
    res.status(502).json({ enabled: true, items: [], error: "Amazon search isn't answering right now. You can still paste a link." });
  }
});

module.exports = router;
