const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const db = require('../firebase/firebase'); // also initializes firebase-admin
const { canEditWedding, roleInWedding } = require('../lib/roles');
const columnMatch = require('../lib/columnMatch');
const email = require('../lib/email');
const reminders = require('../lib/reminders');
const {
  normalizeName,
  nameMatches,
  isSearchableName,
  membersOf,
  plusOneCount,
  peopleOf,
  normalizeMembers,
  householdName,
  rsvpSettings,
  eventOptions,
  deadlineState,
  householdReply,
  personReplies,
  mealFor,
  buildReplies,
} = require('./rsvpPeople');

// Firestore-backed RSVP API. Guests live at weddingApps/{ownerUid}/guests.
// Each guest doc is one invitation: a household of named members plus any
// plus-one seats, with a reply (and meal, where asked) per person per event.
// See rsvpPeople.js for the doc shape and how older docs are read.
//
// Guest-facing routes find the wedding by its fixed id (the website) or by
// its code (the mobile app):
//   GET  /w/:weddingId/find?name=                 every invitation matching a name
//   GET  /w/:weddingId/invitation/:guestId        one invitation, to reply to
//   GET  /w/:weddingId/lookup?name=&phone=        older name + phone lookup
//   POST /w/:weddingId/submit                     send a reply
//   GET  /:slug/lookup, POST /:slug/submit        the same, by code (mobile app)
// Couple routes act on the signed-in person's own wedding, or on a wedding
// they are a creator/admin of when the request names it (see requireOwner):
//   GET/POST /mine/guests, PATCH/DELETE /mine/guests/:guestId, GET /mine/summary

function normalizePhone(phone) {
  return (phone || '').toString().replace(/\D/g, '');
}

// Compare the last 10 digits so "+1 (415) 555-0101" matches "4155550101".
function phoneKey(phone) {
  return normalizePhone(phone).slice(-10);
}

