// /app/api/rsvp/find/route.ts
//
// Guest name search: every invitation on this wedding with someone of that
// name on it (nicknames included), so the guest can pick theirs.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    const weddingId = req.nextUrl.searchParams.get('weddingId');
    const name = req.nextUrl.searchParams.get('name');

    if (!weddingId || !name) {
        return NextResponse.json({ error: 'weddingId and name are required' }, { status: 400 });
    }

    try {
        const url = `${BACKEND_BASE_URL}/api/rsvp/w/${encodeURIComponent(weddingId)}/find?name=${encodeURIComponent(name)}`;
        const res = await fetch(url);
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to find your invitation.' }, { status: 500 });
    }
}
