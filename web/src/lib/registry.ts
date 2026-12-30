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

// ── Gift ideas ─────────────────────────────────────────────────────────────
// A starting list couples can search. Each idea opens real searches at the
// big stores; the couple picks the exact product and pastes its link back.

export type GiftIdea = { title: string; category: string; typical: string };

export const GIFT_IDEAS: GiftIdea[] = [
    { title: "Stand mixer", category: "Kitchen", typical: "$300–$500" },
    { title: "Dutch oven", category: "Kitchen", typical: "$80–$400" },
    { title: "Chef's knife", category: "Kitchen", typical: "$50–$200" },
    { title: "Knife block set", category: "Kitchen", typical: "$150–$500" },
    { title: "Nonstick cookware set", category: "Kitchen", typical: "$150–$400" },
    { title: "Stainless steel cookware set", category: "Kitchen", typical: "$200–$700" },
    { title: "Cast iron skillet", category: "Kitchen", typical: "$25–$80" },
    { title: "Food processor", category: "Kitchen", typical: "$100–$300" },
    { title: "High-speed blender", category: "Kitchen", typical: "$100–$500" },
    { title: "Espresso machine", category: "Kitchen", typical: "$150–$800" },
    { title: "Coffee grinder", category: "Kitchen", typical: "$40–$200" },
    { title: "Air fryer", category: "Kitchen", typical: "$80–$200" },
    { title: "Rice cooker", category: "Kitchen", typical: "$40–$200" },
    { title: "Wooden cutting board", category: "Kitchen", typical: "$40–$150" },
    { title: "Baking sheet set", category: "Kitchen", typical: "$30–$80" },
    { title: "Dinner plates", category: "Dining", typical: "$10–$40 each" },
    { title: "Flatware set", category: "Dining", typical: "$80–$300" },
    { title: "Wine glasses", category: "Dining", typical: "$10–$30 each" },
    { title: "Serving platter", category: "Dining", typical: "$30–$120" },
    { title: "Linen tablecloth", category: "Dining", typical: "$40–$120" },
    { title: "Cocktail shaker set", category: "Dining", typical: "$30–$100" },
    { title: "Bath towel set", category: "Bed & bath", typical: "$60–$200" },
    { title: "Sheet set", category: "Bed & bath", typical: "$80–$300" },
    { title: "Duvet cover", category: "Bed & bath", typical: "$80–$300" },
    { title: "Down comforter", category: "Bed & bath", typical: "$150–$400" },
    { title: "Pillows", category: "Bed & bath", typical: "$40–$150" },
    { title: "Robes", category: "Bed & bath", typical: "$50–$150" },
    { title: "Robot vacuum", category: "Home", typical: "$200–$700" },
    { title: "Throw blanket", category: "Home", typical: "$40–$150" },
    { title: "Picture frames", category: "Home", typical: "$20–$80" },
    { title: "Area rug", category: "Home", typical: "$150–$600" },
    { title: "Table lamp", category: "Home", typical: "$50–$200" },
    { title: "Smart speaker", category: "Home", typical: "$50–$300" },
    { title: "Luggage set", category: "Travel & outdoors", typical: "$200–$600" },
    { title: "Camping tent", category: "Travel & outdoors", typical: "$150–$400" },
    { title: "Grill", category: "Travel & outdoors", typical: "$200–$800" },
    { title: "Picnic set", category: "Travel & outdoors", typical: "$50–$150" },
    { title: "Cooking class", category: "Experiences", typical: "$100–$300" },
    { title: "Wine tasting", category: "Experiences", typical: "$80–$250" },
    { title: "Spa day", category: "Experiences", typical: "$150–$400" },
];

export const IDEA_CATEGORIES = Array.from(new Set(GIFT_IDEAS.map((i) => i.category)));

export const STORE_SEARCHES: { name: string; url: (q: string) => string }[] = [
    { name: "Amazon", url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}` },
    { name: "Target", url: (q) => `https://www.target.com/s?searchTerm=${encodeURIComponent(q)}` },
    { name: "Crate & Barrel", url: (q) => `https://www.crateandbarrel.com/search?query=${encodeURIComponent(q)}` },
    { name: "Williams Sonoma", url: (q) => `https://www.williams-sonoma.com/search/results.html?words=${encodeURIComponent(q)}` },
    { name: "Etsy", url: (q) => `https://www.etsy.com/search?q=${encodeURIComponent(q)}` },
];

export const FUND_IDEAS = ["Honeymoon fund", "New home fund", "Date nights", "Charity donation"];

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
