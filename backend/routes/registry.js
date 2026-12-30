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
//   GET    /mine/suggestions?category= couple: gift suggestions (WedDesigner picks + Amazon)
//   GET    /mine/payouts               couple: is their bank connected for card gifts
//   POST   /mine/payouts/connect       couple: start or finish Stripe onboarding
//   POST   /mine/payouts/dashboard     couple: open their Stripe Express dashboard
//   POST   /w/:weddingId/contribute    guests: give to a fund by card (Stripe Checkout)
//   POST   /stripe/webhook             Stripe: a gift was paid / an account changed (mounted in app.js)
//   GET/POST/DELETE /admin/picks        WedDesigner admins: the picks list

const express = require('express');
const db = require('../firebase/firebase');
const { requireOwner, getWeddingById, isLive } = require('./rsvp');
const { previewLink } = require('../lib/linkPreview');
const amazon = require('../lib/amazonCreators');
const payments = require('../lib/payments');
const admin = require('firebase-admin');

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
    if (c.refunded) continue; // a refunded card gift no longer counts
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
    const [snap, cardGifts] = await Promise.all([wedding.ref.collection('registryClaims').get(), cardGiftsReady(wedding.ref)]);
    // Counts only: guests don't see who gave what.
    const s = payments.settings();
    res.json({
      counts: countClaims(snap.docs),
      cardGifts,
      minGift: s ? s.minGift : payments.MIN_GIFT,
      maxGift: s ? s.maxGift : payments.MAX_GIFT,
      feePayer: s ? s.feePayer : 'guest-choice',
    });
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

// ---------- card gifts (Stripe Connect) ----------

// The couple's Stripe account lives outside the wedding document, which is
// readable by anyone: weddingApps/{id}/private/payouts, server-only.
const payoutsRef = (weddingRef) => weddingRef.collection('private').doc('payouts');

async function cardGiftsReady(weddingRef) {
  if (!payments.isEnabled()) return false;
  try {
    const snap = await payoutsRef(weddingRef).get();
    return !!(snap.exists && snap.data().ready);
  } catch {
    return false;
  }
}

router.get('/mine/payouts', requireOwner, async (req, res) => {
  const s = payments.settings();
  if (!s) return res.json({ enabled: false, connected: false, ready: false });
  try {
    const ref = payoutsRef(req.weddingRef);
    const snap = await ref.get();
    const accountId = snap.exists ? snap.data().accountId : '';
    if (!accountId) return res.json({ enabled: true, connected: false, ready: false, feePercent: s.feePercent });
    const status = payments.accountStatus(await payments.retrieveAccount(s, accountId));
    await ref.set({ ...status, updatedAt: new Date().toISOString() }, { merge: true });
    res.json({ enabled: true, feePercent: s.feePercent, ...status });
  } catch (error) {
    console.error('Payouts status failed:', error.message);
    res.status(502).json({ enabled: true, error: "We couldn't reach the payment service. Try again in a minute." });
  }
});

router.post('/mine/payouts/connect', requireOwner, async (req, res) => {
  const s = payments.settings();
  if (!s) return res.status(404).json({ error: 'Card gifts are not available yet.' });
  try {
    const ref = payoutsRef(req.weddingRef);
    const snap = await ref.get();
    let accountId = snap.exists ? snap.data().accountId : '';
    if (!accountId) {
      const acct = await payments.createAccount(s, { email: req.userEmail, weddingId: req.weddingRef.id });
      accountId = acct.id;
      await ref.set({ accountId, connectedBy: req.uid, createdAt: new Date().toISOString(), ready: false }, { merge: true });
    }
    const link = await payments.onboardingLink(s, accountId, '/app-info?payouts=done');
    res.json({ url: link.url });
  } catch (error) {
    console.error('Payouts connect failed:', error.message);
    res.status(502).json({ error: "We couldn't start the bank setup. Try again in a minute." });
  }
});

router.post('/mine/payouts/dashboard', requireOwner, async (req, res) => {
  const s = payments.settings();
  if (!s) return res.status(404).json({ error: 'Card gifts are not available yet.' });
  try {
    const snap = await payoutsRef(req.weddingRef).get();
    if (!snap.exists || !snap.data().accountId) return res.status(404).json({ error: 'Connect your bank first.' });
    const link = await payments.dashboardLink(s, snap.data().accountId);
    res.json({ url: link.url });
  } catch (error) {
    console.error('Payouts dashboard failed:', error.message);
    res.status(502).json({ error: "We couldn't open your payouts page. Try again in a minute." });
  }
});

