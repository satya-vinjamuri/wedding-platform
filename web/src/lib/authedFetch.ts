import { auth } from "@/lib/firebaseConfig";
import { currentWeddingId } from "@/lib/currentWedding";

// fetch() for the couple's own API calls (guest list, RSVP summary). Sends the
// signed-in user's Firebase ID token so the backend can check that the
// caller may change the wedding, and names the wedding being edited when it
// isn't their own (a wedding they're a creator/admin of).
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
    const user = auth.currentUser;
    if (!user) throw new Error("Not signed in");

    const token = await user.getIdToken();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    const weddingId = currentWeddingId();
    if (weddingId && weddingId !== user.uid) headers.set("X-Wedding-Id", weddingId);
    return fetch(input, { ...init, headers });
}
