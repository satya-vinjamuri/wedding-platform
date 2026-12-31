// Wedding and invitation code rules (lib/codes.js), with a fake Firestore.
// No Firebase, no network.
const path = require('path');
const codes = require(path.join(__dirname, '..', 'lib', 'codes'));

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };

// Just enough of Firestore: where (==, >=, <=), chained, then limit and get.
function fakeDb(docs) {
  const ops = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
  const query = (filters, n) => ({
    where: (field, op, value) => query([...filters, [field, op, value]], n),
    limit: (m) => query(filters, m),
    async get() {
      const hits = Object.entries(docs)
        .filter(([, d]) => filters.every(([f, op, v]) => d[f] !== undefined && ops[op](d[f], v)))
        .slice(0, n ?? Infinity)
        .map(([id, d]) => ({ id, data: () => d }));
      return { empty: hits.length === 0, docs: hits };
    },
  });
  return { collection: () => query([]) };
}

(async () => {
  // Invitation codes: exactly as before.
  for (let i = 0; i < 200; i += 1) {
    const c = codes.newInviteCode();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(c)) { check('new invite code format', false, c); break; }
  }
  check('new invite codes are 8 from the alphabet', true);
  check('invite code typed with dash and lower case', codes.normalizeInviteCode(' abcd-efgh ') === 'ABCDEFGH');
  check('looks like invite: ABCD-EFGH', codes.looksLikeInviteCode('abcd-efgh'));
  check('not invite: 7 chars', !codes.looksLikeInviteCode('ABCDEFG'));
  check('not invite: 9 chars', !codes.looksLikeInviteCode('ABCDEFGHJ'));
  check('not invite: has O (not in alphabet)', !codes.looksLikeInviteCode('ABCDEFGO'));
  check('not invite: long wedding code', !codes.looksLikeInviteCode('priya-and-arjun'));

  // Wedding codes: what the website saves, any length.
  const long = 'test-codefix-ava-and-noah-lakeside-garden-wedding-2099';
  const veryLong = `${'a'.repeat(300)}-wedding`;
  check('site code kept as is', codes.normalizeWeddingCode(long) === long);
  check('300+ characters kept (no length limit)', codes.normalizeWeddingCode(veryLong) === veryLong);
  check('typed like the site does it', codes.normalizeWeddingCode('  Priya and Arjun!! ') === 'priya-and-arjun');
  check('valid: site code', codes.isValidWeddingCode(long));
  check('valid: very long', codes.isValidWeddingCode(veryLong));
  check('valid: short (1 char)', codes.isValidWeddingCode('a'));
  check('invalid: empty', !codes.isValidWeddingCode(''));
  check('invalid: capitals', !codes.isValidWeddingCode('Priya'));
  check('candidates for an old name code',
    JSON.stringify(codes.weddingCodeCandidates("O'Brien Zoë-2027-06")) === JSON.stringify(['obrien-zo-2027-06', "o'brien-zoë-2027-06"]),
    codes.weddingCodeCandidates("O'Brien Zoë-2027-06"));
  check('one candidate when already clean', codes.weddingCodeCandidates(long).length === 1);
  check('published: flag true', codes.isPublished({ isPublished: true }));
  check('published: flag false', !codes.isPublished({ isPublished: false }));
  check('published: no flag, completed (older sites)', codes.isPublished({ formCompleted: true }));
  check('not published: no flag, never completed', !codes.isPublished({}));

  const db = fakeDb({
    coupleA: { websiteSlug: long, isPublished: true },
    coupleB: { websiteSlug: "o'brien-zoë-2027-06", formCompleted: true },
    coupleC: { websiteSlug: 'avanoahs' },
  });
  const a = await codes.findWeddingByCode(db, ` ${long.toUpperCase()} `);
  check('finds the site code typed in capitals with spaces', a && a.id === 'coupleA', a);
  const b = await codes.findWeddingByCode(db, "O'Brien Zoë-2027-06");
  check('finds an old name code with other characters', b && b.id === 'coupleB', b);
  const c = await codes.findWeddingByCode(db, 'AVANOAHS');
  check('8-letter wedding code that could pass for an invite', c && c.id === 'coupleC', c);
  check('unknown code', (await codes.findWeddingByCode(db, 'nobody-here')) === null);
  check('empty code reads nothing', (await codes.findWeddingByCode(fakeDb({}), '   ')) === null);
  check('taken by another wedding', await codes.isWeddingCodeTaken(db, long, 'coupleZ'));
  check('own code is not taken', !(await codes.isWeddingCodeTaken(db, long, 'coupleA')));

  // Name search: the couple's names and the wedding month.
  const S = (q) => codes.searchWeddingsByNames(sdb, q);
  const sdb = fakeDb({
    w1: { brideName: 'Priya Shah', groomName: 'Arjun Rao', weddingDate: '2027-06-12', weddingLocation: 'Napa', websiteSlug: 'priya-and-arjun', isPublished: true },
    w2: { brideName: 'Priyanka Iyer', groomName: 'Dev Mehta', weddingDate: '2027-06-20', websiteSlug: 'golden-vows-41', isPublished: true },
    w3: { brideName: 'Priya Nair', groomName: 'Sam Cole', weddingDate: '2027-07-02', websiteSlug: 'priya-sam', isPublished: true },
    w4: { brideName: 'Priya Draft', groomName: 'Max', weddingDate: '2027-06-03', websiteSlug: 'draft', isPublished: false },
    w5: { brideName: 'Zoë O\u2019Brien', groomName: 'Raj Patel', weddingDate: '2027-06-30', websiteSlug: 'zoe-raj', isPublished: true, enablePassword: true, weddingLocation: 'Secret Barn' },
    w6: { brideName: 'Ann Lee', groomName: 'Ben Cho', weddingDate: '2027-08-01', websiteSlug: 'ann-lee-ben-cho-2027-06', formCompleted: true },
    w7: { brideName: 'Old', groomName: 'Unfinished', weddingDate: '2027-06-05', websiteSlug: 'old-unfinished' },
  });
  let r = await S({ bride: 'priya', groom: '', year: '2027', month: '6' });
  check('partial first name, one box', JSON.stringify(r.results.map((x) => x.code)) === JSON.stringify(['priya-and-arjun', 'golden-vows-41']), r);
  check('whole-word match ranks first', r.results[0].code === 'priya-and-arjun');
  check('other months and unpublished left out', !r.results.some((x) => ['priya-sam', 'draft', 'old-unfinished'].includes(x.code)));
  r = await S({ bride: 'RAO', groom: 'pri', year: 2027, month: '06' });
  check('any case, either box, surname', r.results.length === 1 && r.results[0].code === 'priya-and-arjun', r);
  check('result shows the couple and place', r.results[0].coupleName === 'Priya Shah & Arjun Rao' && r.results[0].location === 'Napa' && r.results[0].weddingDate === '2027-06-12');
  r = await S({ bride: 'zoe obrien', groom: '', year: '2027', month: '6' });
  check('accents and apostrophes ignored', r.results.length === 1 && r.results[0].code === 'zoe-raj', r);
  check('password-protected site hides its place', r.results[0].location === '');
  r = await S({ bride: 'Ann Lee', groom: 'Ben Cho', year: '2027', month: '6' });
  check('older name-based code still found', r.results.length === 1 && r.results[0].code === 'ann-lee-ben-cho-2027-06', r);
  check('no match', (await S({ bride: 'nobody', groom: '', year: '2027', month: '6' })).results.length === 0);
  check('too short', (await S({ bride: 'p', groom: '', year: '2027', month: '6' })).results.length === 0);
  check('bad month', (await S({ bride: 'priya', groom: '', year: '2027', month: '13' })).results.length === 0);
  const many = {};
  for (let i = 0; i < 14; i += 1) many[`m${i}`] = { brideName: `Asha ${i}`, groomName: 'Kai', weddingDate: '2028-05-10', websiteSlug: `asha-${i}`, isPublished: true };
  r = await codes.searchWeddingsByNames(fakeDb(many), { bride: 'asha', groom: '', year: '2028', month: '5' });
  check('a short list, and says when there are more', r.results.length === 10 && r.tooBroad === true, r.results.length);

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
