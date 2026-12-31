// A wedding code (websiteSlug) is how guests, the public site, the app and the
// RSVP API find a wedding, so two weddings must never share one. The rules
// for wedding codes (and the app's 8-character invitation codes) live only in
// backend/lib/codes.js; the site and the app both ask the backend through
// /api/codes, so they accept the same codes.

/** What a typed code opens: a published wedding, an invitation code, or nothing (null). */
export async function resolveCode(typed: string): Promise<{ kind: "wedding" | "invite"; code: string; coupleName?: string } | null> {
    const res = await fetch(`/api/codes/${encodeURIComponent(typed)}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("Couldn't check that code");
    return res.json();
}

export type WeddingSearchResult = { code: string; coupleName: string; weddingDate: string; location: string };

/**
 * Published weddings by the couple's names (partial, any case, either box)
 * and the wedding month. The matching is the backend's (backend/lib/codes.js),
 * the same the app uses; older name-based codes are found too.
 */
export async function searchWeddings(q: { bride: string; groom: string; year: string; month: string }): Promise<{ results: WeddingSearchResult[]; tooBroad: boolean }> {
    const res = await fetch(`/api/codes/search?${new URLSearchParams(q)}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Couldn't search");
    return res.json();
}

/**
 * Whether another wedding already has this code. ownerUid is the wedding
 * being edited, which may keep its own code (even an older name-based one).
 */
export async function isWeddingCodeTaken(code: string, ownerUid: string): Promise<boolean> {
    const res = await fetch("/api/codes/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, weddingId: ownerUid }),
    });
    if (!res.ok) throw new Error("Couldn't check the wedding code");
    const { available } = (await res.json()) as { available: boolean };
    return !available;
}

// ── Suggesting a code ──────────────────────────────────────────────────────

type CodeBasis = { brideName?: string; groomName?: string; weddingDate?: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WORDS_A = ["golden", "forever", "sweet", "moonlit", "blooming", "starry", "velvet", "rosy", "sunlit", "happy"];
const WORDS_B = ["vows", "petals", "promise", "toast", "bouquet", "garden", "dance", "rings", "lanterns", "confetti"];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Lower-case letters and digits only, accents removed: "Zoë" -> "zoe". */
const clean = (s?: string) =>
    (s || "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

const firstName = (full?: string) => clean((full || "").trim().split(/\s+/)[0]);

/** A pleasant code that doesn't depend on anything the couple entered. */
export function randomWeddingCode(): string {
    return `${pick(WORDS_A)}-${pick(WORDS_B)}-${10 + Math.floor(Math.random() * 90)}`;
}

/** Candidate codes, best first, from the couple's names and date. */
export function weddingCodeIdeas({ brideName, groomName, weddingDate }: CodeBasis): string[] {
    const a = firstName(brideName);
    const b = firstName(groomName);
    const [y, m, d] = (weddingDate || "").split("-");
    const yy = y?.length === 4 ? y.slice(2) : "";
    const mon = m ? MONTHS[Number(m) - 1] : undefined;
    const day = d ? String(Number(d)) : "";

    const ideas: string[] = [];
    if (a && b) {
        ideas.push(`${a}-and-${b}`);
        if (yy) ideas.push(`${a}-${b}-${yy}`);
        if (mon && yy) ideas.push(`${a}-${b}-${mon}${yy}`);
        ideas.push(`${b}-and-${a}`);
        if (yy) ideas.push(`${a}-and-${b}-20${yy}`);
    } else if (a || b) {
        const one = a || b;
        ideas.push(`${one}-wedding`);
        if (yy) ideas.push(`${one}-wedding-${yy}`);
        if (mon && yy) ideas.push(`${one}-${mon}${yy}`);
    } else if (mon && yy) {
        ideas.push(`wedding-${mon}${day}-${yy}`);
    }
    return [...new Set(ideas)];
}

/**
 * The next available suggestion after `current`. Tries the name/date ideas
 * first, then those ideas with a number, then random codes. Pass no ownerUid
 * to skip the availability check.
 */
export async function suggestWeddingCode(basis: CodeBasis, current: string, ownerUid?: string): Promise<string> {
    const ideas = weddingCodeIdeas(basis);
    const start = ideas.indexOf(current) + 1; // 0 when current isn't one of ours
    const candidates = [
        ...ideas.slice(start),
        ...ideas.slice(0, Math.max(0, start - 1)),
        ...ideas.slice(0, 2).map((i) => `${i}-${10 + Math.floor(Math.random() * 90)}`),
    ].filter((c) => c !== current);

    for (const code of candidates) {
        if (!ownerUid || !(await isWeddingCodeTaken(code, ownerUid))) return code;
    }
    for (let i = 0; i < 5; i++) {
        const code = randomWeddingCode();
        if (!ownerUid || !(await isWeddingCodeTaken(code, ownerUid))) return code;
    }
    return `${randomWeddingCode()}${Math.floor(Math.random() * 1000)}`;
}
