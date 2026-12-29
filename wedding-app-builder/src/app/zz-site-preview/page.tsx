import WeddingSite from "@/components/website/WeddingSite";
import { siteTheme } from "@/lib/theme";
import type { PublicWedding } from "@/lib/publicWedding";

const img = (seed: string) => `https://picsum.photos/seed/${seed}/1200/800`;

export default async function P({ searchParams }: { searchParams: Promise<{ dark?: string }> }) {
    const { dark } = await searchParams;
    const theme = siteTheme(dark ? { selectedColor: "#3C314D", selectedFontColor: "#FFD23F", selectedFont: "Script" } : { selectedColor: "", selectedFontColor: "", selectedFont: "Serif" });
    const w: PublicWedding = {
        slug: "demo", brideName: "Priya Sharma", groomName: "Arjun Patel", weddingDate: "2027-06-12", weddingLocation: "Napa Valley, CA",
        photoUrl: img("couple"), showCountdown: true, theme: { selectedColor: "", selectedFontColor: "", selectedFont: "Serif" },
        rsvp: { enabled: true, deadline: "2027-05-01" },
        story: [{ title: "How we met", paragraph: "A rainy Tuesday, one umbrella, two strangers.", imageUrl: img("met") }, { title: "The proposal", paragraph: "On a hike above Big Sur, at sunset.", imageUrl: "" }],
        weddingParty: { bride: [{ name: "Maya Cohen", role: "Maid of Honor", relation: "Best friend", imageUrl: null }, { name: "Asha Sharma", role: "Mother of the Bride", relation: "", imageUrl: null }], groom: [{ name: "Dev Patel", role: "Best Man", relation: "Brother", imageUrl: null }] },
        events: [
            { id: "e1", name: "Ceremony", date: "2027-06-12", startTime: "16:30", endTime: "17:30", location: "Meadowood, 900 Meadowood Ln, St Helena", dressCode: "Black tie" },
            { id: "e2", name: "Reception", date: "2027-06-12", startTime: "18:00", endTime: "23:00", location: "Meadowood Lawn", dressCode: "" },
            { id: "e0", name: "Welcome drinks", date: "2027-06-11", startTime: "19:00", endTime: "", location: "", dressCode: "Cocktail" },
        ],
        travel: { venues: ["Meadowood Napa Valley\n900 Meadowood Ln, St Helena, CA\nFree valet parking."], hotels: ["Silverado Resort\nUse code SHARMAPATEL, book by May 1.\nhttps://www.silveradoresort.com/rooms"] },
        registries: [{ label: "Zola", url: "https://www.zola.com/registry/priyaarjun" }, { label: "Honeymoon fund", url: "honeyfund.com/site/pa" }],
        faqs: [{ question: "Can I bring a plus one?", answer: "Your invitation lists everyone invited.", customQuestion: "" }, { question: "custom", answer: "Yes, there's parking.", customQuestion: "Is there parking?" }],
        contacts: [{ name: "Maya Cohen", phone: "415-555-0101", email: "maya@example.com" }],
    };
    return <WeddingSite wedding={w} theme={theme} />;
}
