// /app/api/rsvp/reminders/route.ts
//
// Who a WedDesigner reminder email would reach right now, and whether
// reminder emails are set up on the server.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function GET(req: NextRequest) {
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/reminders`, { headers: ownerAuthHeaders(req) });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to load reminders.' }, { status: 500 });
    }
}
