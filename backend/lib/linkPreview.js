// Reads a product page a couple pasted into their registry and picks out its
// name, picture, price and store, so they don't have to type them.
//
// The server fetches a URL someone else chose, so it only talks to public
// web servers: http(s) on the normal ports, and every address the name
// resolves to is checked at connect time (no localhost, private networks,
// link-local or cloud metadata addresses), including after redirects.

const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const zlib = require('zlib');

const MAX_BYTES = 1.5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;

function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // multicast and reserved
    );
  }
  if (net.isIPv6(address)) {
    const v = address.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v) || v.startsWith('64:ff9b:') || v.startsWith('2001:db8');
  }
  return true;
}

// dns.lookup that refuses private addresses: used as the socket's lookup, so
// the address checked is the one connected to.
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: options.family || 4 }];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return callback(new Error('That address is not allowed.'));
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

function checkUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That link does not look right.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Only web links can be read.');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('That link does not look right.');
  if (url.username || url.password) throw new Error('That link does not look right.');
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw new Error('That address is not allowed.');
  }
  if (!url.hostname.includes('.') || /\.(local|internal|localhost)$/i.test(url.hostname)) {
    throw new Error('That address is not allowed.');
  }
  return url;
}

function getOnce(url) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(
      url,
      {
        method: 'GET',
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; WedDesignerLinkPreview/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept-Language': 'en-US,en;q=0.8',
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url).toString() });
        }
        if (res.statusCode >= 400) {
          res.resume();
          return reject(new Error(`The store answered ${res.statusCode}.`));
        }
        const type = String(res.headers['content-type'] || '');
        if (type && !/html|xml/i.test(type)) {
          res.resume();
          return reject(new Error('That link is not a web page.'));
        }
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        let stream = res;
        if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        const chunks = [];
        let size = 0;
        stream.on('data', (c) => {
          size += c.length;
          if (size > MAX_BYTES) {
            // The head of the page holds what we need.
            stream.destroy();
            req.destroy();
            resolve({ html: Buffer.concat(chunks).toString('utf8'), url: url.toString() });
            return;
          }
          chunks.push(c);
        });
        stream.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8'), url: url.toString() }));
        stream.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new Error('The store took too long to answer.')));
    req.on('error', reject);
    req.end();
  });
}

async function fetchPage(raw) {
  let url = checkUrl(raw);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const result = await getOnce(url);
    if (!result.redirect) return result;
    url = checkUrl(result.redirect);
  }
  throw new Error('That link redirects too many times.');
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', reg: '®', copy: '©', trade: '™',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', egrave: 'è',
};
function decode(s) {
  return String(s || '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
      return ENTITIES[k] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function metaTags(html) {
  const tags = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const content = (tag.match(/\bcontent\s*=\s*"([^"]*)"/i) || tag.match(/\bcontent\s*=\s*'([^']*)'/i) || [])[1];
    if (key && content !== undefined && !(key.toLowerCase() in tags)) tags[key.toLowerCase()] = decode(content);
  }
  return tags;
}

// schema.org Product data, which most stores publish for search engines.
function jsonLdProduct(html) {
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const queue = Array.isArray(data) ? [...data] : [data];
    while (queue.length) {
      const node = queue.shift();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { queue.push(...node); continue; }
      const type = [].concat(node['@type'] || []).map(String);
      if (type.some((t) => /^(Product|ProductGroup)$/i.test(t))) return node;
      if (node['@graph']) queue.push(...[].concat(node['@graph']));
      if (node.mainEntity) queue.push(node.mainEntity);
    }
  }
  return null;
}

function toPrice(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null;
}

function firstOffer(offers) {
  const list = [].concat(offers || []);
  for (const o of list) {
    if (!o || typeof o !== 'object') continue;
    const price = toPrice(o.price ?? o.lowPrice ?? (o.priceSpecification || {}).price);
    if (price) return { price, currency: o.priceCurrency || (o.priceSpecification || {}).priceCurrency || null };
  }
  return null;
}

function imageOf(value) {
  const v = [].concat(value || [])[0];
  if (!v) return '';
  return typeof v === 'string' ? v : v.url || v.contentUrl || '';
}

