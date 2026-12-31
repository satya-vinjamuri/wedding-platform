import type { RegistryItem } from "@/types/FormState";

// Shared by the couple's registry editor and the guests' registry page.

export const withScheme = (url: string) => (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);

export const isUrl = (url: string) => {
    try {
        const u = new URL(withScheme(url));
        return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
    } catch {
        return false;
    }
};

export const hostOf = (url: string) => {
    try {
        return new URL(withScheme(url)).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
};

// Registries people keep elsewhere, so a pasted link gets a name by itself.
const KNOWN_REGISTRIES: [string, string][] = [
    ["amazon.", "Amazon"],
    ["target.com", "Target"],
    ["crateandbarrel.com", "Crate & Barrel"],
    ["williams-sonoma.com", "Williams Sonoma"],
    ["potterybarn.com", "Pottery Barn"],
    ["westelm.com", "West Elm"],
    ["zola.com", "Zola"],
    ["theknot.com", "The Knot"],
    ["honeyfund.com", "Honeyfund"],
    ["myregistry.com", "MyRegistry"],
    ["babylist.com", "Babylist"],
    ["walmart.com", "Walmart"],
    ["macys.com", "Macy's"],
    ["kohls.com", "Kohl's"],
    ["bedbathandbeyond.com", "Bed Bath & Beyond"],
    ["etsy.com", "Etsy"],
    ["rei.com", "REI"],
    ["wayfair.com", "Wayfair"],
    ["anthropologie.com", "Anthropologie"],
    ["surlatable.com", "Sur La Table"],
    ["venmo.com", "Venmo"],
    ["paypal.", "PayPal"],
];

export function registryName(url: string): string {
    const host = hostOf(url).toLowerCase();
    const known = KNOWN_REGISTRIES.find(([domain]) => host.includes(domain));
    if (known) return known[1];
    const main = host.split(".").slice(-2, -1)[0] || host;
    return main.charAt(0).toUpperCase() + main.slice(1);
}

export const formatPrice = (price: number | null | undefined) =>
    price == null || !Number.isFinite(price)
        ? ""
        : price.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: price % 1 ? 2 : 0 });

export const newItemId = () =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
        : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);

export const emptyItem = (kind: RegistryItem["kind"] = "item"): RegistryItem => ({
    id: newItemId(),
    kind,
    title: "",
    store: "",
    url: "",
    imageUrl: "",
    price: null,
    quantity: 1,
    note: "",
});

/** How many more of a gift are wanted (Infinity for funds). */
export const stillWanted = (item: RegistryItem, bought: number) =>
    item.kind === "fund" ? Infinity : Math.max(0, Math.max(1, item.quantity || 1) - bought);

// ── Funds ──────────────────────────────────────────────────────────────────

export type FundPurpose = { id: string; label: string; title: string };

/** What a fund is for. The icon on the site comes from this (see FundIcon). */
export const FUND_PURPOSES: FundPurpose[] = [
    { id: "honeymoon", label: "Honeymoon", title: "Honeymoon fund" },
    { id: "home", label: "A home", title: "New home fund" },
    { id: "date-nights", label: "Date nights", title: "Date night fund" },
    { id: "adventure", label: "Adventures", title: "Adventure fund" },
    { id: "family", label: "Future family", title: "Future family fund" },
    { id: "car", label: "A car", title: "Car fund" },
    { id: "education", label: "Education", title: "Education fund" },
    { id: "pets", label: "Pets", title: "Fur baby fund" },
    { id: "charity", label: "Charity", title: "Charity donation" },
    { id: "other", label: "Something else", title: "" },
];

export const fundPurpose = (id?: string) => FUND_PURPOSES.find((p) => p.id === id) || FUND_PURPOSES[FUND_PURPOSES.length - 1];

// Words that say what a fund is for, checked in this order (so "honeymoon
// house" is a honeymoon, not a home).
const PURPOSE_WORDS: [string, RegExp][] = [
    ["honeymoon", /\b(honeymoons?|travel(s|ing|ling)?|trips?|flights?|vacations?|getaways?|holidays?|cruises?|airfare|beach|safari|resorts?)\b/i],
    ["charity", /\b(charity|charities|donat(e|es|ed|ion|ions|ing)|nonprofits?|non-profits?|causes?|foundations?)\b/i],
    ["family", /\b(baby|babies|kids?|child|children|nursery|family|ivf|adoption)\b/i],
    ["pets", /\b(pets?|dogs?|puppy|puppies|cats?|kittens?|fur ?bab(y|ies))\b/i],
    ["home", /\b(homes?|house|apartment|condo|mortgage|down ?payment|furniture|renovat(e|ion|ions|ing)|remodel(ing)?|garden|backyard|kitchen)\b/i],
    ["car", /\b(cars?|vehicles?|trucks?|bikes?|motorcycles?|ev)\b/i],
    ["education", /\b(school|tuition|degrees?|education|college|student loans?|grad school|courses?|classes)\b/i],
    ["date-nights", /\b(date nights?|dinners?|restaurants?|concerts?|theat(re|er)s?|spa|wine)\b/i],
    ["adventure", /\b(adventures?|hik(e|es|ing)|camping|ski|skiing|scuba|diving|climb(ing)?|experiences?)\b/i],
];

/** What a fund's name and note suggest it's for ("other" if nothing fits). */
export function guessFundPurpose(text: string): string {
    for (const [id, words] of PURPOSE_WORDS) if (words.test(text || "")) return id;
    return "other";
}

/**
 * What a fund is for: the purpose the couple picked, or, for a fund made
 * before purposes existed or marked "Something else", a guess from its name
 * and note. Only the icon and label use this; the saved purpose is unchanged.
 */
export const purposeOf = (item: Pick<RegistryItem, "fundFor" | "title" | "note">) =>
    item.fundFor && item.fundFor !== "other" ? item.fundFor : guessFundPurpose(`${item.title || ""} ${item.note || ""}`);

export const GIFT_AMOUNTS = [25, 50, 100, 250];

/** Card fee a guest can add so the couple gets the full gift (Stripe US cards: 2.9% + 30¢). */
export const feeToCover = (amount: number) => Math.round(((amount + 0.3) / (1 - 0.029) - amount) * 100) / 100;

// ── Gift suggestions ───────────────────────────────────────────────────────

export type Suggestion = { id?: string; asin?: string; title: string; imageUrl: string; price: number | null; store: string; url: string; checkedAt?: string };

// ── Amazon ─────────────────────────────────────────────────────────────────

export type AmazonResult = { asin: string; title: string; imageUrl: string; price: number | null; store: string; url: string };

/** A link that pays WedDesigner's Amazon Associates commission. */
export const isAmazonAssociateLink = (url: string) => {
    try {
        const u = new URL(url);
        return /(^|\.)amazon\./i.test(u.hostname) && u.searchParams.has("tag");
    } catch {
        return false;
    }
};

/**
 * The price guests may see. Amazon's rules only allow showing a price read
 * from Amazon for 24 hours, so older Amazon prices are left out.
 */
export const shownPrice = (item: RegistryItem, now = Date.now()) => {
    if (item.price == null) return null;
    if (!item.asin) return item.price;
    const checked = Date.parse(item.priceCheckedAt || "");
    return Number.isFinite(checked) && now - checked < 24 * 60 * 60 * 1000 ? item.price : null;
};
