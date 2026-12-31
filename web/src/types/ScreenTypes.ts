import { FormState } from "@/types/FormState";
import { namedMembers } from "@/lib/weddingParty";

export type ScreenToggle = { label: string; field: keyof FormState; description: string };

// Sections every site has. Shown as "always included" on Getting Started.
export const requiredScreens: ScreenToggle[] = [
    { label: "RSVP", field: "enableRSVP", description: "Guests find their invitation and reply online." },
    { label: "Home page", field: "enableSaveDate", description: "Your names, date and a photo to welcome guests." },
    { label: "Schedule", field: "enableItinerary", description: "Every event, with times, places and dress code." },
    { label: "FAQs & contacts", field: "enableSettings", description: "Answers to the questions guests always ask." },
];

// Sections the couple can switch on.
export const screenToggles: ScreenToggle[] = [
    { label: "Our story", field: "enableStory", description: "How you met, told in a few short chapters." },
    { label: "Wedding party & family", field: "enableWeddingParty", description: "Introduce the people standing with you, and your family." },
    { label: "Registry", field: "enableRegistry", description: "Your registry links, or a registry right here." },
    { label: "Travel & stay", field: "enableTravel", description: "Venues, hotels and room blocks for out-of-town guests." },
];

export type StepGroup = "Your wedding" | "Guests" | "Look & publish";

export type SidebarItem = {
    label: string;
    key: string;
    group: StepGroup;
    condition?: boolean;
    /** Whether the couple has filled in enough for this step to count as done. */
    complete: boolean;
};

const hasText = (v?: string) => !!v && v.trim().length > 0;

export const getSidebarItems = (form: FormState): SidebarItem[] => [
    {
        label: "Getting started",
        key: "appInfo",
        group: "Your wedding" as const,
        complete: hasText(form.brideName) && hasText(form.groomName) && hasText(form.weddingDate) && hasText(form.websiteSlug),
    },
    {
        label: "Schedule",
        key: "schedule",
        group: "Your wedding" as const,
        condition: form.enableItinerary,
        complete: [...form.weddingEvents, ...form.brideEvents, ...form.groomEvents].length > 0,
    },
    {
        label: "Home page & story",
        key: "saveDate",
        group: "Your wedding" as const,
        condition: form.enableSaveDate,
        complete: !!form.saveTheDateImage || hasText(form.saveTheDateImageUrl),
    },
    {
        label: "Wedding party & family",
        key: "weddingParty",
        group: "Your wedding" as const,
        condition: form.enableWeddingParty,
        complete: namedMembers(form.weddingParty.bride).length + namedMembers(form.weddingParty.groom).length > 0,
    },
    {
        label: "Travel & stay",
        key: "travel",
        group: "Your wedding" as const,
        condition: form.enableTravel,
        complete: [...form.hotelDetails, ...form.venueDetails].some(hasText),
    },
    {
        label: "Registry",
        key: "registry",
        group: "Your wedding" as const,
        condition: form.enableRegistry,
        complete: (form.registries || []).length > 0 || (form.registryItems || []).length > 0,
    },
    {
        label: "FAQs & contacts",
        key: "settings",
        group: "Your wedding" as const,
        condition: form.enableSettings,
        complete: (form.faqs || []).length > 0 || (form.contactInfo || []).length > 0,
    },
    {
        label: "Guests & RSVPs",
        key: "guests",
        group: "Guests" as const,
        complete: false,
    },
    {
        label: "Theme",
        key: "themes",
        group: "Look & publish" as const,
        complete: hasText(form.selectedColor),
    },
    {
        label: "Preview & publish",
        key: "preview",
        group: "Look & publish" as const,
        complete: !!form.isPublished,
    },
].filter((item) => item.condition !== false);