function cleanEmail(email) {
  const e = (email || '').toString().trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

const isDocId = (id) => !!id && typeof id === 'string' && !id.includes('/') && id.length <= 200;

// weddingApps docs are keyed by the owning user's uid, not the code, so a
// code is resolved through the websiteSlug field.
async function getWedding(slug) {
  const snapshot = await db
    .collection('weddingApps')
    .where('websiteSlug', '==', slug)
    .limit(1)
    .get();

  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { ref: doc.ref, data: doc.data() || {} };
}

// The wedding's fixed id (its owner's uid). Guest lists and RSVPs live under
// it, so anything that finds a wedding this way keeps working when the
// couple changes their code.
async function getWeddingById(id) {
  if (!isDocId(id)) return null;
  const doc = await db.collection('weddingApps').doc(id).get();
  return doc.exists ? { ref: doc.ref, data: doc.data() || {} } : null;
}

const weddingBySlug = (req) => getWedding(req.params.slug);
const weddingById = (req) => getWeddingById(req.params.weddingId);

// Published weddings take guest RSVPs. Weddings published before the
// isPublished flag existed only have formCompleted / isSubmitted.
function isLive(data) {
  if (typeof data.isPublished === 'boolean') return data.isPublished;
  return !!(data.formCompleted || data.isSubmitted);
}

// Every event on the couple's schedule, in order: for everyone, then each side.
function scheduleEvents(data) {
  const seen = new Set();
  const events = [];
  ['weddingEvents', 'brideEvents', 'groomEvents'].forEach((track) => {
    (Array.isArray(data[track]) ? data[track] : []).forEach((e) => {
      if (!e || !e.id || seen.has(e.id)) return;
      seen.add(e.id);
      events.push({
        id: e.id,
        name: e.name || 'Event',
        date: e.date || '',
        startTime: e.startTime || '',
        endTime: e.endTime || '',
        location: e.location || '',
        dressCode: e.dressCode || '',
      });
    });
  });
  return events;
}

// A wedding with no events on its schedule still takes one yes/no reply.
const WHOLE_WEDDING = { id: 'wedding', name: 'The wedding', date: '', startTime: '', endTime: '', location: '', dressCode: '' };

// The events a guest is invited to. invitedEvents holds event ids; older docs
// store event names or 'AllEvents'. An empty list, or one that no longer
// matches any event, means every event.
function invitedEventsFor(guest, events) {
  if (events.length === 0) return [WHOLE_WEDDING];
  const invited = Array.isArray(guest.invitedEvents) ? guest.invitedEvents : [];
  if (invited.length === 0 || invited.includes('AllEvents')) return events;

  const found = [];
  invited.forEach((key) => {
    const event = events.find((e) => e.id === key) || events.find((e) => e.name === key);
    if (event && !found.includes(event)) found.push(event);
  });
  return found.length > 0 ? found : events;
}

function isoTime(t) {
  if (!t) return null;
  if (typeof t.toDate === 'function') return t.toDate().toISOString();
  if (t instanceof Date) return t.toISOString();
  return null;
}

function formatDeadline(deadline) {
  const d = new Date(`${deadline}T12:00:00Z`);
  return isNaN(d.getTime()) ? deadline : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// Per-person replies and meals for one event, as plain maps.
function repliesMap(guest, event) {
  const out = {};
  personReplies(guest, event).forEach((p) => {
    if (p.reply) out[p.id] = p.reply;
  });
  return out;
}

function mealsMap(guest, event) {
  const out = {};
  peopleOf(guest).forEach((p) => {
    const meal = mealFor(guest, event, p.id);
    if (meal) out[p.id] = meal;
  });
  return out;
}

// ---------- guest-facing ----------

// What a guest sees of their invitation. Phone and email are left out: the
// name search doesn't ask for them. The household-level fields
// (invitedEvents / eventResponses keyed by event name, allowedGuests,
// guestsAttending) are what the mobile app reads.
function publicInvitation(doc, wedding) {
  const guest = doc.data();
  const events = scheduleEvents(wedding.data);
  const invited = invitedEventsFor(guest, events);
  const settings = rsvpSettings(wedding.data);
  const { deadline, locked } = deadlineState(wedding.data);
  const people = peopleOf(guest);

  const byName = {};
  invited.forEach((e) => {
    const reply = householdReply(guest, e);
    if (reply) byName[e.name] = reply;
  });

  return {
    id: doc.id,
    name: guest.name || '',
    allowedGuests: people.length,
    rsvpStatus: guest.rsvpStatus || 'pending',
    guestsAttending: guest.guestsAttending || 0,
    smsOptIn: !!guest.smsOptIn,
    invitedEvents: invited.map((e) => e.name),
    eventResponses: byName,
    people: people.map((p) => ({ id: p.id, name: p.name, plusOne: p.plusOne })),
    events: invited.map((e) => ({
      ...e,
      ...eventOptions(settings, e.id),
      response: householdReply(guest, e),
      replies: repliesMap(guest, e),
      meals: mealsMap(guest, e),
    })),
    mealOptions: settings.mealOptions,
    smallWeddingNote: settings.smallWeddingNote,
    deadline,
    locked,
  };
}

async function findLiveWedding(req, res, findWedding) {
  const wedding = await findWedding(req);
  if (!wedding || !isLive(wedding.data)) {
    res.status(404).json({ error: "We couldn't find this wedding. Check the link with the couple." });
    return null;
  }
  return wedding;
}

// GET /w/:weddingId/find?name=
// Every invitation with someone of that name on it, nicknames included
// ("Bob Smith" finds "Robert Smith"), so a guest can pick theirs when two
// people share a name.
router.get('/w/:weddingId/find', async (req, res) => {
  const name = (req.query.name || '').toString().slice(0, 120);
  if (!isSearchableName(name)) {
    return res.status(400).json({ error: 'Enter your first and last name.' });
  }

  try {
    const wedding = await findLiveWedding(req, res, weddingById);
    if (!wedding) return undefined;

    const snapshot = await wedding.ref.collection('guests').get();
    const matches = snapshot.docs
      .filter((d) => {
        const g = d.data();
        return [g.name, ...membersOf(g).map((m) => m.name)].some((n) => n && nameMatches(name, n));
      })
      .slice(0, 10)
      .map((d) => {
        const g = d.data();
        return { id: d.id, name: g.name || '', people: membersOf(g).map((m) => m.name).filter(Boolean) };
      });

    if (matches.length === 0) {
      return res.status(404).json({
        error: "We couldn't find an invitation under that name. Try the name on your invitation, or contact the couple.",
      });
    }
    return res.status(200).json({ matches });
  } catch (error) {
    console.error('Error finding invitation:', error);
    return res.status(500).json({ error: 'Failed to find your invitation.' });
  }
});

// GET /w/:weddingId/invitation/:guestId
router.get('/w/:weddingId/invitation/:guestId', async (req, res) => {
  if (!isDocId(req.params.guestId)) return res.status(404).json({ error: 'Invitation not found.' });
  try {
    const wedding = await findLiveWedding(req, res, weddingById);
    if (!wedding) return undefined;
    const doc = await wedding.ref.collection('guests').doc(req.params.guestId).get();
    if (!doc.exists) return res.status(404).json({ error: 'Invitation not found.' });
    return res.status(200).json(publicInvitation(doc, wedding));
  } catch (error) {
    console.error('Error loading invitation:', error);
    return res.status(500).json({ error: 'Failed to load your invitation.' });
  }
});

// GET /w/:weddingId/lookup?name=&phone=   (older website)
// GET /:slug/lookup?name=&phone=           (mobile app)
const lookupRoute = (findWedding) => async (req, res) => {
  const name = (req.query.name || '').toString();
  const phone = phoneKey(req.query.phone);

  if (!normalizeName(name) || !phone) {
    return res.status(400).json({ error: 'Please enter your name and phone number.' });
  }

  try {
    const wedding = await findLiveWedding(req, res, findWedding);
    if (!wedding) return undefined;

    const guestsRef = wedding.ref.collection('guests');
    // Fast path: the phone exactly as stored. Otherwise compare every guest
    // (a wedding's list is small) so formatting and country codes don't matter.
    const matchesName = (d) => [d.data().name, ...membersOf(d.data()).map((m) => m.name)].some((n) => n && nameMatches(name, n));
    let docs = (await guestsRef.where('normalizedPhone', '==', normalizePhone(req.query.phone)).get()).docs;
    if (!docs.some(matchesName)) {
      docs = (await guestsRef.get()).docs.filter((d) => phoneKey(d.data().phone || d.data().normalizedPhone) === phone);
    }
    const matches = docs.filter(matchesName);
    if (matches.length === 0) {
      return res.status(404).json({
        error: "We couldn't find your invitation. Use the name and phone number the couple has for you.",
      });
    }
    const exact = matches.find((d) => normalizeName(d.data().name) === normalizeName(name)) || matches[0];

    return res.status(200).json({ ...publicInvitation(exact, wedding), phone: exact.data().phone || '' });
  } catch (error) {
    console.error('Error looking up guest:', error);
    return res.status(500).json({ error: 'Failed to look up guest.' });
  }
};
router.get('/w/:weddingId/lookup', lookupRoute(weddingById));
router.get('/:slug/lookup', lookupRoute(weddingBySlug));

// POST /w/:weddingId/submit   (website)
// POST /:slug/submit           (mobile app)
// Website body: { guestId, replies, meals, plusOneGuests, smsOptIn }
//   (per person, see rsvpPeople.buildReplies)
// Mobile body:  { guestId, eventResponses: { [eventId or name]: 'yes'|'no' }, guestsAttending, smsOptIn }
const submitRoute = (findWedding) => async (req, res) => {
  const body = req.body || {};
  const { guestId, smsOptIn } = body;

  if (!isDocId(guestId)) {
    return res.status(400).json({ error: 'guestId is required' });
  }

  try {
    const wedding = await findWedding(req);
    if (!wedding || !isLive(wedding.data)) {
      return res.status(404).json({ error: 'This wedding is not taking RSVPs.' });
    }
    const { deadline, locked } = deadlineState(wedding.data);
    if (locked) {
      return res.status(409).json({
        error: `RSVPs closed on ${formatDeadline(deadline)}. Please contact the couple to change your reply.`,
        locked: true,
      });
    }

    const ref = wedding.ref.collection('guests').doc(guestId);
    const doc = await ref.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Guest not found.' });
    }
    const guest = doc.data();
    const invited = invitedEventsFor(guest, scheduleEvents(wedding.data));

    let updates;
    if (body.replies && typeof body.replies === 'object') {
      const built = buildReplies(guest, invited, rsvpSettings(wedding.data), body);
      if (built.error) return res.status(400).json({ error: built.error });
      updates = built.fields;
    } else {
      // One reply per event for the whole household, and a head count.
      const incoming = body.eventResponses && typeof body.eventResponses === 'object' ? body.eventResponses : {};
      const responses = {};
      invited.forEach((e) => {
        const reply = incoming[e.id] !== undefined ? incoming[e.id] : incoming[e.name];
        if (reply === 'yes' || reply === 'no') responses[e.id] = reply;
      });
      const missing = invited.filter((e) => !responses[e.id]);
      if (missing.length > 0) {
        return res.status(400).json({ error: `Please reply for every event: ${missing.map((e) => e.name).join(', ')}.` });
      }
      const anyYes = Object.values(responses).includes('yes');
      const allowed = Math.max(1, peopleOf(guest).length);
      updates = {
        eventResponses: responses,
        guestsAttending: anyYes ? Math.min(allowed, Math.max(1, Math.floor(Number(body.guestsAttending) || 1))) : 0,
        rsvpStatus: anyYes ? 'confirmed' : 'declined',
        // Per-person replies no longer match; the head count above is read instead.
        responses: null,
        meals: null,
      };
    }

    await ref.update({ ...updates, smsOptIn: !!smsOptIn, respondedAt: new Date() });

    const fresh = await ref.get();
    return res.status(200).json(publicInvitation(fresh, wedding));
  } catch (error) {
    console.error('Error submitting RSVP:', error);
    return res.status(500).json({ error: 'Failed to submit RSVP.' });
  }
};
router.post('/w/:weddingId/submit', submitRoute(weddingById));
router.post('/:slug/submit', submitRoute(weddingBySlug));

// ---------- couple-only ----------

// Couple-only routes act on the signed-in owner's own wedding: the
// weddingApps doc id is the owner's uid, so the wedding comes from the
// Firebase ID token, never from the code in the URL. (The web app calls these
// as /api/rsvp/mine/...; older clients send their code there, which is ignored.)
async function requireOwner(req, res, next) {
  const match = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!match) {
    return res.status(401).json({ error: 'Sign in to manage this wedding.' });
  }

  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(match[1]);
  } catch (error) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }

  // Which wedding: the caller's own (its id is their uid) unless the request
  // names another with the X-Wedding-Id header. Another wedding needs the
  // caller to be a creator/admin there (role 'couple', backend/lib/roles.js).
  req.uid = decoded.uid;
  req.userEmail = decoded.email_verified ? decoded.email || '' : '';
  const named = (req.headers['x-wedding-id'] || '').toString().trim();
  const weddingId = named || decoded.uid;
  if (!isDocId(weddingId)) {
    return res.status(404).json({ error: 'Wedding not found.' });
  }

  try {
    const ref = db.collection('weddingApps').doc(weddingId);
    if (weddingId !== decoded.uid) {
      const [snap, role] = await Promise.all([ref.get(), roleInWedding(db, weddingId, decoded.uid)]);
      if (!snap.exists) return res.status(404).json({ error: 'Wedding not found.' });
      if (!canEditWedding(role)) {
        return res.status(403).json({ error: 'Only the couple and the people they add as creators can manage this wedding.' });
      }
      req.weddingRef = ref;
      req.guestsRef = ref.collection('guests');
      req.weddingData = snap.data() || {};
      return next();
    }

    // The caller's own guest list lives at weddingApps/{uid}/guests. It works
    // before the wedding has been saved or given a code: the couple can build
    // their list first, and it stays put when they save or change the code.
    const snap = await ref.get();
    req.weddingRef = ref;
    req.guestsRef = ref.collection('guests');
    req.weddingData = snap.exists ? snap.data() : {};
    return next();
  } catch (error) {
    console.error('Error checking wedding owner:', error);
    return res.status(500).json({ error: 'Failed to check access.' });
  }
}

