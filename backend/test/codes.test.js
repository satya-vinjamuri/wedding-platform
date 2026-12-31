// Wedding and invitation code rules (lib/codes.js), with a fake Firestore.
// No Firebase, no network.
const path = require('path');
const codes = require(path.join(__dirname, '..', 'lib', 'codes'));

let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };

// Just enough of Firestore for where('websiteSlug', '==', x).limit(n).get().
function fakeDb(docs) {
  return {
    queries: [],
    collection(name) {
      const db = this;
      return {
        where(field, op, value) {
          db.queries.push(value);
          return {
            limit(n) {
              return {
                async get() {
                  const hits = Object.entries(docs).filter(([, d]) => d[field] === value).slice(0, n)
                    .map(([id, d]) => ({ id, data: () => d }));
                  return { empty: hits.length === 0, docs: hits };
                },
              };
            },
          };
        },
      };
    },
  };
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
  check('published: no flag (older sites)', codes.isPublished({}));

  const db = fakeDb({
    coupleA: { websiteSlug: long, isPublished: true },
    coupleB: { websiteSlug: "o'brien-zoë-2027-06" },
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

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
