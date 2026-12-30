// /app/api/rsvp/invitation/route.ts
//
// One invitation, picked from the name search, for the guest to reply to.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    const weddingId = req.nextUrl.searchParams.get('weddingId');
    const guestId = req.nextUrl.searchParams.get('guestId');

    if (!weddingId || !guestId) {
        return NextResponse.json({ error: 'weddingId and guestId are required' }, { status: 400 });
    }

    try {
        const url = `${BACKEND_BASE_URL}/api/rsvp/w/${encodeURIComponent(weddingId)}/invitation/${encodeURIComponent(guestId)}`;
        const res = await fetch(url);
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to load your invitation.' }, { status: 500 });
    }
}
