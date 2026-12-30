// Guests' gifts to a couple's funds, paid by card on WedDesigner and paid
// out to the couple's bank, through Stripe Connect (Express accounts).
//
// Each couple connects a Stripe Express account (Stripe collects their
// identity and bank details; WedDesigner never sees them). A guest pays
// through Stripe Checkout; the money goes to the couple's account as a
// destination charge, less WedDesigner's fee if one is set, and Stripe pays
// it out to their bank.
//
// Settings come from the environment, never from code:
//   STRIPE_SECRET_KEY         sk_test_... or sk_live_...
//   STRIPE_WEBHOOK_SECRET     whsec_... for POST /api/registry/stripe/webhook. Stripe gives the
//                             platform endpoint and the Connect endpoint (couples' account
//                             updates) separate secrets: list both, comma-separated.
//   PLATFORM_FEE_PERCENT      WedDesigner's cut of each gift, e.g. 0 or 2.5 (default 0)
//   PAYMENTS_SITE_URL         where guests and couples come back to (default https://weddesigner.io)
//   GIFT_MIN, GIFT_MAX        smallest and largest card gift in dollars (default 5 and 10000)
//   CARD_FEE_PAYER            who pays Stripe's card fee: guest-choice (default: the guest
//                             can tick "cover the fee"), guest (always added on top) or
//                             couple (always taken out of the gift)
// Without STRIPE_SECRET_KEY, card gifts are off and funds use the couple's
// Venmo/PayPal link.

const crypto = require('crypto');

const API = 'https://api.stripe.com/v1';
const MIN_GIFT = 5;
const MAX_GIFT = 10000;
const FEE_PAYERS = ['guest-choice', 'guest', 'couple'];

const dollars = (v, fallback) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : fallback;
};

function settings(env = process.env) {
  const key = (env.STRIPE_SECRET_KEY || '').trim();
  if (!key) return null;
  const fee = Number(env.PLATFORM_FEE_PERCENT || 0);
  const minGift = Math.max(1, dollars(env.GIFT_MIN, MIN_GIFT)); // Stripe's own minimum is 50 cents
  const maxGift = Math.max(minGift, dollars(env.GIFT_MAX, MAX_GIFT));
  const payer = String(env.CARD_FEE_PAYER || '').trim().toLowerCase();
  return {
    key,
    minGift,
    maxGift,
    feePayer: FEE_PAYERS.includes(payer) ? payer : 'guest-choice',
    webhookSecrets: String(env.STRIPE_WEBHOOK_SECRET || '').split(',').map((x) => x.trim()).filter(Boolean),
    feePercent: Number.isFinite(fee) && fee >= 0 && fee < 20 ? fee : 0,
    siteUrl: (env.PAYMENTS_SITE_URL || 'https://weddesigner.io').replace(/\/+$/, ''),
  };
}

const isEnabled = (env) => !!settings(env);

