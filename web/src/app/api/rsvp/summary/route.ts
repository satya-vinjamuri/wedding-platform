// /app/api/rsvp/summary/route.ts
//
// Per-event confirmed/declined/no-response counts for the couple's admin
// dashboard. Replaces the old client-side EVENT_CODE_MAP parsing of a
// Google Sheet in WeddingSiteTabs.tsx.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    // The backend finds the couple's wedding from their sign-in, not a code.
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/summary`, {
            headers: ownerAuthHeaders(req),
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to load RSVP summary.' }, { status: 500 });
    }
}