// The couple's view of a guest: contact details, the household, and every
// reply and meal, keyed by event id.
function ownerGuest(doc, events) {
  const g = doc.data();
  const invited = invitedEventsFor(g, events);
  const replies = {};
  const meals = {};
  const household = {};
  invited.forEach((e) => {
    replies[e.id] = repliesMap(g, e);
    meals[e.id] = mealsMap(g, e);
    const r = householdReply(g, e);
    if (r) household[e.id] = r;
  });
  return {
    id: doc.id,
    name: g.name || '',
    phone: g.phone || '',
    // Which spreadsheet import added it, so a whole import can be taken back.
    importBatch: g.importBatch && g.importBatch.id ? { id: g.importBatch.id, name: g.importBatch.name || '' } : null,
    email: g.email || '',
    members: membersOf(g).map((m) => ({ id: m.id, name: m.name })),
    plusOnes: plusOneCount(g),
    plusOneGuests: (Array.isArray(g.plusOneGuests) ? g.plusOneGuests : []).filter((p) => p && p.id && p.name),
    allowedGuests: peopleOf(g).length,
    // With no saved schedule yet, hand back the stored event ids untouched
    // so the dashboard can match them to events the couple hasn't saved.
    invitedEvents: events.length ? invited.map((e) => e.id) : Array.isArray(g.invitedEvents) ? g.invitedEvents : [],
    rsvpStatus: g.rsvpStatus || 'pending',
    guestsAttending: g.guestsAttending || 0,
    eventResponses: household,
    replies,
    meals,
    smsOptIn: !!g.smsOptIn,
    respondedAt: isoTime(g.respondedAt),
  };
}

