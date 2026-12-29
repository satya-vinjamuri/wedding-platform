// /app/api/rsvp/guests/route.ts
//
// Lists or bulk-imports a couple's guest list. Replaces the old workflow
// where couples managed guests directly in a Google Sheet.

import { NextRequest, NextResponse } from 'next/server';
import { APP_GENERATOR_BASE_URL, ownerAuthHeaders } from '@/lib/appGeneratorApi';

export async function GET(req: NextRequest) {
    const slug = req.nextUrl.searchParams.get('slug');

    if (!slug) {
        return NextResponse.json({ error: 'slug is required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${APP_GENERATOR_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/guests`, {
            headers: ownerAuthHeaders(req),
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to load guest list.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json();
    const { slug, guests } = body || {};

    if (!slug || !Array.isArray(guests) || guests.length === 0) {
        return NextResponse.json({ error: 'slug and a non-empty guests array are required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${APP_GENERATOR_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/guests`, {
            method: 'POST',
            headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ guests }),
        });

        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to import guests.' }, { status: 500 });
    }
}
