// /app/api/rsvp/submit/route.ts
//
// Proxies RSVP submission to the Firestore-backed RSVP API in the backend,
// finding the wedding by its fixed id (not its code).

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const { weddingId, guestId, replies, meals, plusOneGuests, eventResponses, guestsAttending, smsOptIn } = body || {};

    if (!weddingId || !guestId) {
        return NextResponse.json({ error: 'weddingId and guestId are required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/w/${encodeURIComponent(weddingId)}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // Per-person replies (replies / meals / plusOneGuests), or the older
            // one-reply-per-household shape (eventResponses / guestsAttending).
            body: JSON.stringify({ guestId, replies, meals, plusOneGuests, eventResponses, guestsAttending, smsOptIn }),
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to submit RSVP' }, { status: 500 });
    }
}