// The stored fields for a couple-entered invitation, or { error }.
// input: { name?, members?: (string | { id?, name })[], plusOnes?, allowedGuests?,
//          phone?, email?, invitedEvents? }
function guestFields(input, existing) {
  const out = {};
  const before = existing || {};

  let members;
  if (input.members !== undefined) {
    members = normalizeMembers(input.members, before.members);
  } else if (!existing) {
    members = [];
  }

  if (input.name !== undefined || !existing) {
    const name = (input.name || '').toString().trim() || householdName(members || []);
    if (!name) return { error: 'Add a name for this invitation.' };
    out.name = name.slice(0, 200);
    out.normalizedName = normalizeName(out.name);
  }

  if (members !== undefined) {
    // Nobody named yet: the invitation name is the one person on it.
    out.members = members.length ? members : [{ id: 'm1', name: out.name || before.name || '' }];
  }

  const memberCount = (out.members || membersOf(before)).length;
  if (input.plusOnes !== undefined) {
    out.plusOnes = Math.max(0, Math.min(20, Math.floor(Number(input.plusOnes) || 0)));
  } else if (input.allowedGuests !== undefined) {
    out.plusOnes = Math.max(0, Math.min(20, (Number(input.allowedGuests) || 1) - memberCount));
  } else if (!existing || out.members) {
    out.plusOnes = existing ? plusOneCount(before) : 0;
  }
  if (out.members || out.plusOnes !== undefined) {
    out.allowedGuests = memberCount + (out.plusOnes !== undefined ? out.plusOnes : plusOneCount(before));
  }

  if (input.phone !== undefined || !existing) {
    out.phone = (input.phone || '').toString().trim().slice(0, 40);
    out.normalizedPhone = normalizePhone(out.phone);
  }
  if (input.email !== undefined || !existing) {
    out.email = cleanEmail(input.email);
  }
  if (input.invitedEvents !== undefined || !existing) {
    out.invitedEvents = Array.isArray(input.invitedEvents) ? input.invitedEvents.filter((e) => typeof e === 'string') : [];
  }
  return { fields: out };
}

