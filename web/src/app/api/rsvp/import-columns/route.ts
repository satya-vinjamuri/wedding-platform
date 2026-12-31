// /app/api/rsvp/import-columns/route.ts
//
// Guest import: asks the backend which spreadsheet column holds what. Only the
// headings and a few sample cells are passed on, never the guest list.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

const SAMPLE_ROWS = 3;

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const headers = Array.isArray(body?.headers) ? body.headers : null;
    if (!headers || headers.length === 0) {
        return NextResponse.json({ error: 'Column headings are required.' }, { status: 400 });
    }
    const samples = Array.isArray(body?.samples) ? body.samples.slice(0, SAMPLE_ROWS) : [];
    const events = Array.isArray(body?.events) ? body.events : [];
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/import/columns`, {
            method: 'POST',
            headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ headers, samples, events }),
        });
        const data = await res.json().catch(() => ({}));
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ enabled: false, roles: null }, { status: 200 });
    }
}
