import { FormState } from "@/types/FormState";

// What stands between the couple and publishing. "required" blocks publishing;
// "recommended" is shown as a to-do but doesn't. Each issue names the
// dashboard step that fixes it.

export type PublishIssue = { message: string; step: string; level: "required" | "recommended" };

const filled = (v?: string) => !!v && v.trim().length > 0;

export function getPublishIssues(form: FormState): PublishIssue[] {
    const issues: PublishIssue[] = [];
    const need = (message: string, step: string) => issues.push({ message, step, level: "required" });
    const suggest = (message: string, step: string) => issues.push({ message, step, level: "recommended" });

    if (!filled(form.brideName) || !filled(form.groomName)) need("Add both of your names", "appInfo");
    if (!filled(form.weddingDate)) need("Add your wedding date", "appInfo");
    if (!filled(form.weddingLocation)) need("Add where the wedding is", "appInfo");

    const events = [...(form.weddingEvents || []), ...(form.brideEvents || []), ...(form.groomEvents || [])];
    if (events.length === 0) need("Add at least one event to your schedule", "schedule");

    if (form.enableSaveDate && !form.saveTheDateImage && !filled(form.saveTheDateImageUrl)) suggest("Add a welcome photo", "saveDate");

    if (form.enableStory && !(form.storySections || []).some((s) => filled(s.paragraph))) suggest("Write at least one chapter of your story", "saveDate");

    if (form.enableWeddingParty) {
        const named = [...form.weddingParty.bride, ...form.weddingParty.groom].some((m) => filled(m.name));
        if (!named) suggest("Add your wedding party", "weddingParty");
    }

    if (form.enableTravel && ![...(form.hotelDetails || []), ...(form.venueDetails || [])].some(filled)) suggest("Add venue or hotel details", "travel");

    if (form.enableRegistry && (form.registries || []).length === 0 && (form.registryItems || []).length === 0) suggest("Add a registry link or a gift", "registry");

    if (form.enableSettings && !(form.faqs || []).some((f) => filled(f.answer)) && (form.contactInfo || []).length === 0) {
        suggest("Answer a few FAQs or add a day-of contact", "settings");
    }

    if (form.enablePassword && !filled(form.appPassword)) need("Set the guest password, or turn it off", "settings");

    return issues;
}