// GET /mine/guests — the full guest list.
// Guest spreadsheet import: which column holds what, from Claude's small
// model. The page sends only the headings and a few sample cells (and the
// server cuts them down again in lib/columnMatch.js); the couple confirms
// every match. Off without ANTHROPIC_API_KEY: the page keeps its own guesses.
router.post('/mine/import/columns', requireOwner, async (req, res) => {
  const { headers, samples, events } = req.body || {};
  if (!Array.isArray(headers) || headers.length === 0) {
    return res.status(400).json({ error: 'Column headings are required.' });
  }
  const result = await columnMatch.matchColumns({ headers, samples, events });
  res.json(result);
});

router.get('/:slug/guests', requireOwner, async (req, res) => {
  try {
    const snapshot = await req.guestsRef.get();
    const events = scheduleEvents(req.weddingData || {});
    return res.status(200).json({ guests: snapshot.docs.map((doc) => ownerGuest(doc, events)) });
  } catch (error) {
    console.error('Error listing guests:', error);
    return res.status(500).json({ error: 'Failed to load guest list.' });
  }
});

// POST /mine/guests — add one or many invitations.
// body: { guests: [{ name?, members?, plusOnes?, allowedGuests?, phone?, email?, invitedEvents? }],
//         importName? } — importName (the file's name) tags every invitation
//         from one spreadsheet import, so the couple can remove that import.
router.post('/:slug/guests', requireOwner, async (req, res) => {
  const guests = Array.isArray(req.body?.guests) ? req.body.guests : null;
  if (!guests || guests.length === 0) {
    return res.status(400).json({ error: 'guests array is required' });
  }
  if (guests.length > 2000) {
    return res.status(400).json({ error: 'Import at most 2,000 invitations at a time.' });
  }

  const importName = typeof req.body?.importName === 'string' ? req.body.importName.trim().slice(0, 120) : '';
  const importBatch = importName ? { id: req.guestsRef.doc().id, name: importName, at: new Date() } : null;

  try {
    const events = scheduleEvents(req.weddingData || {});
    const created = [];
    const skipped = [];
    // Firestore batches hold at most 500 writes.
    for (let i = 0; i < guests.length; i += 450) {
      const batch = db.batch();
      guests.slice(i, i + 450).forEach((g, j) => {
        const built = guestFields(g || {}, null);
        if (built.error) {
          skipped.push(i + j);
          return;
        }
        const ref = req.guestsRef.doc();
        const payload = {
          ...built.fields,
          rsvpStatus: 'pending',
          guestsAttending: 0,
          eventResponses: {},
          smsOptIn: false,
          respondedAt: null,
          createdAt: new Date(),
          ...(importBatch ? { importBatch } : {}),
        };
        batch.set(ref, payload);
        created.push({ ref, payload });
      });
      // eslint-disable-next-line no-await-in-loop
      await batch.commit();
    }
    const list = created.map(({ ref, payload }) => ownerGuest({ id: ref.id, data: () => payload }, events));
    return res.status(201).json({ guests: list, skipped: skipped.length });
  } catch (error) {
    console.error('Error importing guests:', error);
    return res.status(500).json({ error: 'Failed to import guests.' });
  }
});

