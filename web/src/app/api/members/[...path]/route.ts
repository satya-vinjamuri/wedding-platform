// /app/api/members/[...path]/route.ts
//
// Passes the dashboard's people calls to the backend's /api/members (roles
// per wedding: backend/routes/members.js), with the caller's sign-in. Only
// the calls the dashboard makes are let through; the backend checks who may
// make them.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

const ID = '[A-Za-z0-9_-]{1,128}';
const ALLOWED: Record<'GET' | 'POST', RegExp[]> = {
    GET: [/^me$/, new RegExp(`^${ID}/people$`)],
    POST: [
        /^join$/,
        new RegExp(`^${ID}/invites$`),
        new RegExp(`^${ID}/invites/${ID}/revoke$`),
        new RegExp(`^${ID}/members/${ID}/remove$`),
    ],
};

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(req: NextRequest, ctx: Ctx, method: 'GET' | 'POST') {
    const { path } = await ctx.params;
    const joined = (path || []).join('/');
    if (!ALLOWED[method].some((re) => re.test(joined))) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/members/${joined}`, {
            method,
            headers: ownerAuthHeaders(req, method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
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
