// Tests for households, name search, per-person replies, meals, plus-ones and
// the deadline lock. Firestore and firebase-admin are stubbed.
const path = require('path');
const root = path.join(__dirname, '..');
const Module = require('module');
const orig = Module._load;
const base = () => ({
  h1: { name: 'Robert & Ann Smith', members: [{ id: 'm1', name: 'Robert Smith' }, { id: 'm2', name: 'Ann Smith' }], plusOnes: 1, phone: '4155550101', email: 'smiths@example.com', invitedEvents: [], eventResponses: {}, rsvpStatus: 'pending' },
  h2: { name: 'Robert Smith', members: [{ id: 'm1', name: 'Robert Smith' }], plusOnes: 0, invitedEvents: ['e1'], eventResponses: {}, rsvpStatus: 'pending' },
  h3: { name: 'Kim Lee', phone: '4155550103', normalizedPhone: '4155550103', allowedGuests: 2, invitedEvents: ['AllEvents'], eventResponses: {}, rsvpStatus: 'pending' },
});
const settings = { mealOptions: ['Chicken', 'Fish', 'Veg'], events: { e2: { meals: true }, e1: { plusOnes: false } } };
const weddings = {
  w1: { id: 'w1', data: { websiteSlug: 'smiths', isPublished: true, rsvpDeadline: '2099-01-01', rsvpSettings: settings,
    weddingEvents: [{ id: 'e1', name: 'Ceremony' }, { id: 'e2', name: 'Reception' }] }, guests: base() },
  draft: { id: 'draft', data: { websiteSlug: 'draft', isPublished: false }, guests: base() },
};
const unsaved = {};
function guestRef(w, id) {
  return { id, w, get: async () => ({ id, exists: !!w.guests[id], data: () => w.guests[id] }),
    update: async (u) => { Object.assign(w.guests[id], u); }, delete: async () => { delete w.guests[id]; } };
}
function guestsCol(w) {
  let n = 0;
  const docs = () => Object.keys(w.guests).map((id) => ({ id, data: () => w.guests[id] }));
  return { doc: (id) => guestRef(w, id || 'auto' + (++n)), get: async () => ({ docs: docs() }),
    where: (f, _op, v) => ({ get: async () => ({ docs: docs().filter((d) => d.data()[f] === v) }) }) };
}
const refOf = (w) => ({ id: w.id, collection: () => guestsCol(w) });
const fakeDb = {
  batch: () => { const ops = []; return { set: (r, d) => ops.push([r, d]), commit: async () => ops.forEach(([r, d]) => { r.w.guests[r.id] = d; }) }; },
  collection: () => ({
    where: (_f, _op, slug) => ({ limit: () => ({ get: async () => {
      const w = Object.values(weddings).find((x) => x.data.websiteSlug === slug);
      return w ? { empty: false, docs: [{ data: () => w.data, ref: refOf(w) }] } : { empty: true, docs: [] };
    } }) }),
    doc: (id) => ({
      get: async () => { const w = weddings[id]; return w ? { exists: true, data: () => w.data, ref: refOf(w) } : { exists: false, data: () => undefined }; },
      collection: () => guestsCol(weddings[id] || (unsaved[id] = unsaved[id] || { id, guests: {} })),
    }),
  }),
};
Module._load = function (req, parent, ...rest) {
  if (req === 'firebase-admin') return { auth: () => ({ verifyIdToken: async (t) => ({ uid: t }) }) };
  if (req.endsWith('firebase/firebase')) return fakeDb;
  return orig.call(this, req, parent, ...rest);
};
const express = require(path.join(root, 'node_modules/express'));
const app = express(); app.use(express.json());
app.use('/api/rsvp', require(path.join(root, 'routes/rsvp')));
let failed = 0; let passed = 0;
const check = (name, ok, extra) => { if (ok) passed++; else failed++; if (!ok) console.log(`FAIL ${name} ${JSON.stringify(extra)}`); };
const server = app.listen(0, async () => {
  const b = `http://127.0.0.1:${server.address().port}/api/rsvp`;
  const call = async (method, u, body, tok) => {
    const headers = { 'Content-Type': 'application/json' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    const r = await fetch(b + u, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return [r.status, await r.json().catch(() => null)];
  };
  const W = weddings.w1;
  let s, d;
  try {
    // ---- find by name ----
    [s, d] = await call('GET', '/w/w1/find?name=Bob%20Smith');
    check('Bob finds both Robert Smiths', s === 200 && d.matches.length === 2, [s, d]);
    check('matches show people, not contact details', d.matches[0].people.includes('Robert Smith') && !JSON.stringify(d).includes('4155550101') && !JSON.stringify(d).includes('@'), d);
    [s, d] = await call('GET', '/w/w1/find?name=ann%20smith');
    check('member name finds household', s === 200 && d.matches.length === 1 && d.matches[0].id === 'h1', d);
    [s, d] = await call('GET', '/w/w1/find?name=Smith');
    check('one word is not enough', s === 400, [s, d]);
    [s, d] = await call('GET', '/w/w1/find?name=Zed%20Nobody');
    check('no match 404', s === 404, [s, d]);
    [s] = await call('GET', '/w/draft/find?name=Ann%20Smith');
    check('unpublished wedding 404', s === 404);
    [s, d] = await call('GET', '/w/w1/find?name=Kim%20Lee');
    check('older invitation found by name', s === 200 && d.matches[0].id === 'h3', d);

    // ---- invitation ----
    [s, d] = await call('GET', '/w/w1/invitation/h1');
    check('invitation people: 2 members + 1 plus-one seat', s === 200 && d.people.length === 3 && d.people[2].plusOne === true, d);
    const e1 = d.events.find((e) => e.id === 'e1'); const e2 = d.events.find((e) => e.id === 'e2');
    check('event options', e1.plusOnes === false && e1.askMeal === false && e2.askMeal === true && e2.plusOnes === true, d.events);
    check('meal options + not locked', JSON.stringify(d.mealOptions) === '["Chicken","Fish","Veg"]' && d.locked === false && d.deadline === '2099-01-01', d);
    check('no phone/email in invitation', d.phone === undefined && !JSON.stringify(d).includes('@'), d);
    check('allowedGuests for mobile', d.allowedGuests === 3, d.allowedGuests);
    [s, d] = await call('GET', '/w/w1/invitation/h3');
    check('older invitation: 1 person + 1 seat', s === 200 && d.people.length === 2 && d.people[0].name === 'Kim Lee', d);
    [s] = await call('GET', '/w/w1/invitation/nope');
    check('unknown invitation 404', s === 404);

    // ---- submit, per person ----
    const all = (r) => ({ e1: { m1: r, m2: r }, e2: { m1: r, m2: r } });
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h1', replies: { e1: { m1: 'yes' }, e2: { m1: 'no', m2: 'no' } } });
    check('everyone named must reply', s === 400 && /everyone/.test(d.error), [s, d]);
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h1', replies: all('yes'), meals: { e2: { m1: 'Fish' } } });
    check('meal needed for each attending person', s === 400 && /meal/.test(d.error), [s, d]);
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h1', replies: all('yes'), meals: { e2: { m1: 'Fish', m2: 'Steak' } } });
    check('meal must be one of the options', s === 400, [s, d]);
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h1', replies: { ...all('yes'), e2: { m1: 'yes', m2: 'yes', p1: 'yes' } }, meals: { e2: { m1: 'Fish', m2: 'Veg', p1: 'Chicken' } } });
    check('plus-one needs a name', s === 400 && /name/.test(d.error), [s, d]);
    [s, d] = await call('POST', '/w/w1/submit', {
      guestId: 'h1',
      replies: { e1: { m1: 'yes', m2: 'no', p1: 'yes', x9: 'yes' }, e2: { m1: 'yes', m2: 'yes', p1: 'yes', x9: 'yes' } },
      meals: { e2: { m1: 'Fish', m2: 'Veg', p1: 'Chicken', x9: 'Fish' } },
      plusOneGuests: [{ id: 'p1', name: 'Pat Doe' }, { id: 'p2', name: 'Sneaky Extra' }],
    });
    check('valid reply accepted', s === 200, [s, d]);
    const h1 = W.guests.h1;
    check('plus-one not added where not allowed (e1)', h1.responses.e1.p1 === undefined && h1.responses.e1.m1 === 'yes' && h1.responses.e1.m2 === 'no', h1.responses);
    check('plus-one added with name at e2', h1.responses.e2.p1 === 'yes' && JSON.stringify(h1.plusOneGuests) === '[{"id":"p1","name":"Pat Doe"}]', h1);
    check('nobody else can be added', !JSON.stringify(h1.responses).includes('x9') && !JSON.stringify(h1).includes('Sneaky') && !JSON.stringify(h1.meals).includes('x9'), h1);
    check('meals stored', h1.meals.e2.p1 === 'Chicken' && h1.meals.e2.m2 === 'Veg', h1.meals);
    check('household fields for mobile', h1.eventResponses.e1 === 'yes' && h1.eventResponses.e2 === 'yes' && h1.guestsAttending === 3 && h1.rsvpStatus === 'confirmed', h1);
    check('response shows replies back', d.events.find((e) => e.id === 'e2').replies.p1 === 'yes' && d.people[2].name === 'Pat Doe', d);
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h2', replies: { e1: { m1: 'no' } } });
    check('decline only', s === 200 && W.guests.h2.rsvpStatus === 'declined' && W.guests.h2.guestsAttending === 0, W.guests.h2);

    // ---- mobile (household) submit still works ----
    [s, d] = await call('POST', '/smiths/submit', { guestId: 'h3', eventResponses: { Ceremony: 'yes', Reception: 'no' }, guestsAttending: 5 });
    check('mobile submit capped at seats', s === 200 && W.guests.h3.guestsAttending === 2 && W.guests.h3.responses === null, W.guests.h3);
    [s, d] = await call('GET', '/smiths/lookup?name=kim%20lee&phone=415-555-0103');
    check('mobile lookup fields', s === 200 && d.invitedEvents.join() === 'Ceremony,Reception' && d.eventResponses.Ceremony === 'yes' && d.allowedGuests === 2 && d.phone === '4155550103', d);
    check('older reply read per person', d.events[0].replies.m1 === 'yes' && d.events[0].replies.p1 === 'yes' && d.events[1].replies.m1 === 'no', d.events);

    // ---- summary ----
    [s, d] = await call('GET', '/mine/summary', null, 'w1');
    const row = (id) => d.summary.find((r) => r.eventId === id);
    // e1: h1 m1 yes, m2 no; h2 no; h3 2 yes  -> confirmed 3, declined 2
    // e2: h1 m1,m2,p1 yes; h3 m1 no (seat not counted) -> confirmed 3, declined 1
    check('summary e1', row('e1').confirmed === 3 && row('e1').notAttending === 2 && row('e1').notResponded === 0, row('e1'));
    check('summary e2 + meals', row('e2').confirmed === 3 && row('e2').notAttending === 1 && row('e2').askMeal && row('e2').meals.Fish === 1 && row('e2').meals.Chicken === 1 && row('e2').meals.Veg === 1, row('e2'));

    // ---- deadline lock ----
    W.data.rsvpDeadline = '2020-01-01';
    [s, d] = await call('POST', '/w/w1/submit', { guestId: 'h2', replies: { e1: { m1: 'yes' } } });
    check('locked after deadline', s === 409 && d.locked === true && /January 1, 2020/.test(d.error), [s, d]);
    [s] = await call('POST', '/smiths/submit', { guestId: 'h2', eventResponses: { Ceremony: 'yes' } });
    check('mobile locked too', s === 409);
    [s, d] = await call('GET', '/w/w1/invitation/h2');
    check('invitation says locked', d.locked === true, d);
    [s, d] = await call('PATCH', '/mine/guests/h2', { replies: { e1: { m1: 'yes' } } }, 'w1');
    check('couple can still record a reply', s === 200 && d.replies.e1.m1 === 'yes' && W.guests.h2.rsvpStatus === 'confirmed', [s, d]);
    W.data.rsvpSettings = { ...settings, lockAtDeadline: false };
    [s] = await call('POST', '/w/w1/submit', { guestId: 'h2', replies: { e1: { m1: 'no' } } });
    check('lock can be switched off', s === 200);
    W.data.rsvpSettings = settings; W.data.rsvpDeadline = 'garbage';
    [s] = await call('POST', '/w/w1/submit', { guestId: 'h2', replies: { e1: { m1: 'no' } } });
    check('bad deadline does not lock', s === 200);

    // ---- couple adds and edits households ----
    [s, d] = await call('POST', '/mine/guests', { guests: [
      { members: ['Jordan Rivera', 'Sam Rivera'], plusOnes: 1, email: ' J@X.COM ', invitedEvents: ['e1'] },
      { name: 'The Patel Family', members: ['Raj Patel', 'Mira Patel', 'Dev Patel', { name: 'Asha Patel' }] },
      { name: 'Legacy Row', allowedGuests: 3, phone: '555' },
      { name: '   ', members: [] },
    ] }, 'w1');
    check('bulk add with households', s === 201 && d.guests.length === 3 && d.skipped === 1, [s, d]);
    const jr = d.guests[0];
    check('derived household name', jr.name === 'Jordan & Sam Rivera' && jr.members.length === 2 && jr.allowedGuests === 3 && jr.email === 'j@x.com', jr);
    check('household of 4', d.guests[1].members.length === 4 && d.guests[1].allowedGuests === 4 && d.guests[1].plusOnes === 0, d.guests[1]);
    check('party size maps to plus-ones', d.guests[2].members.length === 1 && d.guests[2].plusOnes === 2 && d.guests[2].members[0].name === 'Legacy Row', d.guests[2]);
    check('no phone needed', d.guests[0].phone === '', d.guests[0]);
    [s, d] = await call('PATCH', '/mine/guests/h1', { members: [{ id: 'm2', name: 'Ann Smith-Jones' }, { name: 'Baby Smith' }], plusOnes: 0 }, 'w1');
    check('edit keeps ids, new member gets a fresh id', s === 200 && d.members[0].id === 'm2' && d.members[1].id === 'm3' && d.members[1].name === 'Baby Smith' && d.allowedGuests === 2, d);
    check("removed person's replies don't pass to the new one", d.replies.e1.m3 === undefined && d.replies.e1.m2 === 'no', d.replies);
    [s, d] = await call('PATCH', '/mine/guests/h1', { email: 'not-an-email' }, 'w1');
    check('bad email cleared', s === 200 && d.email === '', d);
    [s, d] = await call('GET', '/mine/guests', null, 'w1');
    check('owner list has email/members/replies', s === 200 && d.guests.find((g) => g.id === 'h2').replies.e1 !== undefined && Array.isArray(d.guests[0].members), d.guests[0]);
    [s] = await call('GET', '/mine/guests');
    check('owner list needs sign-in', s === 401);
  } catch (e) { failed++; console.log('CRASH', e); }
  console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
  server.close(); if (failed) process.exitCode = 1;
});
