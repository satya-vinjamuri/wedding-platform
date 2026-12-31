// The RSVP household helpers in routes/rsvpPeople.js: name search with
// nicknames, people and plus-one seats, older guest docs, the deadline,
// and checking a guest's replies.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const p = require('../routes/rsvpPeople');

test('names are compared without accents, case or punctuation', () => {
  assert.equal(p.normalizeName('  Ána  Núñez-López! '), 'ana nunez lopez');
  assert.deepEqual(p.nameTokens('Daniel and Maya Cohen'), ['daniel', 'maya', 'cohen']);
  assert.equal(p.normalizeName(null), '');
});

test('name search allows nicknames both ways, and every typed word must match', () => {
  assert.ok(p.nameMatches('Bob Smith', 'Robert Smith'));
  assert.ok(p.nameMatches('robert smith', 'Bob & Ann Smith'));
  assert.ok(p.nameMatches('Liz', 'Elizabeth Taylor'));
  assert.ok(!p.nameMatches('Bob Jones', 'Robert Smith'));
  assert.ok(!p.nameMatches('', 'Robert Smith'));
  assert.ok(p.sameName('kate', 'katherine'));
  assert.ok(!p.sameName('kate', 'karen'));
});

test('a search needs a first and last name, so the list cannot be walked a letter at a time', () => {
  assert.ok(p.isSearchableName('Ann Lee'));
  assert.ok(!p.isSearchableName('Ann'));
  assert.ok(!p.isSearchableName('A B'));
  assert.ok(!p.isSearchableName('Ann and'));
});

test('an older guest doc reads as one person plus allowedGuests - 1 seats', () => {
  const old = { name: 'Kim Lee', allowedGuests: 3 };
  assert.deepEqual(p.peopleOf(old).map((x) => [x.id, x.name, x.plusOne]), [['m1', 'Kim Lee', false], ['p1', '', true], ['p2', '', true]]);
  assert.equal(p.plusOneCount({ name: 'x' }), 0);
});

test('a household lists its members, then plus-one seats with any names given', () => {
  const g = { members: [{ id: 'm1', name: ' Robert ' }, { id: 'm2', name: 'Ann' }, { name: 'no id' }], plusOnes: 2, plusOneGuests: [{ id: 'p2', name: 'Guest Two' }] };
  assert.deepEqual(p.peopleOf(g).map((x) => `${x.id}:${x.name}`), ['m1:Robert', 'm2:Ann', 'p1:', 'p2:Guest Two']);
  assert.equal(p.plusOneCount({ members: [{ id: 'm1' }], allowedGuests: 4 }), 0, 'households ignore the old seat count');
  assert.equal(p.plusOneCount({ plusOnes: -3 }), 0);
});

test('editing members keeps ids of people already there, so their replies stay with them', () => {
  const existing = [{ id: 'm1', name: 'Robert' }, { id: 'm2', name: 'Ann' }];
  const out = p.normalizeMembers([{ id: 'm2', name: 'Ann B' }, 'New Kid', { id: 'm9', name: 'Faked id' }, '  '], existing);
  assert.deepEqual(out, [{ id: 'm2', name: 'Ann B' }, { id: 'm3', name: 'New Kid' }, { id: 'm4', name: 'Faked id' }]);
  assert.deepEqual(p.normalizeMembers('not a list'), []);
});

test('household names share a last name when everyone has it', () => {
  assert.equal(p.householdName([{ name: 'Jordan Rivera' }, { name: 'Sam Rivera' }]), 'Jordan & Sam Rivera');
  assert.equal(p.householdName([{ name: 'A Smith' }, { name: 'B Jones' }, { name: 'C Lee' }]), 'A Smith, B Jones & C Lee');
  assert.equal(p.householdName([{ name: 'Solo' }]), 'Solo');
  assert.equal(p.householdName([]), '');
});

test('RSVP settings: meals only when there are options; plus-ones unless switched off', () => {
  const s = p.rsvpSettings({ rsvpSettings: { mealOptions: [' Fish ', '', 'Veg'], events: { e1: { meals: true, plusOnes: false } } } });
  assert.deepEqual(s.mealOptions, ['Fish', 'Veg']);
  assert.equal(s.lockAtDeadline, true);
  assert.deepEqual(p.eventOptions(s, 'e1'), { askMeal: true, plusOnes: false });
  assert.deepEqual(p.eventOptions(s, 'other'), { askMeal: false, plusOnes: true });
  assert.deepEqual(p.eventOptions(p.rsvpSettings({ rsvpSettings: { events: { e1: { meals: true } } } }), 'e1').askMeal, false);
});

