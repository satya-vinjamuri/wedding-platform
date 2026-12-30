"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { FormState } from "@/types/FormState";
import { authedFetch } from "@/lib/authedFetch";
import { Card, EmptyState, PageHeader, StepNav } from "@/components/dashboard/ui";
import { sideLabel } from "@/lib/weddingParty";
import GuestManager from "./GuestManager";

type EventSummaryItem = {
    eventId: string;
    eventName: string;
    confirmed: number;
    notResponded: number;
    notAttending: number;
};

type Props = {
    form: FormState;
    savedSlug: string;
    weddingSaved: boolean;
    goNext: () => void;
    goBack: () => void;
};

// Dashboard step for the guest list and RSVP counts. Guests are stored under
// the wedding found by its saved wedding code, so the code has to be saved
// before guests can be added.
export default function GuestsStep({ form, savedSlug, weddingSaved, goNext, goBack }: Props) {
    // Guests can be invited to any event on the schedule, including one side's.
    const events = [
        ...(form.weddingEvents || []).map((e) => ({ id: e.id, name: e.name })),
        ...(form.brideEvents || []).map((e) => ({ id: e.id, name: e.name, group: sideLabel("bride", form.brideName, form.groomName) })),
        ...(form.groomEvents || []).map((e) => ({ id: e.id, name: e.name, group: sideLabel("groom", form.brideName, form.groomName) })),
    ].filter((e, i, all) => e.id && all.findIndex((x) => x.id === e.id) === i);
    const [eventSummary, setEventSummary] = useState<EventSummaryItem[]>([]);

    const refreshRSVP = useCallback(async () => {
        if (!weddingSaved) return;
        try {
            const res = await authedFetch('/api/rsvp/summary');
            const data = await res.json();
            setEventSummary(data.summary || []);
        } catch (err) {
            console.error("Error fetching RSVP summary:", err);
        }
    }, [weddingSaved]);

    useEffect(() => {
        refreshRSVP();
    }, [refreshRSVP]);

    return (
        <div>
            {weddingSaved ? (
                <GuestManager slug={savedSlug} weddingEvents={events} eventSummary={eventSummary} refreshRSVP={refreshRSVP} />
            ) : (
                <>
                    <PageHeader eyebrow="Guests" title="Guests & RSVPs" />
                    <Card>
                        <EmptyState
                            icon={<KeyRound size={20} />}
                            title="Save your wedding first"
                            description="Press Save at the top of the page, then add your guests here. Your guest list stays with your wedding even if you change its code later."
                        />
                    </Card>
                </>
            )}
            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
}
