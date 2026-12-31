// Places picked for Travel venues and hotels.
//
// Each venue or hotel stays one text entry (venueDetails / hotelDetails), as
// it always was, so every reader, including app builds already on phones,
// keeps showing it. A picked place is written into the text as its first two
// lines (name, then address), followed by the couple's own notes, and saved
// in a matching list (venuePlaces / hotelPlaces).
//
// A place belongs to an entry only while the entry's first line is the
// place's name. That holds when entries are reordered, emptied entries are
// dropped, or the text is edited in an older app: an entry whose name was
// changed simply loses its place. mobile/lib/models/travel_places.dart does
// the same.

import type { PlaceDetails } from "@/types/FormState";

const firstLine = (text: string) => (text || "").split("\n")[0].trim();

/** The saved place for this entry, if its first line is still that place's name. */
export function placeFor(text: string, places: (PlaceDetails | null)[] | undefined | null): PlaceDetails | null {
    const name = firstLine(text);
    if (!name || !Array.isArray(places)) return null;
    return places.find((p) => p && p.name.trim() === name) ?? null;
}

/** Places lined up with entries, one per entry (null where none). */
export function alignPlaces(entries: string[], places: (PlaceDetails | null)[] | undefined | null): (PlaceDetails | null)[] {
    return entries.map((e) => placeFor(e, places));
}

// The address line, unless it only repeats the name.
const addressLine = (place: PlaceDetails) => (place.address && place.address !== place.name ? place.address : "");

/** The entry's text for a picked place: name, address, then the notes. */
export function entryText(place: PlaceDetails, notes: string): string {
    // Notes are kept as typed (a trailing newline is the start of a new line).
    return [place.name, addressLine(place), notes.trim() ? notes : ""].filter(Boolean).join("\n");
}

/** The couple's notes in an entry with a place: everything after the name and address lines. */
export function notesOf(text: string, place: PlaceDetails): string {
    const lines = (text || "").split("\n");
    let start = lines[0]?.trim() === place.name.trim() ? 1 : 0;
    const address = addressLine(place);
    if (address && lines[start]?.trim() === address.trim()) start += 1;
    return lines.slice(start).join("\n");
}
