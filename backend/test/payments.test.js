// Card gifts through Stripe Connect, against a fake Stripe and an in-memory
// Firestore. No real keys or calls.
const path = require('path');
const crypto = require('crypto');
const root = path.join(__dirname, '..');
const Module = require('module');
const orig = Module._load;

process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake, whsec_connect';
process.env.PAYMENTS_SITE_URL = 'https://weddesigner.test';

const items = [
  { id: 'trip', kind: 'fund', title: 'Honeymoon fund', fundFor: 'honeymoon' },
  { id: 'mixer', kind: 'item', title: 'Stand mixer', quantity: 1 },
];
const weddings = {
  'owner-uid': { data: { isPublished: true, websiteSlug: 'test-pay', brideName: 'Avery', groomName: 'Jordan', registryItems: items }, claims: {}, priv: {}, members: { partner: { role: 'couple' } } },
  nopay: { data: { isPublished: true, websiteSlug: 'nopay', registryItems: items }, claims: {}, priv: {}, members: {} },
};
function col(store, w) {
  const self = {
    get: async () => ({ docs: Object.entries(store).map(([id, d]) => ({ id, data: () => d, ref: self.doc(id) })) }),
    where: (field, op, value) => ({
      get: async () => ({
        docs: Object.entries(store)
          .filter(([, d]) => op === '==' && d[field] === value)
          .map(([id, d]) => ({ id, data: () => d, ref: self.doc(id) })),
      }),
    }),
    doc: (id) => ({
      id,
      w,
      get: async () => ({ exists: !!store[id], data: () => store[id] }),
      set: async (d, opt) => { store[id] = opt && opt.merge ? { ...(store[id] || {}), ...d } : d; },
      delete: async () => { delete store[id]; },
    }),
  };
  return self;
}
function weddingRef(id) {
  const w = weddings[id];
  const ref = {
    id,
    get: async () => ({ exists: !!w, data: () => w && w.data, ref }),
    collection: (name) => {
      if (name === 'members') return { doc: (uid) => ({ get: async () => ({ exists: !!(w && w.members[uid]), data: () => w.members[uid] }) }) };
      if (name === 'private') return col(w.priv, w);
      return col(w.claims, w);
    },
  };
  return ref;
}
const fakeDb = { collection: (name) => (name === 'giftCatalog' ? col({}) : { doc: weddingRef }), runTransaction: async (fn) => fn({ get: (q) => q.get(), set: () => {} }) };
const fakeAdmin = { auth: () => ({ verifyIdToken: async (t) => ({ uid: t, email: `${t}@example.com`, email_verified: true }) }) };
Module._load = function (req, parent, ...rest) {
  if (req === 'firebase-admin') return fakeAdmin;
  if (req.endsWith('firebase/firebase')) return fakeDb;
  return orig.call(this, req, parent, ...rest);
};

// Fake Stripe: records calls, answers like the API.
const stripeCalls = [];
let accountReady = false;
const realFetch = global.fetch;
global.fetch = async (url, init = {}) => {
  const u = String(url);
  if (!u.startsWith('https://api.stripe.com/')) return realFetch(url, init);
  stripeCalls.push({ url: u, method: init.method, body: init.body ? Object.fromEntries(new URLSearchParams(init.body)) : {}, headers: init.headers });
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  if (u.endsWith('/v1/accounts') && init.method === 'POST') return ok({ id: 'acct_test1' });
  if (u.endsWith('/v1/account_links')) return ok({ url: 'https://connect.stripe.test/onboard' });
  if (u.includes('/v1/accounts/acct_test1/login_links')) return ok({ url: 'https://connect.stripe.test/dashboard' });
  if (u.includes('/v1/accounts/acct_test1')) return ok({ id: 'acct_test1', details_submitted: accountReady, charges_enabled: accountReady, payouts_enabled: accountReady });
  if (u.includes('/v1/payment_intents/pi_1')) return ok({ id: 'pi_1', metadata: { weddingId: 'owner-uid', itemId: 'trip' } });
  if (u.endsWith('/v1/checkout/sessions')) return ok({ id: 'cs_test_1', url: 'https://checkout.stripe.test/cs_test_1' });
  return { ok: false, status: 404, json: async () => ({ error: { message: 'unknown' } }) };
};

