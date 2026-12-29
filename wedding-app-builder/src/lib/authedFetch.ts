import { auth } from "@/lib/firebaseConfig";

// fetch() for the couple's own API calls (guest list, RSVP summary). Sends the
// signed-in user's Firebase ID token so the backend can check that the
// caller owns the wedding they are reading or changing.
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
    const user = auth.currentUser;
    if (!user) throw new Error("Not signed in");

    const token = await user.getIdToken();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers });
}
