// Registry routes and the product-link reader, against an in-memory Firestore.
const path = require('path');
const root = path.join(__dirname, '..');
const Module = require('module');
const orig = Module._load;

const items = [
  { id: 'mixer', title: 'Stand mixer', quantity: 1, kind: 'item' },
  { id: 'plates', title: 'Dinner plates', quantity: 4, kind: 'item' },
  { id: 'fund', title: 'Honeymoon fund', kind: 'fund' },
];
const weddings = {
  'owner-uid': { data: { isPublished: true, registryItems: items }, claims: {}, members: { partner: { role: 'couple' }, bestie: { role: 'wedding_party' } } },
  draft: { data: { isPublished: false, registryItems: items }, claims: {}, members: {} },
};
let n = 0;
function claimsCol(w) {
  const docs = (f) => Object.entries(w.claims).filter(([, c]) => !f || f(c)).map(([id, c]) => ({ id, data: () => c }));
  return {
    get: async () => ({ docs: docs() }),
    where: (field, _op, v) => ({ _q: (c) => c[field] === v, get: async () => ({ docs: docs((c) => c[field] === v) }) }),
    doc: (id) => { const cid = id || 'c' + (++n); return { id: cid, w, delete: async () => { delete w.claims[cid]; } }; },
  };
}
function weddingRef(id) {
  const w = weddings[id] || { data: null, claims: {}, members: {} };
  const ref = {
    id,
    get: async () => ({ exists: !!weddings[id], data: () => w.data, ref }),
    collection: (name) => {
      if (name === 'members') return { doc: (uid) => ({ get: async () => ({ exists: !!w.members[uid], data: () => w.members[uid] }) }) };
      return claimsCol(w);
    },
  };
  return ref;
}
const fakeDb = {
  collection: () => ({ doc: weddingRef }),
  runTransaction: async (fn) => {
    const writes = [];
    const out = await fn({ get: (q) => q.get(), set: (ref, data) => writes.push([ref, data]) });
    writes.forEach(([ref, data]) => { ref.w.claims[ref.id] = data; });
    return out;
  },
};
const fakeAdmin = { auth: () => ({ verifyIdToken: async (t) => ({ uid: t }) }) };
Module._load = function (req, parent, ...rest) {
  if (req === 'firebase-admin') return fakeAdmin;
  if (req.endsWith('firebase/firebase')) return fakeDb;
  return orig.call(this, req, parent, ...rest);
};

const express = require(path.join(root, 'node_modules/express'));
const { parseProduct, checkUrl, isPrivateAddress, storeName } = require(path.join(root, 'lib/linkPreview'));
const app = express();
app.use(express.json());
app.use('/api/registry', require(path.join(root, 'routes/registry')));

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };

