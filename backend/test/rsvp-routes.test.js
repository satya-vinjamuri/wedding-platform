const path = require('path');
const root = path.join(__dirname, '..');
const Module = require('module');
const orig = Module._load;
const mkGuests = () => ({
  g1: { name: 'Daniel & Maya Cohen', phone: '+1 (415) 555-0101', normalizedPhone: '14155550101', allowedGuests: 2, invitedEvents: ['e1', 'e3'], eventResponses: {} },
  g2: { name: 'Sam Lee', phone: '4155550102', normalizedPhone: '4155550102', allowedGuests: 1, invitedEvents: ['Sangeet'], eventResponses: { Sangeet: 'yes' }, guestsAttending: 1 },
  g3: { name: 'Ana Núñez', phone: '4155550103', normalizedPhone: '4155550103', allowedGuests: 3, invitedEvents: ['AllEvents'], eventResponses: {} },
  g4: { name: 'Old Invite', phone: '4155550104', normalizedPhone: '4155550104', allowedGuests: 1, invitedEvents: ['Renamed away'], eventResponses: {} },
});
const unsaved = {};
const weddings = {
  live: { id: 'owner-uid', data: { websiteSlug: 'live', isPublished: true,
    weddingEvents: [{ id: 'e1', name: 'Ceremony', date: '2027-06-12' }, { id: 'e2', name: 'Sangeet' }],
    brideEvents: [{ id: 'e3', name: 'Mehndi' }], groomEvents: [] }, guests: mkGuests(),
    members: { partner: { role: 'couple' }, bestie: { role: 'wedding_party' }, caterer: { role: 'vendor' } } },
  draft: { id: 'u2', data: { websiteSlug: 'draft', isPublished: false }, guests: mkGuests() },
  legacy: { id: 'u3', data: { websiteSlug: 'legacy', formCompleted: true }, guests: mkGuests() },
};
function guestRef(w, id) {
  return { id, get: async () => ({ id, exists: !!w.guests[id], data: () => w.guests[id] }),
    update: async (u) => { Object.assign(w.guests[id], u); } };
}
function guestsCol(w) {
  const docs = () => Object.keys(w.guests).map((id) => ({ id, data: () => w.guests[id] }));
  let n = 0;
  return { doc: (id) => { const r = guestRef(w, id || 'auto' + (++n)); r.w = w; return r; }, get: async () => ({ docs: docs() }),
    where: (f, _op, v) => ({ get: async () => ({ docs: docs().filter((d) => d.data()[f] === v) }) }) };
}
const refOf = (w) => ({ id: w.id, collection: () => guestsCol(w) });
function addTo(w) { let n = 0; return (data) => { const id = 'new' + (++n); w.guests[id] = data; return id; }; }
const fakeDb = { batch: () => { const ops = []; return { set: (r, d) => ops.push([r, d]), delete: (r) => ops.push([r, null]),
  commit: async () => ops.forEach(([r, d]) => { if (d === null) delete r.w.guests[r.id]; else r.w.guests[r.id] = d; }) }; }, collection: () => ({
  where: (_f, _op, slug) => ({ limit: () => ({ get: async () => {
    const w = Object.values(weddings).find((x) => x.data.websiteSlug === slug);
    return w ? { empty: false, docs: [{ data: () => w.data, ref: refOf(w) }] } : { empty: true, docs: [] };
  } }) }),
  doc: (id) => ({ get: async () => {
    const w = Object.values(weddings).find((x) => x.id === id);
    return w ? { exists: true, data: () => w.data, ref: refOf(w) } : { exists: false, data: () => undefined };
  }, collection: (name) => {
    const w = Object.values(weddings).find((x) => x.id === id) || (unsaved[id] = unsaved[id] || { id, guests: {} });
    if (name === 'members') return { doc: (uid) => ({ get: async () => ({ exists: !!(w.members || {})[uid], data: () => (w.members || {})[uid] }) }) };
    return guestsCol(w);
  } }),
}) };
const fakeAdmin = { auth: () => ({ verifyIdToken: async (t) => ({ uid: t }) }) };
Module._load = function (req, parent, ...rest) {
  if (req === 'firebase-admin') return fakeAdmin;
  if (req.endsWith('firebase/firebase')) return fakeDb;
  return orig.call(this, req, parent, ...rest);
};
const express = require(path.join(root, 'node_modules/express'));
const app = express(); app.use(express.json());
app.use('/api/rsvp', require(path.join(root, 'routes/rsvp')));
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`); };
const server = app.listen(0, async () => {
  const base = `http://127.0.0.1:${server.address().port}/api/rsvp`;
  const get = async (u, tok) => { const r = await fetch(base + u, { headers: tok ? { Authorization: 'Bearer ' + tok } : {} }); return [r.status, await r.json().catch(() => null)]; };
  const post = async (u, b) => { const r = await fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return [r.status, await r.json()]; };
  let [s, d] = await get('/live/lookup?name=maya%20cohen&phone=415-555-0101');
  check('partial name + formatted phone finds guest', s === 200 && d.id === 'g1', [s, d]);
  check('invited to everyone + side event', JSON.stringify(d.events.map((e) => e.id)) === '["e1","e3"]', d.events);
  check('app gets names', JSON.stringify(d.invitedEvents) === '["Ceremony","Mehndi"]', d.invitedEvents);
  [s] = await get('/live/lookup?name=maya%20smith&phone=4155550101');
  check('wrong name 404', s === 404);
  [s] = await get('/live/lookup?name=sam%20lee&phone=9995550102');
  check('wrong phone 404', s === 404);
  [s, d] = await get('/live/lookup?name=ana%20nunez&phone=4155550103');
  check('accents ignored, AllEvents -> all 3', s === 200 && d.events.length === 3, [s, d]);
  [s, d] = await get('/live/lookup?name=sam%20lee&phone=4155550102');
  check('legacy name invite resolves to id with reply', d.events.length === 1 && d.events[0].id === 'e2' && d.events[0].response === 'yes' && d.eventResponses.Sangeet === 'yes', d);
  [s, d] = await get('/live/lookup?name=old%20invite&phone=4155550104');
  check('stale invite falls back to all events', d.events.length === 3, d);
  [s] = await get('/draft/lookup?name=sam%20lee&phone=4155550102');
  check('unpublished wedding 404', s === 404);
  [s, d] = await get('/legacy/lookup?name=sam%20lee&phone=4155550102');
  check('legacy formCompleted is live, no events -> whole wedding', s === 200 && d.events[0].id === 'wedding', [s, d]);
  [s, d] = await post('/live/submit', { guestId: 'g1', eventResponses: { e1: 'yes' }, guestsAttending: 2 });
  check('partial reply rejected', s === 400 && /Mehndi/.test(d.error), [s, d]);
  [s, d] = await post('/live/submit', { guestId: 'g1', eventResponses: { e1: 'yes', Mehndi: 'no', e2: 'yes' }, guestsAttending: 9 });
  check('mixed id/name keys accepted, uninvited dropped, clamped', s === 200 && d.guestsAttending === 2 && d.rsvpStatus === 'confirmed' && JSON.stringify(weddings.live.guests.g1.eventResponses) === '{"e1":"yes","e3":"no"}', [s, d, weddings.live.guests.g1]);
  [s, d] = await post('/live/submit', { guestId: 'g1', eventResponses: { e1: 'no', e3: 'no' }, guestsAttending: 2 });
  check('all no -> declined, 0 attending', d.rsvpStatus === 'declined' && d.guestsAttending === 0, d);
  [s, d] = await post('/live/submit', { guestId: 'g1', eventResponses: { e1: 'maybe', e3: 'no' } });
  check('invalid value rejected', s === 400, [s, d]);
  [s] = await post('/draft/submit', { guestId: 'g1', eventResponses: {} });
  check('submit on unpublished 404', s === 404);
  [s, d] = await post('/legacy/submit', { guestId: 'g2', eventResponses: { wedding: 'yes' }, guestsAttending: 0 });
  check('whole-wedding reply, min 1 attending', s === 200 && d.guestsAttending === 1, [s, d]);
  [s, d] = await get('/live/guests', 'owner-uid');
  const g2 = d.guests.find((g) => g.id === 'g2');
  check('owner list returns ids', JSON.stringify(g2.invitedEvents) === '["e2"]' && g2.eventResponses.e2 === 'yes', g2);
  [s, d] = await get('/live/guests', 'intruder');
  check('user with no saved wedding gets their own empty list', s === 200 && Array.isArray(d.guests) && d.guests.length === 0, [s, d]);
  [s, d] = await get('/mine/summary', 'intruder');
  const r = await fetch(base + '/mine/guests', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer intruder' }, body: JSON.stringify({ guests: [{ name: 'Pat', phone: '555', invitedEvents: ['ev-unsaved'] }] }) });
  check('can add a guest before saving the wedding', r.status === 201, r.status);
  [s, d] = await get('/mine/guests', 'intruder');
  check('unsaved guest listed with its event ids kept', s === 200 && d.guests.length === 1 && JSON.stringify(d.guests[0].invitedEvents) === '["ev-unsaved"]', [s, d]);
  check('not added to anyone else', Object.keys(weddings.live.guests).length === 4);
  [s, d] = await get('/mine/summary', 'intruder');
  check('summary works before saving', s === 200 && d?.summary?.length === 1, [s, d]);
  // By fixed id: works after the couple changes their code.
  weddings.live.data.websiteSlug = 'new-code';
  [s] = await get('/live/lookup?name=sam%20lee&phone=4155550102');
  check('old code no longer finds the wedding', s === 404);
  [s, d] = await get('/w/owner-uid/lookup?name=sam%20lee&phone=4155550102');
  check('lookup by wedding id survives a code change', s === 200 && d.id === 'g2', [s, d]);
  [s, d] = await post('/w/owner-uid/submit', { guestId: 'g2', eventResponses: { e2: 'no' } });
  check('submit by wedding id survives a code change', s === 200 && d.rsvpStatus === 'declined', [s, d]);
  [s, d] = await get('/mine/guests', 'owner-uid');
  check('owner list via sign-in, no code needed', s === 200 && d.guests.length === 4, [s, d && d.guests && d.guests.length]);
  [s] = await get('/w/u2/lookup?name=sam%20lee&phone=4155550102');
  check('unpublished wedding by id 404', s === 404);
  [s] = await get('/w/nope/lookup?name=sam%20lee&phone=4155550102');
  check('unknown wedding id 404', s === 404);
  [s] = await get('/w/a%2Fb/lookup?name=sam%20lee&phone=4155550102');
  check('id with a slash rejected', s === 404);
  Object.assign(weddings.live.guests.g2, { eventResponses: { e2: 'yes' }, rsvpStatus: 'confirmed', guestsAttending: 1 });
  [s, d] = await get('/mine/summary', 'owner-uid');
  const row = (id) => d.summary.find((r) => r.eventId === id);
  check('summary by id', d.summary.length === 3 && row('e2').confirmed === 1 && row('e1').notAttending === 1 && row('e3').notResponded === 4, d);
  // A creator/admin the couple added (role 'couple') manages the same list
  // by naming the wedding; nobody else can.
  const asMember = async (tok, wid, u = '/mine/guests', init = {}) => {
    const r = await fetch(base + u, { ...init, headers: { Authorization: 'Bearer ' + tok, 'X-Wedding-Id': wid, ...(init.headers || {}) } });
    return [r.status, await r.json().catch(() => null)];
  };
  [s, d] = await asMember('partner', 'owner-uid');
  check('creator/admin sees the couple\'s guest list', s === 200 && d.guests.length === 4, [s, d && d.guests && d.guests.length]);
  [s, d] = await asMember('partner', 'owner-uid', '/mine/summary');
  check('creator/admin sees the summary', s === 200 && d.summary.length === 3, [s, d]);
  [s, d] = await asMember('partner', 'owner-uid', '/mine/guests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guests: [{ name: 'Added By Partner', phone: '4155550199' }] }) });
  check('creator/admin can add a guest', s === 201 && Object.values(weddings.live.guests).some((g) => g.name === 'Added By Partner'), [s, d]);
  check('partner\'s own list untouched', !(unsaved.partner && Object.keys(unsaved.partner.guests).length), unsaved.partner);
  [s] = await asMember('bestie', 'owner-uid');
  check('wedding party can\'t see the guest list', s === 403, s);
  [s] = await asMember('caterer', 'owner-uid', '/mine/summary');
  check('vendor can\'t see the summary', s === 403, s);
  [s] = await asMember('stranger', 'owner-uid');
  check('stranger can\'t see the guest list', s === 403, s);
  [s] = await asMember('stranger', 'owner-uid', '/mine/guests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guests: [{ name: 'Nope' }] }) });
  check('stranger can\'t add guests', s === 403, s);
  [s] = await asMember('partner', 'no-such-wedding');
  check('unknown wedding 404', s === 404, s);
  [s] = await asMember('partner', 'a/b');
  check('wedding id with a slash rejected', s === 404, s);
  [s, d] = await asMember('owner-uid', 'owner-uid');
  check('owner naming their own wedding works', s === 200 && d.guests.length === 5, [s, d && d.guests && d.guests.length]);

  // Undoing a mistake: imports are tagged, and invitations can be removed
  // a few at a time or all at once, only from the couple's own list.
  const json = (b) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  [s, d] = await asMember('owner-uid', 'owner-uid', '/mine/guests', json({ importName: 'wrong-sheet.xlsx', guests: [{ name: 'Wrong One' }, { name: 'Wrong Two' }] }));
  const batchId = d.guests && d.guests[0].importBatch && d.guests[0].importBatch.id;
  check('import is tagged with its file', s === 201 && batchId && d.guests.every((g) => g.importBatch.id === batchId && g.importBatch.name === 'wrong-sheet.xlsx'), [s, d]);
  [s, d] = await asMember('owner-uid', 'owner-uid');
  check('list shows the import tag, and none on hand-added ones', d.guests.filter((g) => g.importBatch && g.importBatch.id === batchId).length === 2 && d.guests.find((g) => g.name === 'Sam Lee').importBatch === null, d.guests);
  const wrongIds = d.guests.filter((g) => g.importBatch && g.importBatch.id === batchId).map((g) => g.id);
  [s] = await asMember('bestie', 'owner-uid', '/mine/guests/remove', json({ ids: wrongIds }));
  check('wedding party can\'t remove guests', s === 403 && wrongIds.every((id) => weddings.live.guests[id]), s);
  [s, d] = await asMember('owner-uid', 'owner-uid', '/mine/guests/remove', json({}));
  check('nothing chosen -> 400', s === 400, [s, d]);
  [s, d] = await asMember('owner-uid', 'owner-uid', '/mine/guests/remove', json({ ids: [...wrongIds, 'a/b'] }));
  check('selected invitations removed, the rest kept', s === 200 && d.removed === 2 && wrongIds.every((id) => !weddings.live.guests[id]) && weddings.live.guests.g1, [s, d]);
  const before = Object.keys(weddings.legacy.guests).length;
  [s, d] = await asMember('partner', 'owner-uid', '/mine/guests/remove', json({ all: true }));
  check('remove all empties this wedding\'s list', s === 200 && d.removed === 5 && Object.keys(weddings.live.guests).length === 0, [s, d, Object.keys(weddings.live.guests)]);
  check('other weddings untouched', Object.keys(weddings.legacy.guests).length === before && Object.keys(weddings.draft.guests).length === 4);
  server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
});