router.post('/w/:weddingId/contribute', async (req, res) => {
  const s = payments.settings();
  if (!s) return res.status(404).json({ error: 'Card gifts are not available for this wedding.' });
  const itemId = clean(req.body?.itemId, 100);
  const name = clean(req.body?.name, 80);
  const note = clean(req.body?.note, 450);
  if (!name) return res.status(400).json({ error: 'Add your name so the couple knows who to thank.' });
  const gift = payments.checkGift(req.body?.amount, s);
  if (gift.error) return res.status(400).json({ error: gift.error });
  try {
    const wedding = await liveWedding(req, res);
    if (!wedding) return;
    const item = itemsOf(wedding.data).find((i) => i.id === itemId);
    if (!item || item.kind !== 'fund') return res.status(404).json({ error: 'That fund is no longer on the registry.' });
    const snap = await payoutsRef(wedding.ref).get();
    const payout = snap.exists ? snap.data() : {};
    if (!payout.accountId || !payout.ready) return res.status(409).json({ error: "The couple hasn't set up card gifts yet." });
    const names = [wedding.data.brideName, wedding.data.groomName].filter((n) => n && String(n).trim()).join(' & ') || 'the couple';
    const session = await payments.giftCheckout(s, {
      accountId: payout.accountId,
      weddingId: wedding.ref.id,
      slug: wedding.data.websiteSlug || '',
      coupleNames: names,
      item: { id: item.id, title: clean(item.title, 200) },
      amount: gift.amount,
      coverFees: payments.guestCoversFee(s.feePayer, req.body?.coverFees),
      name,
      note,
    });
    res.json({ url: session.url });
  } catch (error) {
    console.error('Gift checkout failed:', error.message);
    res.status(502).json({ error: "We couldn't start the payment. Please try again." });
  }
});

// Stripe calls this with the raw body (app.js mounts it before express.json).
async function stripeWebhook(req, res) {
  const s = payments.settings();
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!s || !payments.verifyWebhook(raw, req.headers['stripe-signature'], s.webhookSecrets)) {
    return res.status(400).json({ error: 'Bad signature.' });
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return res.status(400).json({ error: 'Bad body.' });
  }
  try {
    const obj = (event.data && event.data.object) || {};
    if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') && obj.payment_status === 'paid') {
      const meta = obj.metadata || {};
      const wedding = await getWeddingById(meta.weddingId);
      if (wedding) {
        const item = itemsOf(wedding.data).find((i) => i.id === meta.itemId) || {};
        // One gift per payment, however often Stripe retries.
        await wedding.ref.collection('registryClaims').doc(`stripe_${obj.id}`).set({
          itemId: clean(meta.itemId, 100),
          itemTitle: clean(item.title || 'Fund', 200),
          name: clean(meta.name, 80),
          note: clean(meta.note, 500),
          quantity: 1,
          amount: Number(meta.giftAmount) || (obj.amount_total || 0) / 100,
          paidTotal: (obj.amount_total || 0) / 100,
          method: 'card',
          paymentId: obj.payment_intent || '',
          createdAt: new Date((event.created || Date.now() / 1000) * 1000).toISOString(),
        });
      }
    } else if (event.type === 'charge.refunded' && obj.payment_intent) {
      // A refund made in Stripe (by WedDesigner or the couple): mark the gift
      // refunded so it stops counting and the couple sees it.
      // The wedding is on the payment; charges don't always carry it.
      let weddingId = (obj.metadata || {}).weddingId;
      if (!weddingId) {
        const intent = await payments.stripe(s, 'GET', `/payment_intents/${encodeURIComponent(obj.payment_intent)}`);
        weddingId = (intent.metadata || {}).weddingId;
      }
      const wedding = await getWeddingById(weddingId);
      if (wedding) {
        const claims = await wedding.ref.collection('registryClaims').where('paymentId', '==', obj.payment_intent).get();
        const refunded = (obj.amount_refunded || 0) / 100;
        await Promise.all(
          claims.docs.map((d) =>
            d.ref.set({ refunded: !!obj.refunded, refundedAmount: refunded, refundedAt: new Date().toISOString() }, { merge: true })
          )
        );
      }
    } else if (event.type === 'account.updated' && obj.metadata && obj.metadata.weddingId) {
      const wedding = await getWeddingById(obj.metadata.weddingId);
      if (wedding) {
        await payoutsRef(wedding.ref).set({ ...payments.accountStatus(obj), updatedAt: new Date().toISOString() }, { merge: true });
      }
    }
    res.json({ received: true });
  } catch (error) {
    console.error('Stripe webhook failed:', error.message);
    res.status(500).json({ error: 'Failed.' });
  }
}

// ---------- gift suggestions ----------

const CATEGORIES = {
  Kitchen: ['stand mixer', 'enameled dutch oven', 'chef knife set', 'espresso machine', 'food processor', 'cookware set'],
  Dining: ['dinnerware set', 'wine glasses set', 'flatware set', 'serving platter'],
  'Bed & bath': ['bath towel set', 'bed sheet set', 'duvet cover set', 'down alternative comforter'],
  Home: ['robot vacuum', 'throw blanket', 'table lamp', 'picture frames set'],
  'Travel & outdoors': ['luggage set', 'camping tent', 'picnic set', 'portable grill'],
};

