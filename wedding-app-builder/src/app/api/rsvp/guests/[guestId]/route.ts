// /app/api/rsvp/guests/[guestId]/route.ts
//
// Edit or delete a single guest. Proxies to app-generator's
// /api/rsvp/:slug/guests/:guestId (PATCH/DELETE).

import { NextRequest, NextResponse } from 'next/server';
import { APP_GENERATOR_BASE_URL, ownerAuthHeaders } from '@/lib/appGeneratorApi';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ guestId: string }> }) {
    const { guestId } = await params;
    const body = await req.json();
    const { slug, ...updates } = body || {};

    if (!slug) {
        return NextResponse.json({ error: 'slug is required' }, { status: 400 });
    }

    try {
        const res = await fetch(
            `${APP_GENERATOR_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/guests/${encodeURIComponent(guestId)}`,
            {
                method: 'PATCH',
                headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
                body: JSON.stringify(updates),
            }
        );
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to update guest.' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ guestId: string }> }) {
    const { guestId } = await params;
    const slug = req.nextUrl.searchParams.get('slug');

    if (!slug) {
        return NextResponse.json({ error: 'slug is required' }, { status: 400 });
    }

    try {
        const res = await fetch(
            `${APP_GENERATOR_BASE_URL}/api/rsvp/${encodeURIComponent(slug)}/guests/${encodeURIComponent(guestId)}`,
            { method: 'DELETE', headers: ownerAuthHeaders(req) }
        );

        if (res.status === 204) {
            return new NextResponse(null, { status: 204 });
        }

        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to delete guest.' }, { status: 500 });
    }
}
