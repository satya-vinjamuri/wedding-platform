const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const db = require('../firebase/firebase'); // also initializes firebase-admin

// Firestore-backed RSVP API. Replaces the old Google Apps Script /
// Google Sheets flow — every couple used to share one hardcoded Apps
// Script URL, distinguished only by a `sheetId` query param. Guests now
// live at weddingApps/{slug}/guests/{guestId} instead of a spreadsheet.
//
// Guest doc shape:
// {
//   name, normalizedName, phone, normalizedPhone,
//   allowedGuests: number,
//   invitedEvents: string[],          // event names, or ['AllEvents']
//   rsvpStatus: 'pending' | 'confirmed' | 'declined',
//   guestsAttending: number,
//   eventResponses: { [eventName]: 'yes' | 'no' },
//   smsOptIn: boolean,
//   respondedAt: Timestamp | null,
//   createdAt: Timestamp,
// }

function normalizeName(name) {
  return (name || '').toString().trim().toLowerCase();
}

function normalizePhone(phone) {
  return (phone || '').toString().replace(/\D/g, '');
}

// weddingApps docs are keyed by the owning user's uid, not the slug (see
// saveFormToFirestore.ts / routes/wedding.js) — so we resolve slug ->
// doc ref via the websiteSlug field, same as the existing /api/wedding route.
async function getWeddingDocRef(slug) {
  const snapshot = await db
    .collection('weddingApps')
    .where('websiteSlug', '==', slug)
    .limit(1)
    .get();

  if (snapshot.empty) return null;
  return snapshot.docs[0].ref;
}

async function guestsCollection(slug) {
  const weddingRef = await getWeddingDocRef(slug);
  if (!weddingRef) return null;
  return weddingRef.collection('guests');
}

// Couple-only routes (guest list, guest edits, RSVP summary) must come from
// the wedding's owner. The web app sends the owner's Firebase ID token; the
// weddingApps doc id is the owner's uid. Guest-facing routes (lookup, submit)
// stay public.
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
    const weddingRef = await getWeddingDocRef(req.params.slug);
    if (!weddingRef) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }
    if (weddingRef.id !== decoded.uid) {
      return res.status(403).json({ error: 'You do not have access to this wedding.' });
    }
    req.guestsRef = weddingRef.collection('guests');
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

// GET /api/rsvp/:slug/lookup?name=&phone=
router.get('/:slug/lookup', async (req, res) => {
  const { slug } = req.params;
  const name = normalizeName(req.query.name);
  const phone = normalizePhone(req.query.phone);

  if (!name || !phone) {
    return res.status(400).json({ error: 'name and phone are required' });
  }

  try {
    const guests = await guestsCollection(slug);
    if (!guests) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }

    const snapshot = await guests
      .where('normalizedName', '==', name)
      .where('normalizedPhone', '==', phone)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ error: 'Guest not found. Please check your details.' });
    }

    return res.status(200).json(serializeGuest(snapshot.docs[0]));
  } catch (error) {
    console.error('Error looking up guest:', error);
    return res.status(500).json({ error: 'Failed to look up guest.' });
  }
});

// POST /api/rsvp/:slug/submit
// body: { guestId, eventResponses: { [eventName]: 'yes'|'no' }, guestsAttending, smsOptIn }
router.post('/:slug/submit', async (req, res) => {
  const { slug } = req.params;
  const { guestId, eventResponses, guestsAttending, smsOptIn } = req.body || {};

  if (!guestId) {
    return res.status(400).json({ error: 'guestId is required' });
  }

  try {
    const guests = await guestsCollection(slug);
    if (!guests) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }

    const ref = guests.doc(guestId);
    const doc = await ref.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Guest not found.' });
    }

    const responses = eventResponses || {};
    const anyYes = Object.values(responses).some((v) => v === 'yes');

    await ref.update({
      eventResponses: responses,
      guestsAttending: anyYes ? Number(guestsAttending) || 0 : 0,
      rsvpStatus: anyYes ? 'confirmed' : 'declined',
      smsOptIn: !!smsOptIn,
      respondedAt: new Date(),
    });

    const updated = await ref.get();
    return res.status(200).json(serializeGuest(updated));
  } catch (error) {
    console.error('Error submitting RSVP:', error);
    return res.status(500).json({ error: 'Failed to submit RSVP.' });
  }
});

// GET /api/rsvp/:slug/guests — full guest list, for the couple's admin dashboard.
router.get('/:slug/guests', requireOwner, async (req, res) => {

  try {
    const { guestsRef } = req;

    const snapshot = await guestsRef.get();
    const guests = snapshot.docs.map(serializeGuest);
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
    const summary = {};

    snapshot.docs.forEach((doc) => {
      const g = doc.data();
      const events = g.invitedEvents || [];
      const responses = g.eventResponses || {};
      const allowed = Number(g.allowedGuests) || 0;

      events.forEach((eventName) => {
        if (!summary[eventName]) {
          summary[eventName] = { eventName, confirmed: 0, notAttending: 0, notResponded: 0 };
        }

        const response = responses[eventName];
        if (response === 'yes') {
          summary[eventName].confirmed += Number(g.guestsAttending) || 0;
        } else if (response === 'no') {
          summary[eventName].notAttending += allowed;
        } else {
          summary[eventName].notResponded += allowed;
        }
      });
    });

    return res.status(200).json({ summary: Object.values(summary) });
  } catch (error) {
    console.error('Error building RSVP summary:', error);
    return res.status(500).json({ error: 'Failed to build RSVP summary.' });
  }
});

module.exports = router;