// POST /mine/guests/remove — take invitations off the list.
// body: { ids: [guestId, ...] } or { all: true }. The page confirms first.
router.post('/:slug/guests/remove', requireOwner, async (req, res) => {
  const body = req.body || {};
  const all = body.all === true;
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter(isDocId))] : [];
  if (!all && ids.length === 0) {
    return res.status(400).json({ error: 'Choose the invitations to remove.' });
  }
  if (ids.length > 5000) {
    return res.status(400).json({ error: 'Remove at most 5,000 invitations at a time.' });
  }

  try {
    const refs = all
      ? (await req.guestsRef.get()).docs.map((d) => req.guestsRef.doc(d.id))
      : ids.map((id) => req.guestsRef.doc(id));
    // Firestore batches hold at most 500 writes.
    for (let i = 0; i < refs.length; i += 450) {
      const batch = db.batch();
      refs.slice(i, i + 450).forEach((ref) => batch.delete(ref));
      // eslint-disable-next-line no-await-in-loop
      await batch.commit();
    }
    return res.status(200).json({ removed: refs.length });
  } catch (error) {
    console.error('Error removing guests:', error);
    return res.status(500).json({ error: "Couldn't remove those invitations. Please try again." });
  }
});

// PATCH /mine/guests/:guestId — edit an invitation, or record a reply for
// the guest (a couple taking an RSVP by phone). Works after the deadline.
// body: any of { name, members, plusOnes, allowedGuests, phone, email,
//                invitedEvents, replies, meals, plusOneGuests }
router.patch('/:slug/guests/:guestId', requireOwner, async (req, res) => {
  const { guestId } = req.params;
  const body = req.body || {};
  if (!isDocId(guestId)) return res.status(404).json({ error: 'Guest not found.' });

  try {
    const ref = req.guestsRef.doc(guestId);
    const doc = await ref.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Guest not found.' });
    }

    const built = guestFields(body, doc.data());
    if (built.error) return res.status(400).json({ error: built.error });
    let updates = built.fields;

    if (body.replies && typeof body.replies === 'object') {
      const merged = { ...doc.data(), ...updates };
      const events = scheduleEvents(req.weddingData || {});
      const replies = buildReplies(merged, invitedEventsFor(merged, events), rsvpSettings(req.weddingData || {}), body);
      if (replies.error) return res.status(400).json({ error: replies.error });
      updates = { ...updates, ...replies.fields, respondedAt: new Date() };
    }

    await ref.update(updates);
    const updated = await ref.get();
    return res.status(200).json(ownerGuest(updated, scheduleEvents(req.weddingData || {})));
  } catch (error) {
    console.error('Error updating guest:', error);
    return res.status(500).json({ error: 'Failed to update guest.' });
  }
});

