// /app/api/rsvp/guests/[guestId]/route.ts
//
// Edit or delete a single guest. Proxies to the backend's
// /api/rsvp/mine/guests/:guestId (PATCH/DELETE): the couple's own wedding,
// found from their sign-in.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ guestId: string }> }) {
    const { guestId } = await params;
    const body = await req.json();
    const updates = body || {};

    try {
        const res = await fetch(
            `${BACKEND_BASE_URL}/api/rsvp/mine/guests/${encodeURIComponent(guestId)}`,
            {
                method: 'PATCH',
                headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
                body: JSON.stringify(updates),
            }
        );
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to update guest.' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ guestId: string }> }) {
    const { guestId } = await params;
    try {
        const res = await fetch(
            `${BACKEND_BASE_URL}/api/rsvp/mine/guests/${encodeURIComponent(guestId)}`,
            { method: 'DELETE', headers: ownerAuthHeaders(req) }
        );

        if (res.status === 204) {
            return new NextResponse(null, { status: 204 });
        }

        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to delete guest.' }, { status: 500 });
    }
}
