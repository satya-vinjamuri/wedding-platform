import { afterEach, describe, expect, it, vi } from "vitest";
import { searchWeddings } from "@/lib/weddingCode";

// The website's name search asks the backend (via /api/codes/search), which
// does the matching (backend/lib/codes.js) for the site and the app alike.
describe("searchWeddings", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("sends the names and month and returns the list", async () => {
        const body = { results: [{ code: "priya-and-arjun", coupleName: "Priya Shah & Arjun Rao", weddingDate: "2027-06-12", location: "Napa" }], tooBroad: false };
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);
        const r = await searchWeddings({ bride: "Priya", groom: "", year: "2027", month: "06" });
        expect(r).toEqual(body);
        const url = new URL(fetchMock.mock.calls[0][0], "http://x");
        expect(url.pathname).toBe("/api/codes/search");
        expect(Object.fromEntries(url.searchParams)).toEqual({ bride: "Priya", groom: "", year: "2027", month: "06" });
    });

    it("throws when the backend can't answer, so the page can fall back", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
        await expect(searchWeddings({ bride: "a", groom: "b", year: "2027", month: "06" })).rejects.toThrow();
    });
});
