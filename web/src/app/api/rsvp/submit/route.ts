// /app/api/rsvp/submit/route.ts
//
// Proxies RSVP submission to the Firestore-backed RSVP API in the backend.
// Replaces the old shared Google Apps Script URL.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function POST(req: NextRequest) {
    const body = await req.json();
    const { slug, guestId, eventResponses, guestsAttending, smsOptIn } = body || {};

    if (!slug || !guestId) {
        return NextResponse.json({ error: 'slug and guestId are required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ guestId, eventResponses, guestsAttending, smsOptIn }),
        });

        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to submit RSVP' }, { status: 500 });
    }
}