// Some big stores (Amazon) put the picture and price in the page, not in
// tags: look for the usual spots.
function pageFallbacks(html) {
  const img =
    (html.match(/id=["']landingImage["'][^>]*data-old-hires=["']([^"']+)["']/i) ||
      html.match(/data-old-hires=["']([^"']+)["'][^>]*id=["']landingImage["']/i) ||
      html.match(/id=["']landingImage["'][^>]*\bsrc=["']([^"']+)["']/i) ||
      [])[1];
  const price = (html.match(/<span class=["']a-offscreen["']>\s*\$\s*([0-9][0-9,]*\.?[0-9]{0,2})\s*<\/span>/i) || [])[1];
  return { image: img || '', price: price ? toPrice(price) : null };
}

// "Amazon.com: KitchenAid Artisan … : Home & Kitchen" → "KitchenAid Artisan …"
function tidyTitle(title, store) {
  let t = title.replace(/^(amazon\.com|amazon)\s*:\s*/i, '').replace(/\s*:\s*(home & kitchen|kitchen & dining|everything else|toys & games|electronics)$/i, '');
  for (const sep of [' | ', ' - ', ' – ', ' — ', ' : ']) {
    const parts = t.split(sep);
    if (parts.length > 1 && store && parts[parts.length - 1].toLowerCase().includes(store.toLowerCase().split(' ')[0])) {
      t = parts.slice(0, -1).join(sep);
    }
  }
  // Marketplace titles run on with features after a bar: keep the product.
  const head = t.split(' | ')[0];
  if (head.length >= 15) t = head;
  if (t.length > 100) t = t.slice(0, 100).replace(/[\s,|:;-]+\S*$/, '') + '…';
  return t.trim();
}

function absolute(src, base) {
  if (!src) return '';
  try {
    const u = new URL(src, base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

const STORE_NAMES = {
  'amazon.com': 'Amazon', 'target.com': 'Target', 'crateandbarrel.com': 'Crate & Barrel',
  'williams-sonoma.com': 'Williams Sonoma', 'potterybarn.com': 'Pottery Barn', 'westelm.com': 'West Elm',
  'walmart.com': 'Walmart', 'bedbathandbeyond.com': 'Bed Bath & Beyond', 'macys.com': "Macy's",
  'kohls.com': "Kohl's", 'etsy.com': 'Etsy', 'wayfair.com': 'Wayfair', 'costco.com': 'Costco',
  'surlatable.com': 'Sur La Table', 'anthropologie.com': 'Anthropologie', 'ikea.com': 'IKEA',
  'rei.com': 'REI', 'bestbuy.com': 'Best Buy', 'apple.com': 'Apple', 'lecreuset.com': 'Le Creuset',
};

function storeName(hostname) {
  const host = hostname.replace(/^www\./, '').toLowerCase();
  for (const [domain, name] of Object.entries(STORE_NAMES)) {
    if (host === domain || host.endsWith('.' + domain)) return name;
  }
  const main = host.split('.').slice(-2, -1)[0] || host;
  return main.charAt(0).toUpperCase() + main.slice(1);
}

// What a page says about the product on it. Anything missing comes back
// empty for the couple to fill in.
function parseProduct(html, pageUrl) {
  const head = html.slice(0, 600000);
  const tags = metaTags(head);
  const product = jsonLdProduct(html) || {};
  const offer = firstOffer(product.offers);
  const title =
    decode(product.name) ||
    tags['og:title'] ||
    tags['twitter:title'] ||
    decode((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  const price =
    (offer && offer.price) ||
    toPrice(tags['product:price:amount'] || tags['og:price:amount'] || tags['price'] || tags['twitter:data1']);
  const currency =
    (offer && offer.currency) || tags['product:price:currency'] || tags['og:price:currency'] || tags['pricecurrency'] || null;
  const fallback = pageFallbacks(html);
  const image = absolute(
    imageOf(product.image) || tags['og:image:secure_url'] || tags['og:image'] || tags['twitter:image'] || fallback.image,
    pageUrl,
  );
  const host = new URL(pageUrl).hostname;
  const store = (tags['og:site_name'] || storeName(host)).slice(0, 60);
  const finalPrice = price || fallback.price || null;
  return {
    title: tidyTitle(title, store).slice(0, 200),
    imageUrl: image,
    price: finalPrice,
    currency: finalPrice ? String(currency || 'USD').toUpperCase().slice(0, 3) : null,
    store,
    url: pageUrl,
  };
}

async function previewLink(raw) {
  const { html, url } = await fetchPage(raw);
  return parseProduct(html, url);
}

module.exports = { previewLink, parseProduct, checkUrl, isPrivateAddress, storeName };
