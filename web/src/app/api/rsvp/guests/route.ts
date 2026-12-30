// /app/api/rsvp/guests/route.ts
//
// Lists or bulk-imports a couple's guest list. Replaces the old workflow
// where couples managed guests directly in a Google Sheet. The backend finds
// the couple's wedding from their sign-in, not from their wedding code.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/guests`, {
            headers: ownerAuthHeaders(req),
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to load guest list.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json();
    const { guests, importName } = body || {};

    if (!Array.isArray(guests) || guests.length === 0) {
        return NextResponse.json({ error: 'A non-empty guests array is required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/guests`, {
            method: 'POST',
            headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ guests, ...(typeof importName === 'string' && importName ? { importName } : {}) }),
        });

        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to import guests.' }, { status: 500 });
    }
}
