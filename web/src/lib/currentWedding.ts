// Which wedding the dashboard is editing.
//
// A wedding's id is the uid of the account that made it. Its couple can add
// other accounts as creators/admins (role "couple" in
// weddingApps/{id}/members, see docs/ROLES_AND_CHATS.md); they edit it too.
// So the dashboard edits the signed-in account's own wedding unless they
// picked another one they're a creator of. Saving, photo uploads, the code
// check and the guest-list API (through authedFetch) all read it from here.

import { auth } from "@/lib/firebaseConfig";

export type EditableWedding = {
    weddingId: string;
    isOwner: boolean;
    coupleName: string;
    websiteSlug: string;
    weddingDate: string;
};

let current: string | null = null;

const storageKey = (uid: string) => `wd_editing_wedding_${uid}`;

/** The wedding being edited: the one picked, else the account's own. */
export function currentWeddingId(): string | null {
    return current ?? auth.currentUser?.uid ?? null;
}

/** Switches the wedding being edited, and remembers it on this device. */
export function setCurrentWeddingId(weddingId: string) {
    current = weddingId;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
        if (weddingId === uid) localStorage.removeItem(storageKey(uid));
        else localStorage.setItem(storageKey(uid), weddingId);
    } catch {
        // Private browsing: just don't remember it.
    }
}

/** Forgets the choice (signing out). */
export function clearCurrentWedding() {
    current = null;
}

/**
 * Where the dashboard opens: the wedding picked last time on this device if
 * the account can still edit it, else their own wedding if they've started
 * one, else the first wedding they're a creator of, else their own (new).
 */
export function startingWeddingId(uid: string, editable: EditableWedding[], hasOwnWedding: boolean): string {
    let remembered: string | null = null;
    try {
        remembered = localStorage.getItem(storageKey(uid));
    } catch {
        remembered = null;
    }
    if (remembered && editable.some((w) => w.weddingId === remembered)) return remembered;
    if (hasOwnWedding) return uid;
    return editable.find((w) => !w.isOwner)?.weddingId ?? uid;
}
