"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { FormState } from "@/types/FormState";
import { authedFetch } from "@/lib/authedFetch";
import { Card, EmptyState, PageHeader, StepNav } from "@/components/dashboard/ui";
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
        <div>
            {savedSlug ? (
                <GuestManager slug={savedSlug} weddingEvents={form.weddingEvents || []} eventSummary={eventSummary} refreshRSVP={refreshRSVP} />
            ) : (
                <>
                    <PageHeader eyebrow="Guests" title="Guests & RSVPs" />
                    <Card>
                        <EmptyState
                            icon={<KeyRound size={20} />}
                            title="Save your wedding code first"
                            description="Your guest list is kept under your wedding code. Choose one on Getting started, then press Save at the top of the page."
                        />
                    </Card>
                </>
            )}
            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
}
