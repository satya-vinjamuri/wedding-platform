// /app/api/rsvp/reminders/send/route.ts
//
// Emails a reminder from rsvps@weddesigner.io to every invitation that
// hasn't replied (and wasn't reminded in the last few days).

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

export async function POST(req: NextRequest) {
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/rsvp/mine/reminders/send`, {
            method: 'POST',
            headers: ownerAuthHeaders(req, { 'Content-Type': 'application/json' }),
            body: '{}',
        });
        const data = await res.json();
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Failed to send reminders.' }, { status: 500 });
    }
}
