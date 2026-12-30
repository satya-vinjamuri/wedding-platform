const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const db = require('../firebase/firebase'); // also initializes firebase-admin

// Firestore-backed RSVP API. Replaces the old Google Apps Script /
// Google Sheets flow — every couple used to share one hardcoded Apps
// Script URL, distinguished only by a `sheetId` query param. Guests now
// live at weddingApps/{ownerUid}/guests/{guestId} instead of a spreadsheet.
//
// Guest doc shape:
// {
//   name, normalizedName, phone, normalizedPhone,
//   allowedGuests: number,
//   invitedEvents: string[],          // event ids (older docs: names, or ['AllEvents'])
//   rsvpStatus: 'pending' | 'confirmed' | 'declined',
//   guestsAttending: number,
//   eventResponses: { [eventId]: 'yes' | 'no' },  (older docs: keyed by name)
//   smsOptIn: boolean,
//   respondedAt: Timestamp | null,
//   createdAt: Timestamp,
// }

// Names are compared loosely: case, accents, punctuation and "and"/"&" are
// ignored, and a guest may type only part of the name on the invitation
// ("Maya Cohen" finds "Daniel & Maya Cohen").
function normalizeName(name) {
  return (name || '')
    .toString()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function nameTokens(name) {
  return normalizeName(name)
    .split(' ')
    .filter((t) => t && t !== 'and');
}

function namesMatch(entered, stored) {
  const want = nameTokens(entered);
  const have = new Set(nameTokens(stored));
  return want.length > 0 && want.every((t) => have.has(t));
}

function normalizePhone(phone) {
  return (phone || '').toString().replace(/\D/g, '');
}

// Compare the last 10 digits so "+1 (415) 555-0101" matches "4155550101".
function phoneKey(phone) {
  return normalizePhone(phone).slice(-10);
}

// weddingApps docs are keyed by the owning user's uid, not the slug (see
// saveFormToFirestore.ts / routes/wedding.js) — so we resolve slug ->
// doc ref via the websiteSlug field, same as the existing /api/wedding route.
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
  if (!id || typeof id !== 'string' || id.includes('/')) return null;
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

// The events a guest is invited to. Invitations store event ids; older ones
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

// A reply is stored under the event id; older replies under the event name.
function responseFor(guest, event) {
  const responses = guest.eventResponses || {};
  return responses[event.id] || responses[event.name] || '';
}

// Couple-only routes (guest list, guest edits, RSVP summary) act on the
// signed-in owner's own wedding: the weddingApps doc id is the owner's uid,
// so the wedding comes from the Firebase ID token, never from the code in the
// URL. (The web app calls these as /api/rsvp/mine/...; older clients still
// send their code there, which is ignored.) Guest-facing routes (lookup,
// submit) stay public.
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

  try {
    // The guest list lives at weddingApps/{uid}/guests. It works before the
    // wedding has been saved or given a code: the couple can build their list
    // first, and it stays put when they save or change the code later.
    const ref = db.collection('weddingApps').doc(decoded.uid);
    const snap = await ref.get();
    req.guestsRef = ref.collection('guests');
    req.weddingData = snap.exists ? snap.data() : {};
    return next();
  } catch (error) {
    console.error('Error checking wedding owner:', error);
    return res.status(500).json({ error: 'Failed to check access.' });
  }
}

function serializeGuest(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name,
    phone: data.phone || '',
    allowedGuests: data.allowedGuests || 0,
    invitedEvents: data.invitedEvents || [],
    rsvpStatus: data.rsvpStatus || 'pending',
    guestsAttending: data.guestsAttending || 0,
    eventResponses: data.eventResponses || {},
    smsOptIn: !!data.smsOptIn,
  };
}

// Guest view of an invitation: the events they're invited to, with details
// and their current replies. invitedEvents / eventResponses are keyed by
// event name for the mobile app; `events` carries ids for the website.
function guestInvitation(doc, events) {
  const guest = doc.data();
  const invited = invitedEventsFor(guest, events);
  const byName = {};
  invited.forEach((e) => {
    const reply = responseFor(guest, e);
    if (reply) byName[e.name] = reply;
  });
  return {
    ...serializeGuest(doc),
    invitedEvents: invited.map((e) => e.name),
    eventResponses: byName,
    events: invited.map((e) => ({ ...e, response: responseFor(guest, e) })),
  };
}