const server = app.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}/api/registry`;
  const call = async (method, u, body, tok, extra = {}) => {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    const r = await fetch(base + u, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return [r.status, await r.json().catch(() => null)];
  };
  try {
    let [s, b] = await call('GET', '/w/owner-uid/claims');
    check('guests see empty counts', s === 200 && Object.keys(b.counts).length === 0, b);
    [s] = await call('GET', '/w/draft/claims');
    check('unpublished wedding is hidden', s === 404);
    [s] = await call('GET', '/w/nope/claims');
    check('unknown wedding is 404', s === 404);

    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'mixer' });
    check('a name is required', s === 400, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'ghost', name: 'Ana' });
    check('unknown gift is 404', s === 404, b);
    [s, b] = await call('POST', '/w/draft/claim', { itemId: 'mixer', name: 'Ana' });
    check('cannot claim on an unpublished wedding', s === 404, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'mixer', name: 'Ana', note: 'Enjoy!' });
    check('guest marks the mixer bought', s === 200 && b.bought === 1, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'mixer', name: 'Sam' });
    check('a second guest cannot buy it again', s === 409, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'plates', name: 'Sam', quantity: 3 });
    check('3 of 4 plates', s === 200 && b.bought === 3, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'plates', name: 'Lee', quantity: 2 });
    check('cannot go past what is wanted', s === 409 && /Only 1/.test(b.error), b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'fund', name: 'Lee' });
    const [s2] = await call('POST', '/w/owner-uid/claim', { itemId: 'fund', name: 'Kim' });
    check('funds take any number of gifts', s === 200 && s2 === 200, b);
    [s, b] = await call('POST', '/w/owner-uid/claim', { itemId: 'plates', name: 'X', quantity: -2 });
    check('quantity must be at least 1', s === 400, b);

    [s, b] = await call('GET', '/w/owner-uid/claims');
    check('counts add up, no names', s === 200 && b.counts.mixer === 1 && b.counts.plates === 3 && b.counts.fund === 2 && !JSON.stringify(b).includes('Ana'), b);

    [s] = await call('GET', '/mine/claims');
    check('couple list needs sign-in', s === 401);
    [s, b] = await call('GET', '/mine/claims', null, 'owner-uid');
    check('couple sees who bought what', s === 200 && b.claims.length === 4 && b.claims.some((c) => c.name === 'Ana' && c.note === 'Enjoy!'), b);
    [s, b] = await call('GET', '/mine/claims', null, 'partner', { 'X-Wedding-Id': 'owner-uid' });
    check('a creator sees them too', s === 200 && b.claims.length === 4, b);
    [s] = await call('GET', '/mine/claims', null, 'bestie', { 'X-Wedding-Id': 'owner-uid' });
    check('wedding party cannot', s === 403);
    const anaClaim = b.claims.find((c) => c.name === 'Ana');
    [s] = await call('DELETE', `/mine/claims/${anaClaim.id}`, null, 'bestie', { 'X-Wedding-Id': 'owner-uid' });
    check('wedding party cannot undo a mark', s === 403);
    [s] = await call('DELETE', `/mine/claims/${anaClaim.id}`, null, 'owner-uid');
    [, b] = await call('GET', '/w/owner-uid/claims');
    check('couple undoes a mark', s === 200 && !b.counts.mixer, b);

    [s] = await call('POST', '/mine/preview', { url: 'https://example.com' });
    check('link preview needs sign-in', s === 401);
    [s, b] = await call('POST', '/mine/preview', { url: 'http://127.0.0.1/admin' }, 'owner-uid');
    check('link preview refuses localhost', s === 422, b);
    [s, b] = await call('POST', '/mine/preview', { url: 'http://169.254.169.254/latest/meta-data' }, 'owner-uid');
    check('link preview refuses cloud metadata', s === 422, b);
  } catch (e) {
    failed++;
    console.log('FAIL threw', e);
  }

  // The page reader.
  const jsonLd = `<html><head><title>Ignore me</title>
    <meta property="og:site_name" content="Crate &amp; Barrel">
    <meta property="og:image" content="/img/mixer.jpg">
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList"},{"@type":"Product","name":"KitchenAid&#174; Artisan Stand Mixer","image":["https://cdn.example.com/m.jpg"],"offers":{"@type":"Offer","price":"449.95","priceCurrency":"USD"}}]}</script>
    </head></html>`;
  let p = parseProduct(jsonLd, 'https://www.crateandbarrel.com/kitchenaid/s123');
  check('reads schema.org product', p.title === 'KitchenAid® Artisan Stand Mixer' && p.price === 449.95 && p.currency === 'USD' && p.imageUrl === 'https://cdn.example.com/m.jpg' && p.store === 'Crate & Barrel', p);
  const og = `<meta content="Linen Duvet" property="og:title"><meta property="og:image" content="//cdn.shop.com/d.png"><meta property="product:price:amount" content="$189.00">`;
  p = parseProduct(og, 'https://www.target.com/p/duvet');
  check('reads Open Graph tags', p.title === 'Linen Duvet' && p.price === 189 && p.imageUrl === 'https://cdn.shop.com/d.png' && p.store === 'Target', p);
  p = parseProduct('<title>Just a page</title>', 'https://shop.example.org/x');
  check('missing price stays empty', p.title === 'Just a page' && p.price === null && p.currency === null && p.store === 'Example', p);
  p = parseProduct('<meta property="og:image" content="javascript:alert(1)">', 'https://a.com/');
  check('drops non-web image links', p.imageUrl === '', p);

  const amazon = `<title>Amazon.com: KitchenAid Artisan Stand Mixer, Empire Red : Home &amp; Kitchen</title>
    <img alt="x" id="landingImage" data-old-hires="https://m.media-amazon.com/images/I/mixer.jpg" src="https://m.media-amazon.com/small.jpg">
    <span class="a-price"><span class="a-offscreen">$449.99</span></span>`;
  p = parseProduct(amazon, 'https://www.amazon.com/dp/B00005UP2P');
  check('reads Amazon pages', p.title === 'KitchenAid Artisan Stand Mixer, Empire Red' && p.price === 449.99 && p.imageUrl === 'https://m.media-amazon.com/images/I/mixer.jpg' && p.store === 'Amazon', p);
  p = parseProduct('<title>Amazon.com: KitchenAid Artisan Stand Mixer, Red | Includes Pouring Shield, 10 Speeds : Home &amp; Kitchen</title>', 'https://www.amazon.com/dp/X');
  check('drops the feature list after a bar', p.title === 'KitchenAid Artisan Stand Mixer, Red', p);
  p = parseProduct('<title>Cookware &amp; Bakeware &ndash; Dutch Ovens | Le Creuset&reg; Official Site</title>', 'https://www.lecreuset.com/');
  check('decodes symbols and drops the store suffix', p.title === 'Cookware & Bakeware – Dutch Ovens', p);

  check('private addresses are refused', ['10.0.0.1', '192.168.1.1', '172.16.0.5', '127.0.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1', '0.0.0.0', '100.64.0.1'].every(isPrivateAddress));
  check('public addresses are allowed', !['8.8.8.8', '151.101.1.69', '2606:4700::6810:84e5'].some(isPrivateAddress));
  const refused = ['ftp://a.com/x', 'http://localhost/x', 'https://a.com:8080/', 'https://user:pw@a.com/', 'http://[::1]/', 'https://printer.local/'];
  check('odd links are refused', refused.every((u) => { try { checkUrl(u); return false; } catch { return true; } }));
  check('store names', storeName('www.amazon.com') === 'Amazon' && storeName('shop.lecreuset.com') === 'Le Creuset' && storeName('www.zola.com') === 'Zola');

  server.close();
  console.log(failed ? `${failed} FAILED` : 'All registry tests passed');
  process.exit(failed ? 1 : 0);
});
