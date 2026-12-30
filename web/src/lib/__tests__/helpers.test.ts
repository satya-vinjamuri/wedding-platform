import { describe, expect, it } from "vitest";
import { contrast, DEFAULT_THEME, luminance, siteTheme } from "@/lib/theme";
import { alignPlaces, entryText, notesOf, placeFor } from "@/lib/travelPlaces";
import { initials, isFamilyRole, namedMembers, sideLabel, sortByRole } from "@/lib/weddingParty";
import { generateSlug } from "@/lib/generateSlug";
import { faqQuestion, CUSTOM_QUESTION_KEY } from "@/lib/faq";
import { generateEventNotification } from "@/lib/generateEventNotification";
import { randomWeddingCode, weddingCodeIdeas } from "@/lib/weddingCode";
import { mapsUrl, placeLabel } from "@/lib/googlePlaces";

describe("theme", () => {
    it("measures contrast like WCAG", () => {
        expect(luminance("#ffffff")).toBeCloseTo(1);
        expect(luminance("#000000")).toBeCloseTo(0);
        expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    });
    it("never publishes unreadable text", () => {
        expect(siteTheme({ selectedColor: "#ffffff", selectedFontColor: "#fefefe", selectedFont: "Sans" }).ink).toBe("#1f1a17");
        const dark = siteTheme({ selectedColor: "#101010", selectedFontColor: "#111111", selectedFont: "Serif" });
        expect([dark.ink, dark.dark]).toEqual(["#ffffff", true]);
        const def = siteTheme({ selectedColor: "", selectedFontColor: "", selectedFont: "Serif" });
        expect([def.bg, def.ink, def.dark]).toEqual([DEFAULT_THEME.bg, DEFAULT_THEME.ink, false]);
    });
});

describe("travel places", () => {
    const barn = { name: "The Barn", address: "1 Farm Rd", placeId: "p1", lat: 0, lng: 0 };
    it("a place belongs to an entry while the first line is its name", () => {
        expect(placeFor("The Barn\nnotes", [barn])).toEqual(barn);
        expect(placeFor("Renamed Barn\nnotes", [barn])).toBeNull();
        expect(alignPlaces(["x", " The Barn "], [null, barn])).toEqual([null, barn]);
    });
    it("writes name, address and notes, and reads the notes back", () => {
        const text = entryText(barn, "Park at the back");
        expect(text).toBe("The Barn\n1 Farm Rd\nPark at the back");
        expect(notesOf(text, barn)).toBe("Park at the back");
        expect(entryText({ ...barn, address: "The Barn" }, "  ")).toBe("The Barn");
    });
});

describe("wedding party", () => {
    it("sorts honour attendants first and knows family roles", () => {
        const sorted = sortByRole([{ role: "Bridesmaid" }, { role: "Unknown" }, { role: "Maid of Honor" }]).map((m) => m.role);
        expect(sorted).toEqual(["Maid of Honor", "Bridesmaid", "Unknown"]);
        expect(isFamilyRole("Mother of the Bride")).toBe(true);
        expect(isFamilyRole("Bridesmaid")).toBe(false);
    });
    it("hides blank cards, makes initials and side labels", () => {
        expect(namedMembers([{ name: "Mia" }, { name: "  " }])).toEqual([{ name: "Mia" }]);
        expect(namedMembers(undefined)).toEqual([]);
        expect(initials(" mia  rose  lee ")).toBe("MR");
        expect(sideLabel("bride", "Ann Lee")).toBe("Ann's side");
        expect(sideLabel("groom", "Ann", " ")).toBe("Groom's side");
    });
});

describe("codes and slugs", () => {
    it("suggests codes from names and date, without accents or repeats", () => {
        expect(weddingCodeIdeas({ brideName: "Zoë Lee", groomName: "Ben", weddingDate: "2027-06-12" })).toEqual([
            "zoe-and-ben",
            "zoe-ben-27",
            "zoe-ben-jun27",
            "ben-and-zoe",
            "zoe-and-ben-2027",
        ]);
        expect(weddingCodeIdeas({ groomName: "Ben" })).toEqual(["ben-wedding"]);
        expect(weddingCodeIdeas({ weddingDate: "2027-06-05" })).toEqual(["wedding-jun5-27"]);
        expect(weddingCodeIdeas({})).toEqual([]);
    });
    it("random codes are valid wedding codes", () => {
        for (let i = 0; i < 20; i++) expect(randomWeddingCode()).toMatch(/^[a-z]+-[a-z]+-\d{2}$/);
    });
    it("older name-based slugs", () => {
        expect(generateSlug(" Ann Lee ", "Ben  Cho", "2027-06-12")).toBe("ann-lee-ben-cho-2027-06");
    });
});

describe("small helpers", () => {
    it("shows a custom FAQ's own wording", () => {
        expect(faqQuestion({ question: CUSTOM_QUESTION_KEY, answer: "", customQuestion: "Kids?" })).toBe("Kids?");
        expect(faqQuestion({ question: "Parking?", answer: "" })).toBe("Parking?");
    });
    it("reminds guests the day before an event", () => {
        const n = generateEventNotification("e1", "Ceremony", new Date(2027, 5, 12), "4:00 PM");
        expect(n).toMatchObject({ id: "e1", date: "2027-06-11", relatedEventId: "e1", type: "WeddingEvents" });
        expect(n.message).toBe('Reminder: "Ceremony" is scheduled for June 12 at 4:00 PM.');
        expect(generateEventNotification("e2", "Party", new Date(2027, 0, 1)).message).toContain("at TBD");
    });
    it("map links point at the exact place when known", () => {
        const p = { name: "The Barn", address: "1 Farm Rd", placeId: "abc", lat: 0, lng: 0 };
        expect(placeLabel(p)).toBe("The Barn, 1 Farm Rd");
        expect(placeLabel({ ...p, address: "The Barn, 1 Farm Rd" })).toBe("The Barn, 1 Farm Rd");
        expect(mapsUrl("x", p)).toBe("https://www.google.com/maps/search/?api=1&query=The%20Barn%2C%201%20Farm%20Rd&query_place_id=abc");
        expect(mapsUrl("Town Hall")).toBe("https://www.google.com/maps/search/?api=1&query=Town%20Hall");
    });
});