test('RSVPs close at the end of the deadline day in the last time zone (UTC-12)', () => {
  const data = { rsvpDeadline: '2027-05-01' };
  assert.equal(p.deadlineState(data, new Date('2027-05-02T11:59:00Z')).locked, false);
  assert.equal(p.deadlineState(data, new Date('2027-05-02T12:00:00Z')).locked, true);
  assert.equal(p.deadlineState({ ...data, rsvpSettings: { lockAtDeadline: false } }, new Date('2030-01-01')).locked, false);
  assert.deepEqual(p.deadlineState({ rsvpDeadline: 'soon' }), { deadline: '', locked: false });
});

test('older household replies count the first guestsAttending people as coming', () => {
  const old = { name: 'Kim Lee', allowedGuests: 3, eventResponses: { Ceremony: 'yes' }, guestsAttending: 2 };
  assert.deepEqual(p.personReplies(old, { id: 'e1', name: 'Ceremony' }).map((x) => x.reply), ['yes', 'yes', 'no']);
  assert.deepEqual(p.personReplies(old, { id: 'e2', name: 'Party' }).map((x) => x.reply), ['', '', '']);
  const g = { members: [{ id: 'm1', name: 'A' }], responses: { e1: { m1: 'maybe' } } };
  assert.deepEqual(p.personReplies(g, { id: 'e1' }).map((x) => x.reply), ['']);
  assert.equal(p.mealFor({ meals: { e1: { m1: ' Fish ' } } }, { id: 'e1' }, 'm1'), 'Fish');
});

const guest = { members: [{ id: 'm1', name: 'Robert' }, { id: 'm2', name: 'Ann' }], plusOnes: 1 };
const events = [{ id: 'e1', name: 'Ceremony' }, { id: 'e2', name: 'Reception' }];
const settings = p.rsvpSettings({ rsvpSettings: { mealOptions: ['Fish', 'Veg'], events: { e2: { meals: true }, e1: { plusOnes: false } } } });

test('replies: everyone on the invitation must answer every event', () => {
  const r = p.buildReplies(guest, events, settings, { replies: { e1: { m1: 'yes', m2: 'yes' }, e2: { m1: 'no' } } });
  assert.match(r.error, /reply for everyone.*Reception/);
});

test('replies: a plus-one needs a name, and comes only where allowed', () => {
  const noName = p.buildReplies(guest, events, settings, { replies: { e1: { m1: 'no', m2: 'no' }, e2: { m1: 'no', m2: 'no', p1: 'yes' } } });
  assert.match(noName.error, /guest's name/);
  const ok = p.buildReplies(guest, events, settings, {
    replies: { e1: { m1: 'yes', m2: 'no', p1: 'yes' }, e2: { m1: 'yes', m2: 'no', p1: 'yes' } },
    meals: { e2: { m1: 'Fish', p1: 'Veg' } },
    plusOneGuests: [{ id: 'p1', name: 'Pal' }],
  });
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.fields.responses.e1, { m1: 'yes', m2: 'no' }, 'no plus-ones at the ceremony');
  assert.deepEqual(ok.fields.responses.e2, { m1: 'yes', m2: 'no', p1: 'yes' });
  assert.deepEqual(ok.fields.meals.e2, { m1: 'Fish', p1: 'Veg' });
  assert.equal(ok.fields.guestsAttending, 2);
  assert.deepEqual(ok.fields.eventResponses, { e1: 'yes', e2: 'yes' });
  assert.equal(ok.fields.rsvpStatus, 'confirmed');
  assert.deepEqual(ok.fields.plusOneGuests, [{ id: 'p1', name: 'Pal' }]);
});

test('replies: everyone attending a meal event picks a listed meal', () => {
  const r = p.buildReplies(guest, events, settings, { replies: { e1: { m1: 'no', m2: 'no' }, e2: { m1: 'yes', m2: 'no' } }, meals: { e2: { m1: 'Steak' } } });
  assert.match(r.error, /choose a meal.*Reception/);
});
