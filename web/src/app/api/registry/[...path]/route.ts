// /app/api/registry/[...path]/route.ts
//
// Passes registry calls to the backend's /api/registry (backend/routes/registry.js):
// guests' "I bought this" marks, and the couple's list of who bought what and
// product-link previews (with the couple's sign-in). Only these calls are let
// through; the backend checks who may make them.

import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_BASE_URL, ownerAuthHeaders } from '@/lib/backendApi';

const ID = '[A-Za-z0-9_-]{1,128}';
const ALLOWED: Record<'GET' | 'POST' | 'DELETE', RegExp[]> = {
    GET: [new RegExp(`^w/${ID}/claims$`), /^mine\/claims$/, /^mine\/amazon\/search$/, /^mine\/suggestions$/, /^mine\/payouts$/, /^admin\/picks$/],
    POST: [
        new RegExp(`^w/${ID}/claim$`),
        new RegExp(`^w/${ID}/contribute$`),
        /^mine\/preview$/,
        /^mine\/payouts\/connect$/,
        /^mine\/payouts\/dashboard$/,
        /^admin\/picks$/,
    ],
    DELETE: [new RegExp(`^mine/claims/${ID}$`), new RegExp(`^admin/picks/${ID}$`)],
};

type Ctx = { params: Promise<{ path: string[] }> };

async function forward(req: NextRequest, ctx: Ctx, method: 'GET' | 'POST' | 'DELETE') {
    const { path } = await ctx.params;
    const joined = (path || []).join('/');
    if (!ALLOWED[method].some((re) => re.test(joined))) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    // Guests' calls carry no sign-in; the couple's do.
    const headers = joined.startsWith('mine/') || joined.startsWith('admin/')
        ? ownerAuthHeaders(req, method === 'POST' ? { 'Content-Type': 'application/json' } : {})
        : method === 'POST' ? { 'Content-Type': 'application/json' } : {};
    try {
        const query = method === 'GET' ? req.nextUrl.search : '';
        const res = await fetch(`${BACKEND_BASE_URL}/api/registry/${joined}${query}`, {
            method,
            headers,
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
export const DELETE = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'DELETE');
