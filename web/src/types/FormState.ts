import type { RsvpSettings } from "@/lib/rsvpTypes";
export interface Notification {
    id: string;
    title: string;
    message: string;
    date: string;
    type: "WeddingEvents" | "RSVP" | "PlannerOrCoupleUpdates";
    relatedEventId?: string;
}



// A place picked from Google Places. `location` text stays alongside it, so
// everything that shows the text (site, app, RSVPs, calendar) keeps working.
export interface PlaceDetails {
    placeId: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
}

export interface EventDetails {
    id: string;
    name: string;
    date: string;
    startTime: string;
    endTime: string;
    location: string;
    /** Set when the location was picked from Google Places; null once the text is edited by hand. */
    place?: PlaceDetails | null;
    dressCode: string;
}

export interface StorySection {
    title: string;
    paragraph: string;
    image: File | null;
    imageUrl?: string;
}


export interface PartyMember {
    name: string;
    role: string;
    relation: string;
    image: File | null;
    imageUrl?: string | null;
}

export interface FormState {
    // Core Info
    brideName: string;
    groomName: string;
    weddingDate: string;
    weddingLocation: string;
    /** Set when "Where" was picked from Google Places. */
    weddingLocationPlace?: PlaceDetails | null;
    appName: string;

    // RSVP & Gallery
    enableRSVP: boolean;
    rsvpSheetUrl: string;
    enableGallery: boolean;
    galleryDriveUrl: string;

    // Save the Date
    enableSaveDate: boolean;
    saveTheDateImage: File | null;
    saveTheDateImageUrl?: string;

    // Story
    enableStory: boolean;
    storySections?: StorySection[];

    // Travel
    enableTravel: boolean;
    hotelDetails: string[];
    venueDetails: string[];
    /** Places picked for hotels and venues, matched to entries by name (see lib/travelPlaces.ts). */
    hotelPlaces?: (PlaceDetails | null)[];
    venuePlaces?: (PlaceDetails | null)[];


    // Settings
    enableSettings: boolean;
    faqs: { question: string; answer: string, customQuestion: string, }[];
    contactInfo: { name: string; phone: string; email: string }[];

    // Wedding Party
    enableWeddingParty: boolean;
    weddingParty: {
        bride: PartyMember[];
        groom: PartyMember[];
    };

    // Events
    enableItinerary: boolean;
    weddingEvents: EventDetails[];
    brideEvents: EventDetails[];
    groomEvents: EventDetails[];

    // Password Protection
    enablePassword: boolean;
    appPassword?: string;
    enableAdminPassword: boolean;
    adminAppPassword?: string;

    // UI Preferences
    selectedFont: "Serif" | "Sans" | "Script";
    selectedColor: string;
    selectedFontColor: string;
    backgroundImage: string | File | null;

    // Misc Features
    enableCountdown: boolean;
    isHomeScreen: boolean;
    showRSVPButton: boolean;
    enableRegistry: boolean;
    enableRSVPNotification: boolean;
    enableEventNotification: boolean;
    //notifications
    notifications?: Notification[], // <- Add this    
    enablePlannerUpdates: boolean;
    rsvpDeadline?: string;
    /** Meals, plus-ones per event, the small-wedding note and the deadline lock. */
    rsvpSettings?: RsvpSettings;
    registries: { label: string; url: string }[];
    /** Gifts on the couple's own WedDesigner registry. */
    registryItems: RegistryItem[];

    // Publishing
    // isSubmitted / zipGenerated are left over from the per-couple app build
    // flow. They no longer lock editing; isPublished controls guest visibility.
    isSubmitted: boolean;
    zipGenerated?: boolean;
    isPublished?: boolean;
    websiteSlug?: string;
}

export const defaultFormState: FormState = {
    // Core Info
    brideName: "",
    groomName: "",
    weddingDate: "",
    weddingLocation: "",
    appName: "",

    // RSVP & Gallery
    enableRSVP: true,
    rsvpSheetUrl: "",
    enableGallery: false,
    galleryDriveUrl: "",

    // Save the Date
    enableSaveDate: true,
    saveTheDateImage: null,

    // Story
    enableStory: false,

    // Travel
    enableTravel: false,
    hotelDetails: [],
    venueDetails: [],

    // Itinerary
    enableItinerary: true,
    weddingEvents: [],
    brideEvents: [],
    groomEvents: [],

    // Settings
    enableSettings: true,
    faqs: [],
    contactInfo: [],

    // Wedding Party
    enableWeddingParty: false,
    weddingParty: {
        bride: [],
        groom: [],
    },

    // Registry
    enableRegistry: false,
    registries: [],
    registryItems: [],

    // Passwords
    enablePassword: false,
    enableAdminPassword: false,

    // UI & Visuals
    selectedFont: "Serif",
    selectedColor: "",
    selectedFontColor: "",
    backgroundImage: "",

    // Flags & Toggles
    enableCountdown: true,
    isHomeScreen: true,
    showRSVPButton: true,
    isSubmitted: false,
    enableRSVPNotification: false,
    enableEventNotification: false,
    enablePlannerUpdates: false,
};

/**
 * A gift on the couple's WedDesigner registry. Guests buy it at the store
 * (url) and mark it bought on the site; funds take any number of gifts.
 */
export type RegistryItem = {
    id: string;
    kind: "item" | "fund";
    title: string;
    store: string;
    url: string;
    imageUrl: string;
    /** Price in dollars, or a suggested amount for a fund. */
    price: number | null;
    /** How many the couple would like (items only). */
    quantity: number;
    note: string;
    /** What a fund is for: honeymoon, home… (see FUND_PURPOSES). */
    fundFor?: string;
    /** Set for gifts found through Amazon search. */
    asin?: string;
    /** When the price was read from Amazon. Amazon's rules allow showing it for 24 hours. */
    priceCheckedAt?: string;
};
