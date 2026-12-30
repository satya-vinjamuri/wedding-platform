// /app/api/rsvp/lookup/route.ts
//
// Proxies guest lookup to the Firestore-backed RSVP API in the backend.
// The wedding is found by its fixed id, not its code, so a guest's RSVP
// keeps working if the couple changes their code.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    const weddingId = req.nextUrl.searchParams.get('weddingId');
    const name = req.nextUrl.searchParams.get('name');
    const phone = req.nextUrl.searchParams.get('phone');

    if (!weddingId || !name || !phone) {
        return NextResponse.json({ error: 'weddingId, name, and phone are required' }, { status: 400 });
    }

    try {
        const url = `${BACKEND_BASE_URL}/api/rsvp/w/${encodeURIComponent(weddingId)}/lookup?name=${encodeURIComponent(name)}&phone=${encodeURIComponent(phone)}`;
        const res = await fetch(url);
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to look up guest.' }, { status: 500 });
    }
}
