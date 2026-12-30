// The dashboard's calls to the people API (backend/routes/members.js) for
// creators/admins: the accounts that can edit a wedding with its couple.

import { authedFetch } from "@/lib/authedFetch";
import type { EditableWedding } from "@/lib/currentWedding";

export type Creator = { uid: string; displayName: string; email: string; isOwner: boolean };
export type CreatorInvite = { code: string; name: string; expiresAt: number };

async function call<T>(path: string, body?: unknown): Promise<T> {
    const res = await authedFetch(`/api/members/${path}`, body === undefined
        ? {}
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data as T;
}

type Membership = EditableWedding & { role: string };

/** The weddings this account can edit: its own and any it's a creator of. */
export async function loadEditableWeddings(): Promise<{ weddings: EditableWedding[]; hasOwnWedding: boolean }> {
    const data = await call<{ weddings: Membership[]; hasOwnWedding: boolean }>("me");
    const weddings = (data.weddings || [])
        .filter((w) => w.role === "couple")
        .map(({ weddingId, isOwner, coupleName, websiteSlug, weddingDate }) => ({ weddingId, isOwner, coupleName, websiteSlug, weddingDate }));
    return { weddings, hasOwnWedding: !!data.hasOwnWedding };
}

/** Accepts an invitation code. Returns the wedding when it makes them a creator. */
export async function joinWithCode(code: string): Promise<Membership> {
    const data = await call<{ wedding: Membership }>("join", { code });
    return data.wedding;
}

/** The wedding's creators/admins, and creator invitations not yet used. */
export async function loadCreators(weddingId: string): Promise<{ creators: Creator[]; invites: CreatorInvite[] }> {
    const data = await call<{
        members: (Creator & { role: string })[];
        invites: (CreatorInvite & { role: string })[];
    }>(`${encodeURIComponent(weddingId)}/people`);
    return {
        creators: data.members
            .filter((m) => m.role === "couple")
            .map(({ uid, displayName, email }) => ({ uid, displayName, email, isOwner: uid === weddingId }))
            .sort((a, b) => Number(b.isOwner) - Number(a.isOwner)),
        invites: data.invites.filter((i) => i.role === "couple").map(({ code, name, expiresAt }) => ({ code, name, expiresAt })),
    };
}

/** Makes a single-use code that adds someone as a creator/admin. */
export async function inviteCreator(weddingId: string, name: string): Promise<CreatorInvite> {
    const data = await call<{ invite: CreatorInvite }>(`${encodeURIComponent(weddingId)}/invites`, { role: "couple", name });
    return data.invite;
}

export const cancelInvite = (weddingId: string, code: string) =>
    call(`${encodeURIComponent(weddingId)}/invites/${encodeURIComponent(code)}/revoke`, {});

export const removeCreator = (weddingId: string, uid: string) =>
    call(`${encodeURIComponent(weddingId)}/members/${encodeURIComponent(uid)}/remove`, {});

/** "ABCDEFGH" -> "ABCD-EFGH", the way the app shows codes. */
export const formatCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);
