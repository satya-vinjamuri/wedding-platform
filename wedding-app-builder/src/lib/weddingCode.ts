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
