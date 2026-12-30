// The pages of a published wedding site. Home is always there; every other
// page shows only when the couple turned that section on and filled it in.

import type { PublicWedding } from "@/lib/publicWedding";

export const SITE_PAGES = [
    { id: "story", label: "Our story" },
    { id: "schedule", label: "Schedule" },
    { id: "party", label: "Wedding party" },
    { id: "travel", label: "Travel" },
    { id: "registry", label: "Registry" },
    { id: "rsvp", label: "RSVP" },
    { id: "faqs", label: "FAQs" },
] as const;

export type SitePageId = "home" | (typeof SITE_PAGES)[number]["id"];

const hasContent: Record<Exclude<SitePageId, "home">, (w: PublicWedding) => boolean> = {
    story: (w) => w.story.length > 0,
    schedule: (w) => w.events.length > 0,
    party: (w) => !!w.weddingParty && [...w.weddingParty.bride, ...w.weddingParty.groom].some((m) => m.name.trim()),
    travel: (w) => !!w.travel && w.travel.venues.length + w.travel.hotels.length > 0,
    registry: (w) => w.registries.length > 0 || w.registryItems.length > 0,
    rsvp: (w) => w.rsvp.enabled,
    faqs: (w) => w.faqs.length > 0 || w.contacts.length > 0,
};

/** The pages this wedding's site has, in menu order (Home not included). */
export function sitePages(w: PublicWedding): { id: Exclude<SitePageId, "home">; label: string }[] {
    return SITE_PAGES.filter((p) => hasContent[p.id](w)).map((p) => ({ id: p.id, label: p.label }));
}

/** The page a URL segment names, or null when the site has no such page. */
export function resolveSitePage(w: PublicWedding, segments: string[] | undefined): SitePageId | null {
    if (!segments || segments.length === 0) return "home";
    if (segments.length > 1) return null;
    const id = segments[0].toLowerCase();
    return sitePages(w).find((p) => p.id === id)?.id ?? null;
}

export const sitePath = (slug: string, page: SitePageId = "home") =>
    `/site/${encodeURIComponent(slug)}${page === "home" ? "" : `/${page}`}`;
