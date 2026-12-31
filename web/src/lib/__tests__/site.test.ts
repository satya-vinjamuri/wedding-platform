import { describe, expect, it } from "vitest";
import { isLive, publicWedding, siteAccessCookie, siteAccessToken } from "@/lib/publicWedding";
import { resolveSitePage, sitePages, sitePath } from "@/lib/sitePages";

const doc = {
    id: "w1",
    brideName: "Ann",
    groomName: "Ben",
    sitePassword: "secret",
    adminNotes: "private",
    enableStory: true,
    storySections: [{ title: "How we met", paragraph: "..." }, { title: " ", paragraph: "" }],
    enableWeddingParty: false,
    weddingParty: { bride: [{ name: "Mia", role: "Maid of Honor", relation: "" }] },
    weddingEvents: [{ id: "e1", name: "Ceremony" }, { id: "e2", name: "" }],
    enableTravel: true,
    venueDetails: ["The Barn\n1 Farm Rd\nPark at the back", ""],
    venuePlaces: [{ name: "The Barn", address: "1 Farm Rd", placeId: "p1" }],
    hotelDetails: [],
    enableRegistry: true,
    registries: [{ label: "Zola", url: "https://zola.com/r" }, { label: "Blank", url: "" }],
    registryItems: [
        { id: "i1", title: "Kettle", url: "https://example.com/k", price: 30, quantity: 2.7 },
        { id: "i2", title: "No link" },
        { id: "f1", kind: "fund", title: "Honeymoon", fundFor: "honeymoon", price: "lots" },
    ],
    faqs: [{ question: "Parking?", answer: "Yes" }, { question: "Dress?", answer: "" }],
    contactInfo: [{ name: "Pat", phone: "555-0100" }, { name: "No way to reach" }],
    selectedFont: "Comic",
};

describe("publicWedding", () => {
    const w = publicWedding("ann-and-ben", doc);
    it("never passes on passwords or other private fields", () => {
        const text = JSON.stringify(w);
        expect(text).not.toContain("secret");
        expect(text).not.toContain("private");
    });
    it("keeps only filled-in content of sections that are on", () => {
        expect(w.story).toEqual([{ title: "How we met", paragraph: "...", imageUrl: "" }]);
        expect(w.weddingParty).toBeNull();
        expect(w.events.map((e) => e.id)).toEqual(["e1"]);
        expect(w.travel?.venues).toEqual([{ text: "The Barn\n1 Farm Rd\nPark at the back", place: { name: "The Barn", address: "1 Farm Rd", placeId: "p1" } }]);
        expect(w.registries).toEqual([{ label: "Zola", url: "https://zola.com/r" }]);
        expect(w.registryItems.map((i) => [i.id, i.kind, i.price, i.quantity])).toEqual([
            ["i1", "item", 30, 2],
            ["f1", "fund", null, 1],
        ]);
        expect(w.faqs.map((f) => f.question)).toEqual(["Parking?"]);
        expect(w.contacts.map((c) => c.name)).toEqual(["Pat"]);
    });
    it("defaults: RSVP and countdown on, unknown font is Serif", () => {
        expect(w.rsvp.enabled).toBe(true);
        expect(w.showCountdown).toBe(true);
        expect(w.theme.selectedFont).toBe("Serif");
    });
});

describe("isLive and the password cookie", () => {
    it("uses the publish flag, or older sites' completion flags", () => {
        expect(isLive({ isPublished: false, formCompleted: true })).toBe(false);
        expect(isLive({ isPublished: true })).toBe(true);
        expect(isLive({ formCompleted: true })).toBe(true);
        expect(isLive({})).toBe(false);
    });
    it("cookie names are safe, and the token changes with the password", () => {
        expect(siteAccessCookie("ann&ben;x")).toBe("wd_site_annbenx");
        const t = siteAccessToken("s", "pw1");
        expect(t).toMatch(/^[0-9a-f]{64}$/);
        expect(siteAccessToken("s", "pw2")).not.toBe(t);
        expect(t).not.toContain("pw1");
    });
});

describe("site pages", () => {
    const w = publicWedding("ann-and-ben", doc);
    it("lists only pages with content, in menu order", () => {
        expect(sitePages(w).map((p) => p.id)).toEqual(["story", "schedule", "travel", "registry", "rsvp", "faqs"]);
    });
    it("resolves URL segments to a page, or null", () => {
        expect(resolveSitePage(w, undefined)).toBe("home");
        expect(resolveSitePage(w, ["Story"])).toBe("story");
        expect(resolveSitePage(w, ["party"])).toBeNull();
        expect(resolveSitePage(w, ["story", "extra"])).toBeNull();
    });
    it("builds page paths", () => {
        expect(sitePath("ann-and-ben")).toBe("/site/ann-and-ben");
        expect(sitePath("a b", "rsvp")).toBe("/site/a%20b/rsvp");
    });
});

describe("reminder email link", () => {
    it("is a full link to the site's RSVP page", async () => {
        const { rsvpLink } = await import("@/lib/rsvpReminders");
        expect(rsvpLink("/site/ann-and-ben", "https://www.weddesigner.io")).toBe("https://www.weddesigner.io/site/ann-and-ben/rsvp");
        expect(rsvpLink("/site/ann-and-ben/", "http://localhost:3000/")).toBe("http://localhost:3000/site/ann-and-ben/rsvp");
        expect(rsvpLink("https://example.com/site/x", "https://www.weddesigner.io")).toBe("https://example.com/site/x/rsvp");
    });
});

describe("WedDesigner reminder button", () => {
    const base = { configured: true, blocked: null, due: 4, withoutEmail: 0, remindAgainDays: 3 };
    it("sends only when email is set up, RSVPs are open and someone is due", async () => {
        const { sendState } = await import("@/lib/rsvpReminders");
        expect(sendState(null).canSend).toBe(false);
        expect(sendState(base)).toMatchObject({ canSend: true });
        expect(sendState({ ...base, from: "noreply@weddesigner.io", repliesTo: "us@example.com" }).note).toMatch(/from noreply@weddesigner\.io .*Replies come to us@example\.com/);
        expect(sendState(base).note).toMatch(/from WedDesigner .*contact info/);
        expect(sendState({ ...base, configured: false })).toMatchObject({ canSend: false, note: expect.stringMatching(/own email/) });
        expect(sendState({ ...base, blocked: "RSVPs have closed, so reminders are off." }).note).toMatch(/closed/);
        expect(sendState({ ...base, due: 0 })).toMatchObject({ canSend: false, note: expect.stringMatching(/last 3 days/) });
    });
});
