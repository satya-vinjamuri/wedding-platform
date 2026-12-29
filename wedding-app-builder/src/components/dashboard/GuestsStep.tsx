"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormState } from "@/types/FormState";
import { authedFetch } from "@/lib/authedFetch";
import GuestManager from "./GuestManager";

type EventSummaryItem = {
    eventName: string;
    confirmed: number;
    notResponded: number;
    notAttending: number;
};

type Props = {
    form: FormState;
    savedSlug: string;
    goNext: () => void;
    goBack: () => void;
};

// Dashboard step for the guest list and RSVP counts. Guests are stored under
// the wedding found by its saved wedding code, so the code has to be saved
// before guests can be added.
export default function GuestsStep({ form, savedSlug, goNext, goBack }: Props) {
    const [eventSummary, setEventSummary] = useState<EventSummaryItem[]>([]);

    const refreshRSVP = useCallback(async () => {
        if (!savedSlug) return;
        try {
            const res = await authedFetch(`/api/rsvp/summary?slug=${encodeURIComponent(savedSlug)}`);
            const data = await res.json();
            setEventSummary(data.summary || []);
        } catch (err) {
            console.error("Error fetching RSVP summary:", err);
        }
    }, [savedSlug]);

    useEffect(() => {
        refreshRSVP();
    }, [refreshRSVP]);

    return (
        <div className="pb-10">
            {savedSlug ? (
                <GuestManager
                    slug={savedSlug}
                    weddingEvents={form.weddingEvents || []}
                    eventSummary={eventSummary}
                    refreshRSVP={refreshRSVP}
                />
            ) : (
                <div className="max-w-2xl space-y-2">
                    <h2 className="text-2xl font-semibold text-pink-400">Guests &amp; RSVPs</h2>
                    <p className="text-black">
                        Choose your wedding code on Getting Started and press Save Details first.
                        Your guest list is kept under that code.
                    </p>
                </div>
            )}
            <div className="flex gap-3 mt-6">
                <Button variant="outline" className="font-bold" onClick={goBack}>Back</Button>
                <Button className="bg-pink-400 text-white font-bold" onClick={goNext}>Next</Button>
            </div>
        </div>
    );
}
