// Amazon product search for the registry, through Amazon Associates'
// Creators API (the successor to the Product Advertising API 5.0).
//
// Settings come from the environment, never from code:
//   AMAZON_CREATORS_CREDENTIAL_ID       Credential ID   (Associates Central > Tools > Creators API)
//   AMAZON_CREATORS_CREDENTIAL_SECRET   Credential Secret
//   AMAZON_CREATORS_CREDENTIAL_VERSION  3.1 (North America, default), 3.2 (Europe) or 3.3 (Far East)
//   AMAZON_PARTNER_TAG                  your Associates tracking ID, e.g. weddesigner-20
//   AMAZON_MARKETPLACE                  www.amazon.com (default)
// Without the first two and the tag, search is off and the registry works on
// pasted links alone.

const TOKEN_HOSTS = { '3.1': 'api.amazon.com', '3.2': 'api.amazon.co.uk', '3.3': 'api.amazon.co.jp' };
const SEARCH_URL = 'https://creatorsapi.amazon/catalog/v1/searchItems';
const RESOURCES = ['itemInfo.title', 'images.primary.large', 'offersV2.listings.price'];

function settings(env = process.env) {
  const id = (env.AMAZON_CREATORS_CREDENTIAL_ID || '').trim();
  const secret = (env.AMAZON_CREATORS_CREDENTIAL_SECRET || '').trim();
  const tag = (env.AMAZON_PARTNER_TAG || '').trim();
  if (!id || !secret || !tag) return null;
  const version = (env.AMAZON_CREATORS_CREDENTIAL_VERSION || '3.1').trim();
  return {
    id,
    secret,
    tag,
    tokenUrl: `https://${TOKEN_HOSTS[version] || TOKEN_HOSTS['3.1']}/auth/o2/token`,
    marketplace: (env.AMAZON_MARKETPLACE || 'www.amazon.com').trim(),
  };
}

const isEnabled = (env) => !!settings(env);

// Tokens last an hour: keep one, and get a new one a minute early.
let cached = { token: '', expires: 0, id: '' };

async function accessToken(s, fetchImpl = fetch) {
  if (cached.token && cached.id === s.id && Date.now() < cached.expires) return cached.token;
  const res = await fetchImpl(s.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: s.id, client_secret: s.secret, scope: 'creatorsapi::default' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Amazon sign-in failed (HTTP ${res.status}).`);
  cached = { token: data.access_token, id: s.id, expires: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60000 };
  return cached.token;
}

const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

// One search result, as the registry stores a gift.
function toGift(item, tag) {
  const listing = [].concat(pick(item, 'offersV2.listings') || [])[0] || {};
  const money = pick(listing, 'price.money') || {};
  const amount = Number(money.amount);
  let url = item.detailPageURL || (item.asin ? `https://www.amazon.com/dp/${item.asin}` : '');
  if (url && tag && !/[?&]tag=/.test(url)) url += `${url.includes('?') ? '&' : '?'}tag=${encodeURIComponent(tag)}`;
  return {
    asin: item.asin || '',
    title: String(pick(item, 'itemInfo.title.displayValue') || '').trim(),
    imageUrl: pick(item, 'images.primary.large.url') || pick(item, 'images.primary.medium.url') || '',
    price: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null,
    currency: money.currency || null,
    store: 'Amazon',
    url,
  };
}

async function searchAmazon(keywords, { env, fetchImpl = fetch, page = 1 } = {}) {
  const s = settings(env);
  if (!s) throw Object.assign(new Error('Amazon search is not set up.'), { code: 'not_configured' });
  const token = await accessToken(s, fetchImpl);
  const res = await fetchImpl(SEARCH_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'x-marketplace': s.marketplace },
    body: JSON.stringify({
      keywords,
      partnerTag: s.tag,
      marketplace: s.marketplace,
      searchIndex: 'All',
      itemCount: 10,
      itemPage: Math.min(10, Math.max(1, page)),
      resources: RESOURCES,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    cached = { token: '', expires: 0, id: '' };
    throw new Error('Amazon refused the search. Check the Creators API credentials and that the account is approved.');
  }
  if (!res.ok) throw new Error((data.errors && data.errors[0] && data.errors[0].message) || `Amazon search failed (HTTP ${res.status}).`);
  const items = pick(data, 'searchResult.items') || pick(data, 'itemsResult.items') || [];
  return items.map((i) => toGift(i, s.tag)).filter((g) => g.title && g.url);
}

// Amazon's own store sites only.
const AMAZON_HOST = /^(www\.|smile\.)?amazon\.(com|ca|com\.mx|com\.br|co\.uk|de|fr|it|es|nl|be|com\.be|ie|se|pl|com\.tr|ae|sa|eg|in|co\.jp|sg|com\.au)$/i;

// Amazon links the couple pastes earn commission too.
function withPartnerTag(url, env = process.env) {
  const tag = (env.AMAZON_PARTNER_TAG || '').trim();
  if (!tag) return url;
  try {
    const u = new URL(url);
    if (!AMAZON_HOST.test(u.hostname) || u.searchParams.has('tag')) return url;
    u.searchParams.set('tag', tag);
    return u.toString();
  } catch {
    return url;
  }
}

module.exports = { searchAmazon, isEnabled, withPartnerTag, toGift, settings, _reset: () => { cached = { token: '', expires: 0, id: '' }; } };