// GET /api/rsvp/w/:weddingId/lookup?name=&phone=   (website: by fixed id)
// GET /api/rsvp/:slug/lookup?name=&phone=           (mobile app: by code)
const lookupRoute = (findWedding) => async (req, res) => {
  const name = (req.query.name || '').toString();
  const phone = phoneKey(req.query.phone);

  if (!normalizeName(name) || !phone) {
    return res.status(400).json({ error: 'Please enter your name and phone number.' });
  }

  try {
    const wedding = await findWedding(req);
    if (!wedding || !isLive(wedding.data)) {
      return res.status(404).json({ error: "We couldn't find this wedding. Check the code with the couple." });
    }

    const guestsRef = wedding.ref.collection('guests');
    // Fast path: the phone exactly as stored. Otherwise compare every guest
    // (a wedding's list is small) so formatting and country codes don't matter.
    let docs = (await guestsRef.where('normalizedPhone', '==', normalizePhone(req.query.phone)).get()).docs;
    if (!docs.some((d) => namesMatch(name, d.data().name))) {
      docs = (await guestsRef.get()).docs.filter((d) => phoneKey(d.data().phone || d.data().normalizedPhone) === phone);
    }
    const matches = docs.filter((d) => namesMatch(name, d.data().name));
    if (matches.length === 0) {
      return res.status(404).json({
        error: "We couldn't find your invitation. Use the name and phone number the couple has for you.",
      });
    }
    const exact = matches.find((d) => normalizeName(d.data().name) === normalizeName(name)) || matches[0];

    return res.status(200).json(guestInvitation(exact, scheduleEvents(wedding.data)));
  } catch (error) {
    console.error('Error looking up guest:', error);
    return res.status(500).json({ error: 'Failed to look up guest.' });
  }
};
router.get('/w/:weddingId/lookup', lookupRoute(weddingById));
router.get('/:slug/lookup', lookupRoute(weddingBySlug));

// POST /api/rsvp/w/:weddingId/submit   (website: by fixed id)
// POST /api/rsvp/:slug/submit           (mobile app: by code)
// body: { guestId, eventResponses: { [eventId or eventName]: 'yes'|'no' }, guestsAttending, smsOptIn }
const submitRoute = (findWedding) => async (req, res) => {
  const { guestId, eventResponses, guestsAttending, smsOptIn } = req.body || {};

  if (!guestId) {
    return res.status(400).json({ error: 'guestId is required' });
  }

  try {
    const wedding = await findWedding(req);
    if (!wedding || !isLive(wedding.data)) {
      return res.status(404).json({ error: 'This wedding is not taking RSVPs.' });
    }

    const ref = wedding.ref.collection('guests').doc(guestId);
    const doc = await ref.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Guest not found.' });
    }
    const guest = doc.data();
    const invited = invitedEventsFor(guest, scheduleEvents(wedding.data));

    // Keep only replies for events this guest is invited to, stored by id.
    const incoming = eventResponses && typeof eventResponses === 'object' ? eventResponses : {};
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
    const allowed = Math.max(1, Number(guest.allowedGuests) || 1);
    const attending = anyYes ? Math.min(allowed, Math.max(1, Math.floor(Number(guestsAttending) || 1))) : 0;

    await ref.update({
      eventResponses: responses,
      guestsAttending: attending,
      rsvpStatus: anyYes ? 'confirmed' : 'declined',
      smsOptIn: !!smsOptIn,
      respondedAt: new Date(),
    });

    return res.status(200).json(guestInvitation(await ref.get(), scheduleEvents(wedding.data)));
  } catch (error) {
    console.error('Error submitting RSVP:', error);
    return res.status(500).json({ error: 'Failed to submit RSVP.' });
  }
};
router.post('/w/:weddingId/submit', submitRoute(weddingById));
router.post('/:slug/submit', submitRoute(weddingBySlug));

// GET /api/rsvp/:slug/guests — full guest list, for the couple's admin dashboard.
router.get('/:slug/guests', requireOwner, async (req, res) => {

  try {
    const { guestsRef } = req;

    const snapshot = await guestsRef.get();
    const events = scheduleEvents(req.weddingData || {});
    // Invitations and replies come back keyed by event id, whatever older
    // format they were stored in.
    const guests = snapshot.docs.map((doc) => {
      const g = doc.data();
      const invited = invitedEventsFor(g, events);
      const replies = {};
      invited.forEach((e) => {
        const r = responseFor(g, e);
        if (r) replies[e.id] = r;
      });
      // With no saved schedule yet, hand back the stored event ids untouched
      // so the dashboard can match them to events the couple hasn't saved.
      const invitedIds = events.length ? invited.map((e) => e.id) : (Array.isArray(g.invitedEvents) ? g.invitedEvents : []);
      return { ...serializeGuest(doc), invitedEvents: invitedIds, eventResponses: replies };
    });
    return res.status(200).json({ guests });
  } catch (error) {
    console.error('Error listing guests:', error);
    return res.status(500).json({ error: 'Failed to load guest list.' });
  }
});

