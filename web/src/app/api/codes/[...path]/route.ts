// /app/api/codes/[...path]/route.ts
//
// Passes wedding-code and invitation-code lookups, and name search, to the
// backend's /api/codes (backend/routes/codes.js). The rules for both kinds of code live
// only in backend/lib/codes.js, which the mobile app uses too, so the site and
// the app accept the same codes. Public: nothing here needs a sign-in.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL } from '@/lib/backendApi';

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(req: NextRequest, ctx: Ctx, method: 'GET' | 'POST') {
    const { path } = await ctx.params;
    const parts = path || [];
    // GET /rules, GET /search?..., GET /<code>, POST /check: one segment each.
    if (parts.length !== 1 || (method === 'POST' && parts[0] !== 'check')) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    try {
        const query = method === 'GET' ? req.nextUrl.search : '';
        const res = await fetch(`${BACKEND_BASE_URL}/api/codes/${encodeURIComponent(parts[0])}${query}`, {
            method,
            headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
            body: method === 'POST' ? JSON.stringify(await req.json().catch(() => ({}))) : undefined,
            cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        return NextResponse.json(data, { status: res.status });
    } catch {
        return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
}

export const GET = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'POST');
