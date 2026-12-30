// The Amazon Creators API client, against a fake Amazon. No real keys or calls.
const path = require('path');
const amazon = require(path.join(__dirname, '..', 'lib', 'amazonCreators'));

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };

const env = { AMAZON_CREATORS_CREDENTIAL_ID: 'test-id', AMAZON_CREATORS_CREDENTIAL_SECRET: 'test-secret', AMAZON_PARTNER_TAG: 'testtag-20' };

function fakeAmazon({ searchStatus = 200 } = {}) {
  const calls = [];
  const impl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body });
    if (url.endsWith('/auth/o2/token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'tok-1', token_type: 'bearer', expires_in: 3600 }) };
    }
    if (searchStatus !== 200) return { ok: false, status: searchStatus, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        searchResult: {
          items: [
            {
              asin: 'B00005UP2P',
              detailPageURL: 'https://www.amazon.com/dp/B00005UP2P?tag=testtag-20&linkCode=ogi',
              itemInfo: { title: { displayValue: 'KitchenAid Artisan Stand Mixer' } },
              images: { primary: { large: { url: 'https://m.media-amazon.com/images/I/big.jpg' } } },
              offersV2: { listings: [{ price: { money: { amount: 449.99, currency: 'USD', displayAmount: '$449.99' } } }] },
            },
            { asin: 'B0NOPRICE', detailPageURL: 'https://www.amazon.com/dp/B0NOPRICE', itemInfo: { title: { displayValue: 'Linen napkins' } } },
            { asin: 'B0NOTITLE', detailPageURL: 'https://www.amazon.com/dp/B0NOTITLE' },
          ],
        },
      }),
    };
  };
  return { impl, calls };
}

(async () => {
  check('off without settings', !amazon.isEnabled({}) && !amazon.isEnabled({ AMAZON_PARTNER_TAG: 'x-20' }));
  check('on with id, secret and tag', amazon.isEnabled(env));
  check('North America token host by default', amazon.settings(env).tokenUrl === 'https://api.amazon.com/auth/o2/token');
  check('Europe token host for 3.2', amazon.settings({ ...env, AMAZON_CREATORS_CREDENTIAL_VERSION: '3.2' }).tokenUrl === 'https://api.amazon.co.uk/auth/o2/token');

  try {
    await amazon.searchAmazon('mixer', { env: {} });
    check('refuses when not set up', false);
  } catch (e) {
    check('refuses when not set up', e.code === 'not_configured', e.message);
  }

  amazon._reset();
  const fake = fakeAmazon();
  const items = await amazon.searchAmazon('stand mixer', { env, fetchImpl: fake.impl });
  const [token, search] = fake.calls;
  check('asks for a token the documented way', token.url === 'https://api.amazon.com/auth/o2/token' && token.body.grant_type === 'client_credentials' && token.body.client_id === 'test-id' && token.body.scope === 'creatorsapi::default', token);
  check('searches with the token, tag and marketplace', search.url === 'https://creatorsapi.amazon/catalog/v1/searchItems' && search.headers.Authorization === 'Bearer tok-1' && search.headers['x-marketplace'] === 'www.amazon.com' && search.body.partnerTag === 'testtag-20' && search.body.keywords === 'stand mixer' && search.body.resources.includes('offersV2.listings.price'), search);
  check('maps a result to a gift', items[0].title === 'KitchenAid Artisan Stand Mixer' && items[0].price === 449.99 && items[0].imageUrl.endsWith('big.jpg') && items[0].store === 'Amazon' && items[0].asin === 'B00005UP2P', items[0]);
  check('keeps the tag Amazon put on the link', items[0].url === 'https://www.amazon.com/dp/B00005UP2P?tag=testtag-20&linkCode=ogi', items[0].url);
  check('adds the tag when the link has none', items[1].url === 'https://www.amazon.com/dp/B0NOPRICE?tag=testtag-20' && items[1].price === null, items[1]);
  check('skips results without a title', items.length === 2, items);

  await amazon.searchAmazon('towels', { env, fetchImpl: fake.impl });
  check('reuses the token for an hour', fake.calls.filter((c) => c.url.endsWith('/auth/o2/token')).length === 1);

  amazon._reset();
  try {
    await amazon.searchAmazon('mixer', { env, fetchImpl: fakeAmazon({ searchStatus: 403 }).impl });
    check('explains a refused search', false);
  } catch (e) {
    check('explains a refused search', /approved/.test(e.message), e.message);
  }

  check('tags pasted Amazon links', amazon.withPartnerTag('https://www.amazon.com/dp/X?th=1', env) === 'https://www.amazon.com/dp/X?th=1&tag=testtag-20');
  check('leaves other stores alone', amazon.withPartnerTag('https://www.target.com/p/x', env) === 'https://www.target.com/p/x');
  check('leaves an existing tag alone', amazon.withPartnerTag('https://www.amazon.com/dp/X?tag=couple-20', env) === 'https://www.amazon.com/dp/X?tag=couple-20');
  check('no tag set: links unchanged', amazon.withPartnerTag('https://www.amazon.com/dp/X', {}) === 'https://www.amazon.com/dp/X');
  check('not fooled by look-alike hosts', amazon.withPartnerTag('https://amazon.com.evil.example/dp/X', env) === 'https://amazon.com.evil.example/dp/X');

  console.log(failed ? `${failed} FAILED` : 'All Amazon tests passed');
  process.exit(failed ? 1 : 0);
})();
