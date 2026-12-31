import { describe, expect, it } from "vitest";
import type { RegistryItem } from "@/types/FormState";
import { emptyItem, feeToCover, formatPrice, fundPurpose, guessFundPurpose, hostOf, isAmazonAssociateLink, isUrl, purposeOf, registryName, shownPrice, stillWanted, withScheme } from "@/lib/registry";

const item = (over: Partial<RegistryItem> = {}): RegistryItem => ({ ...emptyItem(), title: "Kettle", url: "https://example.com/k", ...over });

describe("links", () => {
    it("adds https:// when missing and checks it looks like a web address", () => {
        expect(withScheme(" amazon.com/x ")).toBe("https://amazon.com/x");
        expect(withScheme("http://a.com")).toBe("http://a.com");
        expect(isUrl("target.com/registry")).toBe(true);
        expect(isUrl("not a link")).toBe(false);
        expect(isUrl("localhost")).toBe(false);
        expect(hostOf("https://www.Zola.com/registry/x")).toBe("zola.com");
    });
    it("names known registries and guesses the rest from the domain", () => {
        expect(registryName("https://www.amazon.co.uk/wedding/x")).toBe("Amazon");
        expect(registryName("crateandbarrel.com/gift-registry/1")).toBe("Crate & Barrel");
        expect(registryName("https://shop.minted.com/r/1")).toBe("Minted");
    });
});

describe("prices and quantities", () => {
    it("formats dollars, with cents only when there are some", () => {
        expect(formatPrice(50)).toBe("$50");
        expect(formatPrice(1234.5)).toBe("$1,234.50");
        expect(formatPrice(null)).toBe("");
        expect(formatPrice(Number.NaN)).toBe("");
    });
    it("counts how many more of a gift are wanted; funds never run out", () => {
        expect(stillWanted(item({ quantity: 3 }), 1)).toBe(2);
        expect(stillWanted(item({ quantity: 1 }), 4)).toBe(0);
        expect(stillWanted(item({ quantity: 0 }), 0)).toBe(1);
        expect(stillWanted(item({ kind: "fund" }), 10)).toBe(Infinity);
    });
    it("works out the card fee so the couple gets the whole gift", () => {
        expect(feeToCover(100)).toBe(3.3);
        const total = 50 + feeToCover(50);
        expect(Math.round((total - total * 0.029 - 0.3) * 100) / 100).toBe(50);
    });
    it("falls back to 'Something else' for an unknown fund purpose", () => {
        expect(fundPurpose("honeymoon").title).toBe("Honeymoon fund");
        expect(fundPurpose("nope").id).toBe("other");
        expect(fundPurpose().id).toBe("other");
    });
});

describe("Amazon", () => {
    it("knows an Associates link by its tag", () => {
        expect(isAmazonAssociateLink("https://www.amazon.com/dp/B0?tag=wd-20")).toBe(true);
        expect(isAmazonAssociateLink("https://www.amazon.com/dp/B0")).toBe(false);
        expect(isAmazonAssociateLink("https://notamazon.example/dp?tag=x")).toBe(false);
        expect(isAmazonAssociateLink("garbage")).toBe(false);
    });
    it("shows an Amazon price for 24 hours only; other prices always", () => {
        const now = Date.parse("2027-01-02T12:00:00Z");
        expect(shownPrice(item({ price: 20 }), now)).toBe(20);
        expect(shownPrice(item({ price: 20, asin: "B0", priceCheckedAt: "2027-01-02T00:00:00Z" }), now)).toBe(20);
        expect(shownPrice(item({ price: 20, asin: "B0", priceCheckedAt: "2027-01-01T11:00:00Z" }), now)).toBeNull();
        expect(shownPrice(item({ price: 20, asin: "B0" }), now)).toBeNull();
        expect(shownPrice(item({ price: null }), now)).toBeNull();
    });
});

describe("new items", () => {
    it("start empty with a fresh id", () => {
        const a = emptyItem();
        const b = emptyItem("fund");
        expect(a.id).not.toBe(b.id);
        expect(a.id.length).toBeGreaterThan(8);
        expect(b.kind).toBe("fund");
        expect(a.quantity).toBe(1);
    });
});

describe("smart fund icons", () => {
    it("guesses what a fund is for from its name and note", () => {
        expect(guessFundPurpose("Bali trip")).toBe("honeymoon");
        expect(guessFundPurpose("Honeymoon house in Maui")).toBe("honeymoon"); // the first match wins
        expect(guessFundPurpose("Down payment on our first place")).toBe("home");
        expect(guessFundPurpose("Puppy fund")).toBe("pets");
        expect(guessFundPurpose("Donate to the animal shelter")).toBe("charity");
        expect(guessFundPurpose("Nursery for baby")).toBe("family");
        expect(guessFundPurpose("Our first car")).toBe("car");
        expect(guessFundPurpose("Grad school")).toBe("education");
        expect(guessFundPurpose("Date night dinners")).toBe("date-nights");
        expect(guessFundPurpose("Ski weekend")).toBe("adventure");
        expect(guessFundPurpose("Cash fund")).toBe("other");
        // Whole words only: "carpet" isn't a car, "Spanish" isn't a spa, "skin" isn't skiing.
        expect(guessFundPurpose("New carpet")).toBe("other");
        expect(guessFundPurpose("Spanish lessons")).toBe("other");
        expect(guessFundPurpose("Skin care")).toBe("other");
    });

    it("keeps the couple's chosen purpose and only guesses for none or Something else", () => {
        expect(purposeOf({ fundFor: "home", title: "Bali trip", note: "" })).toBe("home");
        expect(purposeOf({ fundFor: "other", title: "Bali trip", note: "" })).toBe("honeymoon");
        expect(purposeOf({ fundFor: undefined, title: "Fund", note: "for our puppy" })).toBe("pets");
        expect(purposeOf({ fundFor: "", title: "Cash fund", note: "" })).toBe("other");
    });
});