const express = require(path.join(root, 'node_modules/express'));
const payments = require(path.join(root, 'lib/payments'));
const registry = require(path.join(root, 'routes/registry'));
const app = express();
app.post('/api/registry/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => registry.stripeWebhook(req, res));
app.use(express.json());
app.use('/api/registry', registry);

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };
const sign = (body, secret = 'whsec_fake', t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

const server = realFetch && app.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}/api/registry`;
  const call = async (method, u, body, tok, headers = {}) => {
    const h = { 'Content-Type': 'application/json', ...headers };
    if (tok) h.Authorization = 'Bearer ' + tok;
    const r = await realFetch(base + u, { method, headers: h, body: typeof body === 'string' ? body : body ? JSON.stringify(body) : undefined });
    return [r.status, await r.json().catch(() => null)];
  };
  try {
    // Fee maths.
    let s = payments.splitGift(100, true, 0);
    check('guest covers the card fee: couple gets the full $100', s.total === 10330 && s.toCouple === 10000, s);
    s = payments.splitGift(100, false, 0);
    check('no cover: card fee comes out of the gift', s.total === 10000 && s.toCouple === 9680, s);
    s = payments.splitGift(100, true, 2.5);
    check('WedDesigner fee on top', s.toCouple === 9750, s);
    check('gift limits', payments.checkGift(4).error && payments.checkGift(20000).error && payments.checkGift('50').amount === 50);
    let st0 = payments.settings({ STRIPE_SECRET_KEY: 'sk', GIFT_MIN: '10', GIFT_MAX: '500', CARD_FEE_PAYER: 'Couple' });
    check('gift limits and fee payer come from settings', st0.minGift === 10 && st0.maxGift === 500 && st0.feePayer === 'couple', st0);
    st0 = payments.settings({ STRIPE_SECRET_KEY: 'sk', GIFT_MIN: 'abc', GIFT_MAX: '-3', CARD_FEE_PAYER: 'nobody' });
    check('bad settings fall back to the defaults', st0.minGift === 5 && st0.maxGift === 10000 && st0.feePayer === 'guest-choice', st0);
    check('limits from settings are enforced', payments.checkGift(9, { minGift: 10, maxGift: 500 }).error === 'Gifts start at $10.' && payments.checkGift(600, { minGift: 10, maxGift: 500 }).error && payments.checkGift(20, { minGift: 10, maxGift: 500 }).amount === 20);
    check('who pays the card fee', payments.guestCoversFee('guest', false) === true && payments.guestCoversFee('couple', true) === false &&
      payments.guestCoversFee('guest-choice', false) === false && payments.guestCoversFee('guest-choice', undefined) === true);
    check('Stripe form encoding', payments.encode({ a: { b: 1, c: [{ d: 'x y' }] } }).join('&') === 'a%5Bb%5D=1&a%5Bc%5D%5B0%5D%5Bd%5D=x%20y');

    // Not connected yet: guests can't pay by card.
    let [st, b] = await call('GET', '/w/owner-uid/claims');
    check('card gifts off before the couple connects', st === 200 && b.cardGifts === false, b);
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'trip', amount: 50, name: 'Ana' });
    check('contribution refused before connecting', st === 409, b);

    // Couple connects.
    [st, b] = await call('GET', '/mine/payouts', null, 'owner-uid');
    check('payouts: enabled, not connected', st === 200 && b.enabled && !b.connected, b);
    [st, b] = await call('POST', '/mine/payouts/connect', {}, 'owner-uid');
    const acctCall = stripeCalls.find((c) => c.url.endsWith('/v1/accounts'));
    check('connect creates an Express account and returns onboarding', st === 200 && b.url === 'https://connect.stripe.test/onboard' && acctCall.body.type === 'express' && acctCall.body['metadata[weddingId]'] === 'owner-uid' && acctCall.headers['Idempotency-Key'] === 'acct-owner-uid', { b, acctCall });
    check('account id kept server-side, not on the public wedding doc', weddings['owner-uid'].priv.payouts.accountId === 'acct_test1' && !weddings['owner-uid'].data.payouts);
    [st] = await call('POST', '/mine/payouts/connect', {}, 'owner-uid');
    check('connecting again reuses the account', st === 200 && stripeCalls.filter((c) => c.url.endsWith('/v1/accounts')).length === 1);

    accountReady = true;
    [st, b] = await call('GET', '/mine/payouts', null, 'owner-uid');
    check('status updates once Stripe approves', st === 200 && b.ready === true, b);
    [st, b] = await call('POST', '/mine/payouts/dashboard', {}, 'partner', { 'X-Wedding-Id': 'owner-uid' });
    check('a creator opens the payouts dashboard', st === 200 && b.url === 'https://connect.stripe.test/dashboard', b);

    [st, b] = await call('GET', '/w/owner-uid/claims');
    check('card gifts on for guests, with the limits and fee rule', b.cardGifts === true && b.minGift === 5 && b.maxGift === 10000 && b.feePayer === 'guest-choice', b);

    // Guest gives.
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'trip', amount: 3, name: 'Ana' });
    check('below the minimum is refused', st === 400, b);
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'mixer', amount: 50, name: 'Ana' });
    check('only funds take card gifts', st === 404, b);
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'trip', amount: 50, name: '' });
    check('a name is required', st === 400, b);
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'trip', amount: 100, coverFees: true, name: 'Ana', note: 'Have fun!' });
    const cs = stripeCalls.find((c) => c.url.endsWith('/v1/checkout/sessions'));
    check('checkout goes to the couple, fee covered', st === 200 && b.url.includes('checkout.stripe.test') &&
      cs.body['payment_intent_data[transfer_data][destination]'] === 'acct_test1' &&
      cs.body['line_items[0][price_data][unit_amount]'] === '10330' &&
      cs.body['payment_intent_data[application_fee_amount]'] === '330' &&
      cs.body['metadata[name]'] === 'Ana' && cs.body.success_url === 'https://weddesigner.test/site/test-pay/registry?gift=thanks', cs && cs.body);
    process.env.CARD_FEE_PAYER = 'couple';
    stripeCalls.length = 0;
    [st, b] = await call('POST', '/w/owner-uid/contribute', { itemId: 'trip', amount: 100, coverFees: true, name: 'Ana' });
    const cs2 = stripeCalls.find((c) => c.url.endsWith('/v1/checkout/sessions'));
    check('when the couple pays the card fee, nothing is added for the guest', st === 200 && cs2.body['line_items[0][price_data][unit_amount]'] === '10000', cs2 && cs2.body);
    delete process.env.CARD_FEE_PAYER;
    [st] = await call('POST', '/w/nopay/contribute', { itemId: 'trip', amount: 50, name: 'Ana' });
    check('a wedding without payouts refuses', st === 409);

    // Stripe confirms the payment.
    const event = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', created: 1767100000, data: { object: { id: 'cs_test_1', payment_status: 'paid', amount_total: 10330, payment_intent: 'pi_1', metadata: { weddingId: 'owner-uid', itemId: 'trip', name: 'Ana', note: 'Have fun!', giftAmount: '100' } } } });
    [st] = await call('POST', '/stripe/webhook', event, null, { 'Stripe-Signature': sign(event, 'whsec_wrong') });
    check('webhook with a bad signature is refused', st === 400);
    [st] = await call('POST', '/stripe/webhook', event, null, { 'Stripe-Signature': sign(event, 'whsec_fake', Math.floor(Date.now() / 1000) - 3600) });
    check('an old (replayed) webhook is refused', st === 400);
    [st] = await call('POST', '/stripe/webhook', event, null, { 'Stripe-Signature': sign(event) });
    await call('POST', '/stripe/webhook', event, null, { 'Stripe-Signature': sign(event) });
    const gifts = Object.values(weddings['owner-uid'].claims);
    check('paid gift recorded once, with its amount', st === 200 && gifts.length === 1 && gifts[0].amount === 100 && gifts[0].method === 'card' && gifts[0].name === 'Ana' && gifts[0].itemTitle === 'Honeymoon fund', gifts);
    [st, b] = await call('GET', '/mine/claims', null, 'owner-uid');
    check('couple sees the card gift', b.claims.some((c) => c.amount === 100 && c.method === 'card'), b);

    // A refund in Stripe: the charge doesn't carry the wedding, so it's looked up from the payment.
    const refund = JSON.stringify({ type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount_refunded: 10330, metadata: {} } } });
    [st] = await call('POST', '/stripe/webhook', refund, null, { 'Stripe-Signature': sign(refund) });
    const after = Object.values(weddings['owner-uid'].claims)[0];
    check('a refunded gift is marked refunded', st === 200 && after.refunded === true && after.refundedAmount === 103.3, after);
    [st, b] = await call('GET', '/w/owner-uid/claims');
    check('a refunded gift no longer counts', st === 200 && !b.counts.trip, b);

    const acctEvent = JSON.stringify({ type: 'account.updated', data: { object: { id: 'acct_test1', metadata: { weddingId: 'owner-uid' }, details_submitted: true, charges_enabled: false, payouts_enabled: false } } });
    // Account updates come from the Connect endpoint, signed with its own secret.
    [st] = await call('POST', '/stripe/webhook', acctEvent, null, { 'Stripe-Signature': sign(acctEvent, 'whsec_connect') });
    check('account.updated turns card gifts off when Stripe pauses the account', st === 200 && weddings['owner-uid'].priv.payouts.ready === false);
  } catch (e) {
    failed++;
    console.log('FAIL threw', e);
  }
  server.close();
  console.log(failed ? `${failed} FAILED` : 'All payments tests passed');
  process.exit(failed ? 1 : 0);
});