// DELETE /mine/guests/:guestId
router.delete('/:slug/guests/:guestId', requireOwner, async (req, res) => {
  const { guestId } = req.params;
  if (!isDocId(guestId)) return res.status(404).json({ error: 'Guest not found.' });
  try {
    await req.guestsRef.doc(guestId).delete();
    return res.status(204).send();
  } catch (error) {
    console.error('Error deleting guest:', error);
    return res.status(500).json({ error: 'Failed to delete guest.' });
  }
});

// GET /mine/summary — per-event head counts and meal totals.
// People are counted one by one: named household members always; plus-one
// seats only once filled, or while the household hasn't replied (they might come).
router.get('/:slug/summary', requireOwner, async (req, res) => {
  try {
    const snapshot = await req.guestsRef.get();
    const data = req.weddingData || {};
    const events = scheduleEvents(data);
    const settings = rsvpSettings(data);
    const summary = new Map();
    (events.length ? events : [WHOLE_WEDDING]).forEach((e) => {
      summary.set(e.id, {
        eventId: e.id,
        eventName: e.name,
        confirmed: 0,
        notAttending: 0,
        notResponded: 0,
        askMeal: eventOptions(settings, e.id).askMeal,
        meals: {},
      });
    });

    snapshot.docs.forEach((doc) => {
      const g = doc.data();
      const pending = (g.rsvpStatus || 'pending') === 'pending';
      invitedEventsFor(g, events).forEach((e) => {
        const row = summary.get(e.id);
        if (!row) return;
        personReplies(g, e).forEach((p) => {
          if (p.reply === 'yes') {
            row.confirmed += 1;
            const meal = mealFor(g, e, p.id);
            if (meal) row.meals[meal] = (row.meals[meal] || 0) + 1;
          } else if (p.plusOne) {
            if (pending) row.notResponded += 1;
          } else if (p.reply === 'no') {
            row.notAttending += 1;
          } else {
            row.notResponded += 1;
          }
        });
      });
    });

    const { deadline, locked } = deadlineState(data);
    return res.status(200).json({ summary: [...summary.values()], deadline, locked, mealOptions: settings.mealOptions });
  } catch (error) {
    console.error('Error building RSVP summary:', error);
    return res.status(500).json({ error: 'Failed to build RSVP summary.' });
  }
});

