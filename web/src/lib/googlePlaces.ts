// Google Places lookup for location fields (Places API (New), through the
// Maps JavaScript API). Off unless NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set: then
// location fields stay plain text, as they always were.
//
// Google's side: a key restricted to this site's addresses (HTTP referrers),
// with the "Maps JavaScript API" and "Places API (New)" enabled.

import type { PlaceDetails } from "@/types/FormState";

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export const placesEnabled = API_KEY.length > 0;

// Google's Maps objects are loaded at run time and have no types installed.
/* eslint-disable @typescript-eslint/no-explicit-any */

export interface PlaceSuggestion {
    placeId: string;
    mainText: string;
    secondaryText: string;
    /** Google's own object, used to fetch the details once picked. */
    prediction: any;
}

declare global {
    interface Window {
        google?: any;
        __weddesignerMapsReady?: () => void;
    }
}

let loading: Promise<any> | null = null;

// Loads the Maps JavaScript API once, then its Places library.
function placesLibrary(): Promise<any> {
    if (!placesEnabled || typeof window === "undefined") return Promise.reject(new Error("Places is off"));
    if (!loading) {
        loading = new Promise<void>((resolve, reject) => {
            if (window.google?.maps?.importLibrary) return resolve();
            window.__weddesignerMapsReady = () => resolve();
            const script = document.createElement("script");
            script.src =
                "https://maps.googleapis.com/maps/api/js" +
                `?key=${encodeURIComponent(API_KEY)}&v=weekly&loading=async&callback=__weddesignerMapsReady`;
            script.async = true;
            script.onerror = () => reject(new Error("Could not load Google Maps"));
            document.head.appendChild(script);
        })
            .then(() => window.google.maps.importLibrary("places"))
            .catch((error) => {
                loading = null; // let a later field try again
                throw error;
            });
    }
    return loading;
}

let sessionToken: any = null;

/** Suggestions for what's been typed so far. Empty if Places is off or fails. */
export async function suggestPlaces(input: string): Promise<PlaceSuggestion[]> {
    if (!placesEnabled || input.trim().length < 3) return [];
    try {
        const places = await placesLibrary();
        // One token per lookup: Google bills a lookup as one session.
        if (!sessionToken) sessionToken = new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input,
            sessionToken,
        });
        return (suggestions || [])
            .map((s: any) => s.placePrediction)
            .filter(Boolean)
            .slice(0, 5)
            .map((p: any) => ({
                placeId: p.placeId,
                mainText: p.mainText?.text || p.text?.text || "",
                secondaryText: p.secondaryText?.text || "",
                prediction: p,
            }));
    } catch (error) {
        console.warn("Places suggestions unavailable:", error);
        return [];
    }
}

/** The picked place's name, address and coordinates. Null if it can't be fetched. */
export async function placeDetails(suggestion: PlaceSuggestion): Promise<PlaceDetails | null> {
    try {
        const place = suggestion.prediction.toPlace();
        await place.fetchFields({ fields: ["id", "displayName", "formattedAddress", "location"] });
        sessionToken = null; // the lookup is finished
        const lat = place.location?.lat?.();
        const lng = place.location?.lng?.();
        if (typeof lat !== "number" || typeof lng !== "number") return null;
        return {
            placeId: place.id || suggestion.placeId,
            name: place.displayName || suggestion.mainText,
            address: place.formattedAddress || suggestion.secondaryText,
            lat,
            lng,
        };
    } catch (error) {
        console.warn("Place details unavailable:", error);
        return null;
    }
}

/** The text shown and stored as the location: "Name, address", without repeating the name. */
export function placeLabel(place: PlaceDetails): string {
    if (!place.name || place.address.startsWith(place.name)) return place.address || place.name;
    return place.address ? `${place.name}, ${place.address}` : place.name;
}

/** A Google Maps link: the exact place when known, else a search for the text. */
export function mapsUrl(text: string, place?: PlaceDetails | null): string {
    const query = encodeURIComponent(place ? placeLabel(place) : text);
    const id = place?.placeId ? `&query_place_id=${encodeURIComponent(place.placeId)}` : "";
    return `https://www.google.com/maps/search/?api=1&query=${query}${id}`;
}
