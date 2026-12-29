// /app/api/rsvp/lookup/route.ts
//
// Proxies guest lookup to the Firestore-backed RSVP API in the backend.
// Replaces the old shared Google Apps Script URL (every couple's RSVP used
// to hit the same script, distinguished only by a sheetId query param).

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    const slug = req.nextUrl.searchParams.get('slug');
    const name = req.nextUrl.searchParams.get('name');
    const phone = req.nextUrl.searchParams.get('phone');

    if (!slug || !name || !phone) {
        return NextResponse.json({ error: 'slug, name, and phone are required' }, { status: 400 });
    }

    try {
        const url = `${BACKEND_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/lookup?name=${encodeURIComponent(name)}&phone=${encodeURIComponent(phone)}`;
        const res = await fetch(url);
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to look up guest.' }, { status: 500 });
    }
}