// POST /api/rsvp/:slug/guests — add one or bulk-import guests.
// body: { guests: [{ name, phone, allowedGuests, invitedEvents }] }
router.post('/:slug/guests', requireOwner, async (req, res) => {
  const guests = Array.isArray(req.body?.guests) ? req.body.guests : null;

  if (!guests || guests.length === 0) {
    return res.status(400).json({ error: 'guests array is required' });
  }

  try {
    const { guestsRef } = req;

    const batch = db.batch();
    const created = [];

    guests.forEach((g) => {
      if (!g.name || !g.phone) return;
      const ref = guestsRef.doc();
      const payload = {
        name: g.name,
        normalizedName: normalizeName(g.name),
        phone: g.phone,
        normalizedPhone: normalizePhone(g.phone),
        allowedGuests: Number(g.allowedGuests) || 1,
        invitedEvents: Array.isArray(g.invitedEvents) ? g.invitedEvents : [],
        rsvpStatus: 'pending',
        guestsAttending: 0,
        eventResponses: {},
        smsOptIn: false,
        respondedAt: null,
        createdAt: new Date(),
      };
      batch.set(ref, payload);
      created.push({ id: ref.id, ...payload });
    });

    await batch.commit();
    return res.status(201).json({ guests: created });
  } catch (error) {
    console.error('Error importing guests:', error);
    return res.status(500).json({ error: 'Failed to import guests.' });
  }
});

// PATCH /api/rsvp/:slug/guests/:guestId — edit a guest's details.
// body: any of { name, phone, allowedGuests, invitedEvents }
router.patch('/:slug/guests/:guestId', requireOwner, async (req, res) => {
  const { guestId } = req.params;
  const { name, phone, allowedGuests, invitedEvents } = req.body || {};

  try {
    const { guestsRef } = req;

    const ref = guestsRef.doc(guestId);
    const doc = await ref.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Guest not found.' });
    }

    const updates = {};
    if (name !== undefined) {
      updates.name = name;
      updates.normalizedName = normalizeName(name);
    }
    if (phone !== undefined) {
      updates.phone = phone;
      updates.normalizedPhone = normalizePhone(phone);
    }
    if (allowedGuests !== undefined) {
      updates.allowedGuests = Number(allowedGuests) || 1;
    }
    if (invitedEvents !== undefined) {
      updates.invitedEvents = Array.isArray(invitedEvents) ? invitedEvents : [];
    }

    await ref.update(updates);
    const updated = await ref.get();
    return res.status(200).json(serializeGuest(updated));
  } catch (error) {
    console.error('Error updating guest:', error);
    return res.status(500).json({ error: 'Failed to update guest.' });
  }
});

// DELETE /api/rsvp/:slug/guests/:guestId
router.delete('/:slug/guests/:guestId', requireOwner, async (req, res) => {
  const { guestId } = req.params;
  try {
    const { guestsRef } = req;

    await guestsRef.doc(guestId).delete();
    return res.status(204).send();
  } catch (error) {
    console.error('Error deleting guest:', error);
    return res.status(500).json({ error: 'Failed to delete guest.' });
  }
});

// GET /api/rsvp/:slug/summary — per-event confirmed/declined/no-response counts.
// Replaces the old client-side EVENT_CODE_MAP parsing of a Google Sheet.
router.get('/:slug/summary', requireOwner, async (req, res) => {

  try {
    const { guestsRef } = req;

    const snapshot = await guestsRef.get();
    const events = scheduleEvents(req.weddingData || {});
    const summary = new Map();
    (events.length ? events : [WHOLE_WEDDING]).forEach((e) => {
      summary.set(e.id, { eventId: e.id, eventName: e.name, confirmed: 0, notAttending: 0, notResponded: 0 });
    });

    snapshot.docs.forEach((doc) => {
      const g = doc.data();
      const allowed = Number(g.allowedGuests) || 0;
      invitedEventsFor(g, events).forEach((e) => {
        const row = summary.get(e.id);
        const response = responseFor(g, e);
        if (response === 'yes') row.confirmed += Number(g.guestsAttending) || 0;
        else if (response === 'no') row.notAttending += allowed;
        else row.notResponded += allowed;
      });
    });

    return res.status(200).json({ summary: [...summary.values()] });
  } catch (error) {
    console.error('Error building RSVP summary:', error);
    return res.status(500).json({ error: 'Failed to build RSVP summary.' });
  }
});

module.exports = router;
