import { beforeEach, describe, expect, it, vi } from "vitest";

// The dashboard's "which wedding am I editing" choice, with Firebase auth and
// localStorage replaced.
const auth = vi.hoisted(() => ({ currentUser: null as { uid: string } | null }));
vi.mock("@/lib/firebaseConfig", () => ({ auth }));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
});

import { clearCurrentWedding, currentWeddingId, setCurrentWeddingId, startingWeddingId } from "@/lib/currentWedding";

const w = (weddingId: string, isOwner = false) => ({ weddingId, isOwner, coupleName: "", websiteSlug: "", weddingDate: "" });

beforeEach(() => {
    store.clear();
    clearCurrentWedding();
    auth.currentUser = { uid: "me" };
});

describe("currentWedding", () => {
    it("edits your own wedding unless you picked another", () => {
        expect(currentWeddingId()).toBe("me");
        setCurrentWeddingId("theirs");
        expect(currentWeddingId()).toBe("theirs");
        clearCurrentWedding();
        expect(currentWeddingId()).toBe("me");
        auth.currentUser = null;
        expect(currentWeddingId()).toBeNull();
    });
    it("remembers another wedding on this device, but not your own", () => {
        setCurrentWeddingId("theirs");
        expect(startingWeddingId("me", [w("me", true), w("theirs")], true)).toBe("theirs");
        setCurrentWeddingId("me");
        expect(store.size).toBe(0);
    });
    it("forgets a remembered wedding you can no longer edit", () => {
        store.set("wd_editing_wedding_me", "gone");
        expect(startingWeddingId("me", [w("me", true)], true)).toBe("me");
    });
    it("with no wedding of your own, opens the first you help with", () => {
        expect(startingWeddingId("me", [w("a"), w("b")], false)).toBe("a");
        expect(startingWeddingId("me", [], false)).toBe("me");
    });
});
