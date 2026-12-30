"use client";

// A location field. Typing works as plain text, as it always has. With a
// Google Maps key set (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) it also suggests
// places; picking one fills the text and saves the exact place (address and
// coordinates). Editing the text afterwards drops the saved place, since it no
// longer matches.

import React, { useEffect, useId, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";

import type { PlaceDetails } from "@/types/FormState";
import { placeDetails, placeLabel, placesEnabled, suggestPlaces, type PlaceSuggestion } from "@/lib/googlePlaces";
import { TextInput } from "@/components/dashboard/ui";
import { cn } from "@/lib/utils";

export function PlaceInput({
    id,
    value,
    place,
    placeholder,
    searchPlaceholder,
    onChange,
}: {
    id: string;
    value: string;
    place?: PlaceDetails | null;
    placeholder?: string;
    /** Placeholder while place search is on; defaults to the placeholder plus "Start typing to search". */
    searchPlaceholder?: string;
    /** New text, and the picked place (null when typed by hand). */
    onChange: (text: string, place: PlaceDetails | null) => void;
}) {
    const listId = useId();
    const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const [picking, setPicking] = useState(false);
    const typed = useRef(""); // the text the open suggestions are for
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const type = (text: string) => {
        onChange(text, null);
        if (!placesEnabled) return;
        typed.current = text;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(async () => {
            const found = await suggestPlaces(text);
            if (typed.current !== text) return; // they've typed more since
            setSuggestions(found);
            setActive(-1);
            setOpen(found.length > 0);
        }, 250);
    };

    const pick = async (s: PlaceSuggestion) => {
        setOpen(false);
        setPicking(true);
        const details = await placeDetails(s);
        setPicking(false);
        if (details) onChange(placeLabel(details), details);
        else onChange([s.mainText, s.secondaryText].filter(Boolean).join(", "), null);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!open || suggestions.length === 0) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % suggestions.length);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
        } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(suggestions[active]);
        } else if (e.key === "Escape") {
            setOpen(false);
        }
    };

    if (!placesEnabled) {
        return <TextInput id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value, null)} />;
    }

    return (
        <div className="relative">
            <TextInput
                id={id}
                value={value}
                placeholder={searchPlaceholder ?? (placeholder ? `${placeholder}. Start typing to search` : "Start typing to search")}
                autoComplete="off"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                onChange={(e) => type(e.target.value)}
                onKeyDown={onKeyDown}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onFocus={() => suggestions.length > 0 && !place && setOpen(true)}
            />
            {open && (
                <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-card shadow-lg">
                    <ul id={listId} role="listbox">
                        {suggestions.map((s, i) => (
                            <li
                                key={s.placeId}
                                id={`${listId}-${i}`}
                                role="option"
                                aria-selected={i === active}
                                onMouseDown={(e) => e.preventDefault()} // keep focus until picked
                                onClick={() => pick(s)}
                                className={cn(
                                    "flex cursor-pointer items-start gap-2 px-3 py-2 text-sm",
                                    i === active ? "bg-muted" : "hover:bg-muted/60"
                                )}
                            >
                                <MapPin size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
                                <span>
                                    <span className="font-medium text-foreground">{s.mainText}</span>
                                    {s.secondaryText && <span className="block text-xs text-muted-foreground">{s.secondaryText}</span>}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {/* Google requires this when suggestions are shown without a map. */}
                    <p className="border-t border-border px-3 py-1.5 text-right text-[11px] text-muted-foreground">Powered by Google</p>
                </div>
            )}
            {picking && <p className="mt-1 text-xs text-muted-foreground">Getting the address…</p>}
            {!picking && place && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin size={12} /> Exact place saved for maps and directions.
                    <button
                        type="button"
                        onClick={() => onChange(value, null)}
                        className="inline-flex items-center gap-0.5 underline-offset-2 hover:underline"
                    >
                        <X size={11} /> Forget it
                    </button>
                </p>
            )}
        </div>
    );
}
