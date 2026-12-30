"use client";

import { useCallback, useEffect, useState } from "react";
import { FormState } from "@/types/FormState";
import { authedFetch } from "@/lib/authedFetch";
import { StepNav } from "@/components/dashboard/ui";
import { sideLabel } from "@/lib/weddingParty";
import { defaultRsvpSettings, type EventSummaryItem } from "@/lib/rsvpTypes";
import GuestManager from "./GuestManager";
import RsvpSettingsCard from "./RsvpSettingsCard";

type Props = {
    form: FormState;
    handleChange: (field: keyof FormState, value: unknown) => void;
    savedSlug: string;
    goNext: () => void;
    goBack: () => void;
};

// Dashboard step for the guest list, RSVP counts and RSVP settings. Guests
// are stored under the couple's account (weddingApps/{uid}/guests), so the
// list can be built before the wedding is saved or has a code.
export default function GuestsStep({ form, handleChange, savedSlug, goNext, goBack }: Props) {
    // Guests can be invited to any event on the schedule, including one side's.
    const events = [
        ...(form.weddingEvents || []).map((e) => ({ id: e.id, name: e.name })),
        ...(form.brideEvents || []).map((e) => ({ id: e.id, name: e.name, group: sideLabel("bride", form.brideName, form.groomName) })),
        ...(form.groomEvents || []).map((e) => ({ id: e.id, name: e.name, group: sideLabel("groom", form.brideName, form.groomName) })),
    ].filter((e, i, all) => e.id && all.findIndex((x) => x.id === e.id) === i);
    const [eventSummary, setEventSummary] = useState<EventSummaryItem[]>([]);

    const refreshRSVP = useCallback(async () => {
        try {
            const res = await authedFetch('/api/rsvp/summary');
            const data = await res.json();
            setEventSummary(data.summary || []);
        } catch (err) {
            console.error("Error fetching RSVP summary:", err);
        }
    }, []);

    useEffect(() => {
        refreshRSVP();
    }, [refreshRSVP]);

    const siteUrl = form.isPublished && savedSlug && typeof window !== "undefined" ? `${window.location.origin}/site/${savedSlug}` : null;
    const coupleNames = [form.brideName, form.groomName].filter(Boolean).join(" & ");

    return (
        <div className="space-y-6">
            <GuestManager
                slug={savedSlug}
                weddingEvents={events}
                eventSummary={eventSummary}
                refreshRSVP={refreshRSVP}
                settings={{ ...defaultRsvpSettings, ...(form.rsvpSettings || {}) }}
                siteUrl={siteUrl}
                deadline={form.rsvpDeadline}
                coupleNames={coupleNames}
            />
            <RsvpSettingsCard form={form} handleChange={handleChange} events={events} />
            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
}
