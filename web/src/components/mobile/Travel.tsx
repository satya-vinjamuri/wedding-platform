"use client";

// Venues and hotel blocks for out-of-town guests. Each one is a text entry
// (venueDetails / hotelDetails) that the site and the app show as written.
// With place search on (a Google Maps key is set), the couple can look a venue
// or hotel up and pick it: its name and address become the entry's first lines
// and the place is saved alongside (venuePlaces / hotelPlaces), so guests get
// the exact address and directions. Their own notes (booking link, block code,
// parking) follow underneath. Without a key, entries are free text as before.

import React, { useState } from "react";
import { BedDouble, Landmark, MapPin, Plus, Trash2, X } from "lucide-react";
import { FormState, PlaceDetails } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, IconButton, PageHeader, StepNav, TextArea } from "@/components/dashboard/ui";
import { PlaceInput } from "@/components/dashboard/PlaceInput";
import { placesEnabled } from "@/lib/googlePlaces";
import { alignPlaces, entryText, notesOf } from "@/lib/travelPlaces";

interface TravelProps {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
}

type ListField = "venueDetails" | "hotelDetails";
type PlacesField = "venuePlaces" | "hotelPlaces";

const LISTS: {
    field: ListField;
    placesField: PlacesField;
    title: string;
    description: string;
    noun: string;
    icon: React.ReactNode;
    placeholder: string;
    notesPlaceholder: string;
}[] = [
    {
        field: "venueDetails",
        placesField: "venuePlaces",
        title: "Venues",
        description: "Where things happen, with addresses and parking or shuttle notes.",
        noun: "venue",
        icon: <Landmark size={20} />,
        placeholder: "Meadowood Napa Valley\n900 Meadowood Ln, St Helena, CA\nFree valet parking at the main lodge.",
        notesPlaceholder: "Notes for guests, e.g. Free valet parking at the main lodge.",
    },
    {
        field: "hotelDetails",
        placesField: "hotelPlaces",
        title: "Hotels & room blocks",
        description: "Where guests can stay, with booking links, block codes and deadlines.",
        noun: "hotel",
        icon: <BedDouble size={20} />,
        placeholder: "Silverado Resort\nUse code SHARMAPATEL for our rate, book by May 1.\nhttps://…",
        notesPlaceholder: "Notes for guests, e.g. Use code SHARMAPATEL for our rate, book by May 1. https://…",
    },
];

const Travel: React.FC<TravelProps> = ({ form, setForm, goNext, goBack }) => {
    // Writes a list and its places together, one place (or null) per entry.
    const update = (field: ListField, placesField: PlacesField, entries: string[], places: (PlaceDetails | null)[]) =>
        setForm((prev) => ({ ...prev, [field]: entries, [placesField]: places }));

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Travel & stay"
                description="Everything out-of-town guests need to get there and find a place to sleep."
            />

            <div className="space-y-6">
                {LISTS.map(({ field, placesField, title, description, noun, icon, placeholder, notesPlaceholder }) => {
                    const entries = form[field] || [];
                    const places = alignPlaces(entries, form[placesField]);
                    const set = (idx: number, text: string, place: PlaceDetails | null) =>
                        update(
                            field,
                            placesField,
                            entries.map((v, i) => (i === idx ? text : v)),
                            places.map((p, i) => (i === idx ? place : p))
                        );
                    const add = () => update(field, placesField, [...entries, ""], [...places, null]);
                    const remove = (idx: number) =>
                        update(
                            field,
                            placesField,
                            entries.filter((_, i) => i !== idx),
                            places.filter((_, i) => i !== idx)
                        );
                    return (
                        <Card
                            key={field}
                            title={title}
                            description={description}
                            actions={
                                entries.length > 0 && (
                                    <Button variant="ghost" size="sm" onClick={add}>
                                        <Plus /> Add {noun}
                                    </Button>
                                )
                            }
                        >
                            {entries.length === 0 ? (
                                <EmptyState
                                    icon={icon}
                                    title={`No ${noun}s yet`}
                                    action={
                                        <Button variant="outline" onClick={add}>
                                            <Plus /> Add a {noun}
                                        </Button>
                                    }
                                />
                            ) : (
                                <div className="space-y-4">
                                    {entries.map((entry, idx) => (
                                        <div key={idx} className="flex gap-2">
                                            <TravelEntry
                                                id={`${field}-${idx}`}
                                                noun={noun}
                                                number={idx + 1}
                                                text={entry}
                                                place={places[idx]}
                                                placeholder={placeholder}
                                                notesPlaceholder={notesPlaceholder}
                                                onChange={(text, place) => set(idx, text, place)}
                                            />
                                            <IconButton label={`Remove ${noun} ${idx + 1}`} tone="danger" onClick={() => remove(idx)}>
                                                <Trash2 size={15} />
                                            </IconButton>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    );
                })}
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

// One venue or hotel: the picked place (or a search for one) and the notes.
function TravelEntry({
    id,
    noun,
    number,
    text,
    place,
    placeholder,
    notesPlaceholder,
    onChange,
}: {
    id: string;
    noun: string;
    number: number;
    text: string;
    place: PlaceDetails | null;
    placeholder: string;
    notesPlaceholder: string;
    onChange: (text: string, place: PlaceDetails | null) => void;
}) {
    const [query, setQuery] = useState("");

    if (place) {
        const notes = notesOf(text, place);
        return (
            <div className="flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                    <div className="flex items-start gap-2 text-sm">
                        <MapPin size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                        <div>
                            <p className="font-medium text-foreground">{place.name}</p>
                            {place.address && place.address !== place.name && <p className="text-muted-foreground">{place.address}</p>}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onChange(notes, null)}
                        className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        title="Pick another place or write it yourself; your notes stay"
                        aria-label={`Change ${noun} ${number}`}
                    >
                        <X size={12} /> Change
                    </button>
                </div>
                <TextArea
                    aria-label={`Notes for ${noun} ${number}`}
                    rows={2}
                    value={notes}
                    placeholder={notesPlaceholder}
                    onChange={(e) => onChange(entryText(place, e.target.value), place)}
                />
            </div>
        );
    }

    return (
        <div className="flex-1 space-y-2">
            {placesEnabled && (
                <PlaceInput
                    id={`${id}-search`}
                    value={query}
                    searchPlaceholder={`Search for the ${noun} by name or address`}
                    onChange={(typed, picked) => {
                        if (!picked) return setQuery(typed);
                        setQuery("");
                        // Anything already written stays, as notes under the place (without
                        // repeating the place's name and address if they were typed).
                        onChange(entryText(picked, notesOf(text, picked)), picked);
                    }}
                />
            )}
            <TextArea
                aria-label={`${noun} ${number}`}
                rows={3}
                value={text}
                placeholder={placesEnabled ? `Or write it yourself:\n${placeholder}` : placeholder}
                onChange={(e) => onChange(e.target.value, null)}
            />
        </div>
    );
}

export default Travel;
