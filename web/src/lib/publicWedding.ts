import { createHash } from "crypto";
import { BACKEND_BASE_URL } from "@/lib/backendApi";
import type { EventDetails, PlaceDetails, RegistryItem } from "@/types/FormState";
import { placeFor } from "@/lib/travelPlaces";

// Server-side only: loading a wedding for its public site, and deciding what
// guests may see.
//
// Firestore's rules don't let signed-out visitors read weddings, so the site
// loads them through the backend API (firebase-admin), the same way the
// mobile app does. Nothing here is sent to the browser except publicWedding().
export async function getWeddingBySlug(slug: string): Promise<Record<string, unknown> | null> {
    const res = await fetch(`${BACKEND_BASE_URL}/api/wedding/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Wedding lookup failed: HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
}

// Published sites are public. Sites published before the isPublished flag
// existed only have formCompleted / isSubmitted. Same rule as the RSVP API.
export function isLive(data: Record<string, unknown>): boolean {
    if (typeof data.isPublished === "boolean") return data.isPublished;
    return !!(data.formCompleted || data.isSubmitted);
}

// A guest who unlocked a password-protected site carries this in a cookie.
// It changes when the couple changes the password.
export const siteAccessCookie = (slug: string) => `wd_site_${slug.replace(/[^a-z0-9-]/gi, "")}`;
export const siteAccessToken = (slug: string, password: string) =>
    createHash("sha256").update(`weddesigner-site:${slug}:${password}`).digest("hex");

type Member = { name: string; role: string; relation: string; imageUrl?: string | null };

export type PublicWedding = {
    slug: string;
    /** The wedding's fixed id. RSVPs use it, so they survive a change of code. */
    id: string;
    brideName: string;
    groomName: string;
    weddingDate: string;
    weddingLocation: string;
    photoUrl: string;
    showCountdown: boolean;
    theme: { selectedColor: string; selectedFontColor: string; selectedFont: "Serif" | "Sans" | "Script" };
    rsvp: { enabled: boolean; deadline: string };
    story: { title: string; paragraph: string; imageUrl: string }[];
    weddingParty: { bride: Member[]; groom: Member[] } | null;
    events: EventDetails[];
    travel: { venues: TravelItem[]; hotels: TravelItem[] } | null;
    registries: { label: string; url: string }[];
    registryItems: RegistryItem[];
    faqs: { question: string; answer: string; customQuestion: string }[];
    contacts: { name: string; phone: string; email: string }[];
};

// A venue or hotel: the couple's text, and the exact place when they picked one.
export type TravelItem = { text: string; place: PlaceDetails | null };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const filled = (v: unknown) => typeof v === "string" && v.trim().length > 0;

const travelItems = (entries: unknown, places: unknown): TravelItem[] =>
    list<string>(entries)
        .filter(filled)
        .map((text) => ({ text, place: placeFor(text, list<PlaceDetails | null>(places).filter(isPlace)) }));
const isPlace = (p: unknown): p is PlaceDetails =>
    !!p && typeof p === "object" && typeof (p as PlaceDetails).name === "string" && typeof (p as PlaceDetails).placeId === "string";

// Only what the site shows, and only for sections the couple switched on.
// Passwords, admin settings and the rest of the document never leave the server.
export function publicWedding(slug: string, d: Record<string, unknown>): PublicWedding {
    const party = (d.weddingParty || {}) as { bride?: Member[]; groom?: Member[] };
    const member = (m: Member) => ({ name: str(m.name), role: str(m.role), relation: str(m.relation), imageUrl: str(m.imageUrl) || null });
    const font = str(d.selectedFont);

    return {
        slug,
        id: str(d.id),
        brideName: str(d.brideName),
        groomName: str(d.groomName),
        weddingDate: str(d.weddingDate),
        weddingLocation: str(d.weddingLocation),
        photoUrl: d.enableSaveDate === false ? "" : str(d.saveTheDateImageUrl),
        showCountdown: d.enableCountdown !== false,
        theme: {
            selectedColor: str(d.selectedColor),
            selectedFontColor: str(d.selectedFontColor),
            selectedFont: font === "Sans" || font === "Script" ? font : "Serif",
        },
        rsvp: { enabled: d.enableRSVP !== false, deadline: str(d.rsvpDeadline) },
        story: d.enableStory
            ? list<Record<string, unknown>>(d.storySections)
                  .map((s) => ({ title: str(s.title), paragraph: str(s.paragraph), imageUrl: str(s.imageUrl) }))
                  .filter((s) => filled(s.title) || filled(s.paragraph))
            : [],
        weddingParty: d.enableWeddingParty
            ? { bride: list<Member>(party.bride).map(member), groom: list<Member>(party.groom).map(member) }
            : null,
        events: d.enableItinerary === false ? [] : list<EventDetails>(d.weddingEvents).filter((e) => e && filled(e.name)),
        travel: d.enableTravel
            ? { venues: travelItems(d.venueDetails, d.venuePlaces), hotels: travelItems(d.hotelDetails, d.hotelPlaces) }
            : null,
        registries: d.enableRegistry
            ? list<{ label: string; url: string }>(d.registries).filter((r) => filled(r?.url)).map((r) => ({ label: str(r.label), url: str(r.url) }))
            : [],
        registryItems: d.enableRegistry
            ? list<Record<string, unknown>>(d.registryItems)
                  // A gift needs a store link; a fund can rely on card gifts instead.
                  .filter((i) => i && filled(i.id) && filled(i.title) && (i.kind === "fund" || filled(i.url)))
                  .map((i) => ({
                      id: str(i.id),
                      kind: i.kind === "fund" ? ("fund" as const) : ("item" as const),
                      title: str(i.title),
                      store: str(i.store),
                      url: str(i.url),
                      imageUrl: str(i.imageUrl),
                      price: typeof i.price === "number" && Number.isFinite(i.price) ? i.price : null,
                      quantity: typeof i.quantity === "number" && i.quantity > 0 ? Math.floor(i.quantity) : 1,
                      note: str(i.note),
                      fundFor: str(i.fundFor),
                      asin: str(i.asin),
                      priceCheckedAt: str(i.priceCheckedAt),
                  }))
            : [],
        faqs: d.enableSettings === false
            ? []
            : list<Record<string, unknown>>(d.faqs)
                  .map((f) => ({ question: str(f.question), answer: str(f.answer), customQuestion: str(f.customQuestion) }))
                  .filter((f) => filled(f.answer)),
        contacts: d.enableSettings === false
            ? []
            : list<Record<string, unknown>>(d.contactInfo)
                  .map((c) => ({ name: str(c.name), phone: str(c.phone), email: str(c.email) }))
                  .filter((c) => filled(c.name) && (filled(c.phone) || filled(c.email))),
    };
}
