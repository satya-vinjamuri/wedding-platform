import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as removeGuests } from "@/app/api/rsvp/guests/remove/route";
import { GET as membersGet, POST as membersPost } from "@/app/api/members/[...path]/route";
import { GET as remindersGet } from "@/app/api/rsvp/reminders/route";
import { POST as remindersSend } from "@/app/api/rsvp/reminders/send/route";
import { POST as unlock } from "@/app/api/site/unlock/route";
import { siteAccessCookie, siteAccessToken } from "@/lib/publicWedding";

// API routes the site runs, with the backend replaced by a fake fetch.
const backend = vi.fn();
vi.stubGlobal("fetch", backend);
afterEach(() => backend.mockReset());

const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const req = (url: string, body?: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://localhost${url}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
const ctx = (path: string) => ({ params: Promise.resolve({ path: path.split("/") }) });

describe("POST /api/rsvp/guests/remove", () => {
    it("refuses an empty request without calling the backend", async () => {
        const res = await removeGuests(req("/api/rsvp/guests/remove", { ids: [3, null] }));
        expect(res.status).toBe(400);
        expect(backend).not.toHaveBeenCalled();
    });
    it("passes the chosen ids, the sign-in and the wedding on to the backend", async () => {
        backend.mockReturnValueOnce(reply(200, { removed: 2 }));
        const res = await removeGuests(req("/api/rsvp/guests/remove", { ids: ["a", "b", 7] }, { authorization: "Bearer t", "x-wedding-id": "w1" }));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ removed: 2 });
        const [url, init] = backend.mock.calls[0];
        expect(url).toMatch(/\/api\/rsvp\/mine\/guests\/remove$/);
        expect(JSON.parse(init.body)).toEqual({ ids: ["a", "b"] });
        expect(init.headers).toMatchObject({ Authorization: "Bearer t", "X-Wedding-Id": "w1" });
    });
    it("sends only { all: true } for remove all, and passes the backend's refusal through", async () => {
        backend.mockReturnValueOnce(reply(403, { error: "Only the couple" }));
        const res = await removeGuests(req("/api/rsvp/guests/remove", { all: true, ids: ["x"] }));
        expect(JSON.parse(backend.mock.calls[0][1].body)).toEqual({ all: true });
        expect(res.status).toBe(403);
    });
    it("says so when the backend can't be reached", async () => {
        backend.mockRejectedValueOnce(new Error("down"));
        expect((await removeGuests(req("/api/rsvp/guests/remove", { all: true }))).status).toBe(500);
    });
});

describe("/api/members/[...path]", () => {
    it("lets through only the calls the dashboard makes", async () => {
        backend.mockImplementation(() => reply(200, { ok: true }));
        expect((await membersGet(req("/api/members/me"), ctx("me"))).status).toBe(200);
        expect((await membersPost(req("/api/members/w1/invites", { role: "guest" }), ctx("w1/invites"))).status).toBe(200);
        expect((await membersPost(req("/api/members/me/delete-data", {}), ctx("me/delete-data"))).status).toBe(404);
        expect((await membersGet(req("/api/members/w1/../x"), ctx("w1/../x"))).status).toBe(404);
        expect((await membersPost(req("/api/members/join", {}), ctx("w1/members/u1/role"))).status).toBe(404);
        expect(backend).toHaveBeenCalledTimes(2);
    });
});

describe("POST /api/site/unlock", () => {
    const wedding = { isPublished: true, enablePassword: true, appPassword: " open sesame " };
    it("asks for a password", async () => {
        expect((await unlock(req("/api/site/unlock", { slug: "ab" }))).status).toBe(400);
    });
    it("refuses a wrong password and sets no cookie", async () => {
        backend.mockReturnValueOnce(reply(200, wedding));
        const res = await unlock(req("/api/site/unlock", { slug: "ab", password: "nope" }));
        expect(res.status).toBe(401);
        expect(res.cookies.get(siteAccessCookie("ab"))).toBeUndefined();
    });
    it("remembers the guest with an http-only cookie that doesn't hold the password", async () => {
        backend.mockReturnValueOnce(reply(200, wedding));
        const res = await unlock(req("/api/site/unlock", { slug: " AB ", password: "open sesame" }));
        expect(res.status).toBe(200);
        const cookie = res.cookies.get(siteAccessCookie("ab"));
        expect(cookie?.value).toBe(siteAccessToken("ab", "open sesame"));
        expect(cookie?.httpOnly).toBe(true);
        expect(cookie?.value).not.toContain("sesame");
    });
    it("unpublished or unknown weddings are not found", async () => {
        backend.mockReturnValueOnce(reply(200, { ...wedding, isPublished: false }));
        expect((await unlock(req("/api/site/unlock", { slug: "ab", password: "x" }))).status).toBe(404);
        backend.mockReturnValueOnce(reply(404, {}));
        expect((await unlock(req("/api/site/unlock", { slug: "zz", password: "x" }))).status).toBe(404);
    });
});

describe("RSVP reminder routes", () => {
    it("ask the backend for the couple's own wedding, with their sign-in", async () => {
        backend.mockReturnValueOnce(reply(200, { configured: true, due: 2 }));
        const res = await remindersGet(req("/api/rsvp/reminders", undefined, { authorization: "Bearer t", "x-wedding-id": "w1" }));
        expect(await res.json()).toEqual({ configured: true, due: 2 });
        const [url, init] = backend.mock.calls[0];
        expect(url).toMatch(/\/api\/rsvp\/mine\/reminders$/);
        expect(init.headers).toMatchObject({ Authorization: "Bearer t", "X-Wedding-Id": "w1" });
    });
    it("send posts to the backend and passes its refusal through", async () => {
        backend.mockReturnValueOnce(reply(503, { error: "Reminder emails aren't set up yet." }));
        const res = await remindersSend(req("/api/rsvp/reminders/send", {}, { authorization: "Bearer t" }));
        expect(res.status).toBe(503);
        const [url, init] = backend.mock.calls[0];
        expect(url).toMatch(/\/api\/rsvp\/mine\/reminders\/send$/);
        expect(init.method).toBe("POST");
    });
});