// ---------- Reminder emails (lib/reminders.js, lib/email.js) ----------
// Sent by WedDesigner (from RSVP_FROM_EMAIL) to invitations that haven't
// replied, never after RSVPs close.

// GET /mine/reminders: whether email is set up, and who a reminder would reach.
router.get('/:slug/reminders', requireOwner, async (req, res) => {
  try {
    const snap = await req.guestsRef.get();
    const guests = snap.docs.map((d) => ({ id: d.id, data: d.data() || {} }));
    const data = req.weddingData || {};
    return res.json({
      configured: email.isConfigured(email.emailConfig()),
      from: email.address(email.emailConfig().from),
      repliesTo: reminders.replyToOf(data) || null,
      blocked: reminders.blockedReason(data, isLive),
      due: reminders.dueInvitations(guests).length,
      withoutEmail: reminders.waitingWithoutEmail(guests),
      remindAgainDays: reminders.REMIND_AGAIN_DAYS,
      autoReminders: !!(data.rsvpSettings && data.rsvpSettings.autoReminders),
      autoDaysBefore: reminders.AUTO_DAYS_BEFORE,
    });
  } catch (error) {
    console.error('Error checking reminders:', error);
    return res.status(500).json({ error: 'Could not check reminders.' });
  }
});

// POST /mine/reminders/send: remind every invitation due now.
router.post('/:slug/reminders/send', requireOwner, async (req, res) => {
  const config = email.emailConfig();
  if (!email.isConfigured(config)) {
    return res.status(503).json({ error: "Reminder emails aren't set up yet. Use your own email for now." });
  }
  const blocked = reminders.blockedReason(req.weddingData || {}, isLive);
  if (blocked) return res.status(409).json({ error: blocked });
  try {
    const result = await reminders.remindWedding(
      { data: req.weddingData, guestsRef: req.guestsRef },
      { siteUrl: config.siteUrl, send: (msgs) => email.sendEmails(config, msgs), serverTime: () => admin.firestore.FieldValue.serverTimestamp() },
    );
    return res.json(result);
  } catch (error) {
    console.error('Error sending reminders:', error);
    return res.status(500).json({ error: 'Could not send the reminders. Please try again.' });
  }
});

// POST /reminders/run: the daily automatic reminders, for weddings that
// switched them on. Called by a scheduled job with the X-Cron-Secret header
// (CRON_SECRET).
router.post('/reminders/run', async (req, res) => {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret || req.headers['x-cron-secret'] !== secret) return res.status(401).json({ error: 'Not allowed.' });
  const config = email.emailConfig();
  if (!email.isConfigured(config)) return res.status(503).json({ error: 'Email is not set up (AWS SES settings).' });
  try {
    const now = new Date();
    const snap = await db.collection('weddingApps').where('rsvpSettings.autoReminders', '==', true).get();
    const report = [];
    for (const doc of snap.docs) {
      const data = doc.data() || {};
      const stage = reminders.autoStageDue(data, now);
      if (stage === null || reminders.blockedReason(data, isLive, now)) continue;
      const result = await reminders.remindWedding(
        { data, guestsRef: doc.ref.collection('guests') },
        { siteUrl: config.siteUrl, send: (msgs) => email.sendEmails(config, msgs), now: now.getTime(), serverTime: () => admin.firestore.FieldValue.serverTimestamp() },
      );
      await doc.ref.set({ rsvpRemindersSent: { [String(stage)]: now.toISOString() } }, { merge: true });
      report.push({ weddingId: doc.id, stage, ...result });
    }
    return res.json({ weddings: report.length, report });
  } catch (error) {
    console.error('Error running automatic reminders:', error);
    return res.status(500).json({ error: 'Automatic reminders failed.' });
  }
});

module.exports = router;

// Shared with routes/registry.js.
module.exports.requireOwner = requireOwner;
module.exports.getWeddingById = getWeddingById;
module.exports.isLive = isLive;
