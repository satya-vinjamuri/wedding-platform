import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "@/lib/firebaseConfig";

// A wedding code (websiteSlug) is how guests, the public site and the RSVP
// API find a wedding, so two weddings must never share one.
export async function isWeddingCodeTaken(code: string, ownerUid: string): Promise<boolean> {
    const snapshot = await getDocs(query(
        collection(db, "weddingApps"),
        where("websiteSlug", "==", code),
        limit(2)
    ));
    return snapshot.docs.some((d) => d.id !== ownerUid);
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
