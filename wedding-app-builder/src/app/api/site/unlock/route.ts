// POST /api/site/unlock { slug, password }
//
// Checks a guest password on the server and remembers the guest with a
// cookie, so the password never reaches the browser.

import { NextRequest, NextResponse } from "next/server";
import { getWeddingBySlug, isLive, siteAccessCookie, siteAccessToken } from "@/lib/publicWedding";

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!slug || !password) {
        return NextResponse.json({ error: "Enter the password from your invitation." }, { status: 400 });
    }

    const data = await getWeddingBySlug(slug).catch(() => null);
    if (!data || !isLive(data)) {
        return NextResponse.json({ error: "We couldn't find this wedding." }, { status: 404 });
    }
    const expected = typeof data.appPassword === "string" ? data.appPassword : "";
    if (!data.enablePassword || !expected) {
        return NextResponse.json({ ok: true });
    }
    if (password.trim() !== expected.trim()) {
        return NextResponse.json({ error: "That password isn't right. Check your invitation." }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(siteAccessCookie(slug), siteAccessToken(slug, expected.trim()), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
    });
    return res;
}
