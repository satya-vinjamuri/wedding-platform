// /app/api/rsvp/guests/remove/route.ts
//
// Takes invitations off the couple's guest list: the ones chosen ({ ids })
// or every one ({ all: true }). The page asks the couple to confirm first.
// Proxies to the backend's /api/rsvp/mine/guests/remove.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const all = body?.all === true;
    const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => typeof id === 'string') : [];
    if (!all && ids.length === 0) {
        return NextResponse.json({ error: 'Choose the invitations to remove.' }, { status: 400 });
    }
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/guests/remove`, {
            method: 'POST',
            headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
            body: JSON.stringify(all ? { all: true } : { ids }),
        });
        const data = await res.json().catch(() => ({}));
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: "Couldn't remove those invitations. Please try again." }, { status: 500 });
    }
}