// Stripe's API takes form-encoded bodies with bracketed keys.
function encode(params, prefix = '', out = []) {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === 'object' ? encode(item, `${key}[${i}]`, out) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(item)}`)));
    else if (typeof v === 'object') encode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out;
}

async function stripe(s, method, path, params, { fetchImpl = fetch, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${s.key}`, 'Stripe-Version': '2024-06-20' };
  let url = `${API}${path}`;
  let body;
  if (params && method === 'GET') url += `?${encode(params).join('&')}`;
  else if (params) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = encode(params).join('&');
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const res = await fetchImpl(url, { method, headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data.error && data.error.message) || `Stripe error (HTTP ${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// What the couple sees about their payouts.
const accountStatus = (acct) => ({
  connected: true,
  detailsSubmitted: !!acct.details_submitted,
  chargesEnabled: !!acct.charges_enabled,
  payoutsEnabled: !!acct.payouts_enabled,
  ready: !!(acct.charges_enabled && acct.details_submitted),
});

async function createAccount(s, { email, weddingId }, opts) {
  return stripe(s, 'POST', '/accounts', {
    type: 'express',
    country: 'US',
    email: email || undefined,
    business_type: 'individual',
    capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    business_profile: { product_description: 'Wedding gifts from guests through WedDesigner', mcc: '7299' },
    metadata: { weddingId },
  }, { ...opts, idempotencyKey: `acct-${weddingId}` });
}

const onboardingLink = (s, accountId, returnPath, opts) =>
  stripe(s, 'POST', '/account_links', {
    account: accountId,
    type: 'account_onboarding',
    refresh_url: `${s.siteUrl}${returnPath}`,
    return_url: `${s.siteUrl}${returnPath}`,
  }, opts);

const retrieveAccount = (s, accountId, opts) => stripe(s, 'GET', `/accounts/${encodeURIComponent(accountId)}`, null, opts);

const dashboardLink = (s, accountId, opts) => stripe(s, 'POST', `/accounts/${encodeURIComponent(accountId)}/login_links`, {}, opts);

/** Card processing on top of a gift, so the couple gets the full amount (Stripe US cards: 2.9% + 30¢). */
const feeToCover = (amount) => Math.round(((amount + 0.3) / (1 - 0.029) - amount) * 100) / 100;

// Stripe's card fee on a charge, in cents (US cards: 2.9% + 30¢).
const cardFeeCents = (cents) => Math.round(cents * 0.029 + 30);

/**
 * How a gift splits, in cents. The guest can cover the card fee; otherwise
 * it comes out of the couple's gift. WedDesigner's own fee comes on top.
 */
function splitGift(amount, coverFees, feePercent = 0) {
  const giftCents = Math.round(amount * 100);
  const total = coverFees ? Math.round((amount + feeToCover(amount)) * 100) : giftCents;
  const platformFee = Math.round(giftCents * (feePercent / 100)) + cardFeeCents(total);
  return { total, platformFee, toCouple: total - platformFee };
}

function checkGift(amount, s = {}) {
  const min = s.minGift || MIN_GIFT;
  const max = s.maxGift || MAX_GIFT;
  const n = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(n) || n < min) return { error: `Gifts start at $${min.toLocaleString('en-US')}.` };
  if (n > max) return { error: `For gifts over $${max.toLocaleString('en-US')}, please contact the couple.` };
  return { amount: n };
}

/** Whether the card fee is added on top, from the setting and the guest's choice. */
function guestCoversFee(feePayer, guestChoice) {
  if (feePayer === 'guest') return true;
  if (feePayer === 'couple') return false;
  return guestChoice !== false;
}

async function giftCheckout(s, { accountId, weddingId, slug, coupleNames, item, amount, coverFees, name, note }, opts) {
  const { total, platformFee } = splitGift(amount, coverFees, s.feePercent);
  const back = `${s.siteUrl}/site/${encodeURIComponent(slug)}/registry`;
  return stripe(s, 'POST', '/checkout/sessions', {
    mode: 'payment',
    submit_type: 'donate',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: total,
          product_data: { name: `Gift to ${coupleNames}: ${item.title}`.slice(0, 250) },
        },
      },
    ],
    payment_intent_data: {
      // WedDesigner keeps its fee plus Stripe's card fee (which Stripe charges
      // WedDesigner on destination charges); the rest goes to the couple.
      application_fee_amount: platformFee,
      transfer_data: { destination: accountId },
      description: `Wedding gift: ${item.title}`.slice(0, 250),
      metadata: { weddingId, itemId: item.id },
    },
    metadata: { weddingId, itemId: item.id, name: name.slice(0, 80), note: note.slice(0, 450), giftAmount: String(amount) },
    success_url: `${back}?gift=thanks`,
    cancel_url: back,
  }, opts);
}

// Stripe signs each webhook: "t=<time>,v1=<hmac>" over "<time>.<raw body>".
function verifyWebhook(rawBody, header, secret, toleranceSec = 300, now = Date.now()) {
  // Any of several endpoint secrets will do.
  if (Array.isArray(secret)) return secret.some((one) => verifyWebhook(rawBody, header, one, toleranceSec, now));
  if (!secret || !header) return false;
  const parts = Object.fromEntries(
    String(header)
      .split(',')
      .map((p) => p.split('='))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k.trim(), v.trim()])
  );
  const signatures = String(header)
    .split(',')
    .filter((p) => p.trim().startsWith('v1='))
    .map((p) => p.trim().slice(3));
  const t = Number(parts.t);
  if (!t || !signatures.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return signatures.some((sig) => sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}

module.exports = {
  settings,
  isEnabled,
  encode,
  stripe,
  accountStatus,
  createAccount,
  onboardingLink,
  retrieveAccount,
  dashboardLink,
  feeToCover,
  splitGift,
  checkGift,
  guestCoversFee,
  giftCheckout,
  verifyWebhook,
  MIN_GIFT,
  MAX_GIFT,
  FEE_PAYERS,
};