// Amazon allows keeping product details for up to 24 hours: keep 12.
const amazonCache = new Map();
async function amazonFor(query) {
  const hit = amazonCache.get(query);
  if (hit && Date.now() - hit.at < 12 * 60 * 60 * 1000) return hit;
  const items = await amazon.searchAmazon(query);
  const entry = { at: Date.now(), checkedAt: new Date().toISOString(), items };
  amazonCache.set(query, entry);
  return entry;
}

const picksCol = () => db.collection('giftCatalog');

// Picks are re-read from their store at most once a day, a few at a time.
async function refreshPicks(docs) {
  const stale = docs.filter((d) => Date.now() - Date.parse(d.data().checkedAt || 0) > 24 * 60 * 60 * 1000).slice(0, 3);
  await Promise.all(
    stale.map(async (d) => {
      try {
        const p = await previewLink(d.data().sourceUrl || d.data().url);
        await d.ref.set({ price: p.price ?? d.data().price ?? null, imageUrl: p.imageUrl || d.data().imageUrl || '', checkedAt: new Date().toISOString() }, { merge: true });
      } catch {
        await d.ref.set({ checkedAt: new Date().toISOString() }, { merge: true });
      }
    })
  );
}

router.get('/mine/suggestions', requireOwner, async (req, res) => {
  const category = Object.keys(CATEGORIES).includes(req.query.category) ? req.query.category : '';
  const out = { categories: Object.keys(CATEGORIES), picks: [], amazon: [], amazonEnabled: amazon.isEnabled() };
  try {
    const snap = await picksCol().get();
    const docs = snap.docs.filter((d) => !category || d.data().category === category);
    refreshPicks(docs).catch(() => {});
    out.picks = docs.map((d) => ({ id: d.id, ...d.data() })).map((p) => ({
      id: p.id, title: p.title, imageUrl: p.imageUrl || '', price: p.price ?? null, store: p.store || '', url: p.url, category: p.category || '',
    }));
  } catch (error) {
    console.error('Gift picks failed:', error.message);
  }
  if (out.amazonEnabled) {
    const queries = category ? CATEGORIES[category] : Object.values(CATEGORIES).map((q) => q[0]);
    try {
      const results = await Promise.all(queries.slice(0, 6).map((q) => amazonFor(q).catch(() => ({ items: [] }))));
      const seen = new Set();
      for (const r of results) {
        for (const item of r.items.slice(0, category ? 4 : 3)) {
          if (seen.has(item.asin)) continue;
          seen.add(item.asin);
          out.amazon.push({ ...item, checkedAt: r.checkedAt });
        }
      }
    } catch (error) {
      console.error('Amazon suggestions failed:', error.message);
    }
  }
  res.json(out);
});

// ---------- WedDesigner picks (admins) ----------

const ADMIN_EMAILS = () =>
  (process.env.ADMIN_EMAILS || 'lts-admin@lambdatechservices.com').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

async function requireAdmin(req, res, next) {
  const match = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!match) return res.status(401).json({ error: 'Sign in first.' });
  try {
    const decoded = await admin.auth().verifyIdToken(match[1]);
    if (!decoded.email_verified || !ADMIN_EMAILS().includes(String(decoded.email || '').toLowerCase())) {
      return res.status(403).json({ error: 'Admins only.' });
    }
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

router.get('/admin/picks', requireAdmin, async (req, res) => {
  const snap = await picksCol().get();
  res.json({ picks: snap.docs.map((d) => ({ id: d.id, ...d.data() })), categories: Object.keys(CATEGORIES) });
});

router.post('/admin/picks', requireAdmin, async (req, res) => {
  const url = clean(req.body?.url, 2000);
  const category = Object.keys(CATEGORIES).includes(req.body?.category) ? req.body.category : '';
  if (!url || !category) return res.status(400).json({ error: 'Paste a product link and choose a category.' });
  try {
    const p = await previewLink(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const title = clean(req.body?.title, 200) || p.title;
    if (!title) return res.status(422).json({ error: "We couldn't read a product name from that page. Type one in." });
    const ref = picksCol().doc();
    const pick = {
      title,
      imageUrl: p.imageUrl || '',
      price: p.price ?? null,
      store: p.store || '',
      url: amazon.withPartnerTag(p.url),
      sourceUrl: p.url,
      category,
      checkedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    await ref.set(pick);
    res.json({ id: ref.id, ...pick });
  } catch (error) {
    res.status(422).json({ error: `We couldn't read that page: ${error.message}` });
  }
});

router.delete('/admin/picks/:id', requireAdmin, async (req, res) => {
  const id = clean(req.params.id, 200);
  if (!id || id.includes('/')) return res.status(404).json({ error: 'Not found.' });
  await picksCol().doc(id).delete();
  res.json({ ok: true });
});

module.exports = router;
module.exports.stripeWebhook = stripeWebhook;
