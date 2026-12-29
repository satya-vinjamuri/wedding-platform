// /app/api/rsvp/summary/route.ts
//
// Per-event confirmed/declined/no-response counts for the couple's admin
// dashboard. Replaces the old client-side EVENT_CODE_MAP parsing of a
// Google Sheet in WeddingSiteTabs.tsx.

import { NextRequest, NextResponse } from 'next/server';
import { APP_GENERATOR_BASE_URL, ownerAuthHeaders } from '@/lib/appGeneratorApi';

export async function GET(req: NextRequest) {
    const slug = req.nextUrl.searchParams.get('slug');

    if (!slug) {
        return NextResponse.json({ error: 'slug is required' }, { status: 400 });
    }

    try {
        const res = await fetch(`${APP_GENERATOR_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/summary`, {
            headers: ownerAuthHeaders(req),
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to load RSVP summary.' }, { status: 500 });
    }
}
