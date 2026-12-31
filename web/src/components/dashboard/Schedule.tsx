"use client";

// The wedding schedule as a timeline grouped by day. Events keep the stored
// shape (EventDetails in weddingEvents / brideEvents / groomEvents, dates as
// YYYY-MM-DD, times as HH:mm) and each one keeps its guest reminder.

import React, { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarPlus, Clock, MapPin, Pencil, Plus, Shirt, Trash2 } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { toast } from "react-toastify";

import type { EventDetails, FormState } from "@/types/FormState";
import { generateEventNotification } from "@/lib/generateEventNotification";
import { sideLabel } from "@/lib/weddingParty";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, EmptyState, Field, IconButton, PageHeader, Select, StepNav, TextInput } from "@/components/dashboard/ui";
import { PlaceInput } from "@/components/dashboard/PlaceInput";
import { cn } from "@/lib/utils";

type Track = "weddingEvents" | "brideEvents" | "groomEvents";
type Props = {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
};
type Draft = EventDetails & { track: Track };

const TRACKS: Track[] = ["weddingEvents", "brideEvents", "groomEvents"];
const SUGGESTIONS = ["Welcome dinner", "Mehndi", "Haldi", "Sangeet", "Wedding ceremony", "Reception", "After-party", "Farewell brunch"];
const trackDot: Record<Track, string> = {
    weddingEvents: "bg-brand",
    brideEvents: "bg-[#d98aa6]",
    groomEvents: "bg-[#7f9cc4]",
};

/** Older events stored times like "4:30 PM"; the time input needs "16:30". */
function to24h(time?: string): string {
    if (!time) return "";
    const m = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return "";
    let h = Number(m[1]);
    const mod = m[3]?.toUpperCase();
    if (mod === "PM" && h < 12) h += 12;
    if (mod === "AM" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
}

function displayTime(time?: string): string {
    const t = to24h(time);
    if (!t) return "";
    const [h, min] = t.split(":").map(Number);
    return format(new Date(2000, 0, 1, h, min), "h:mm a");
}

const minutes = (t: string) => {
    const [h, m] = to24h(t).split(":").map(Number);
    return h * 60 + m;
};

export default function Schedule({ form, setForm, goNext, goBack }: Props) {
    const [draft, setDraft] = useState<Draft | null>(null);
    const [isNew, setIsNew] = useState(false);
    const [error, setError] = useState("");

    const trackName = (track: Track) =>
        track === "weddingEvents" ? "Everyone" : sideLabel(track === "brideEvents" ? "bride" : "groom", form.brideName, form.groomName);

    const days = useMemo(() => {
        const all = TRACKS.flatMap((track) => (form[track] || []).map((e) => ({ ...e, track })));
        all.sort((a, b) => (a.date + to24h(a.startTime)).localeCompare(b.date + to24h(b.startTime)));
        const byDay = new Map<string, Draft[]>();
        for (const e of all) byDay.set(e.date, [...(byDay.get(e.date) || []), e]);
        return [...byDay.entries()];
    }, [form]);

    const openNew = (name = "", date?: string) => {
        setIsNew(true);
        setError("");
        setDraft({
            id: uuidv4(),
            name,
            date: date || days[days.length - 1]?.[0] || form.weddingDate || "",
            startTime: "",
            endTime: "",
            location: "",
            dressCode: "",
            track: "weddingEvents",
        });
    };

    const openEdit = (event: Draft) => {
        setIsNew(false);
        setError("");
        setDraft({ ...event, startTime: to24h(event.startTime), endTime: to24h(event.endTime) });
    };

    const save = () => {
        if (!draft) return;
        const { track, ...event } = draft;
        if (!event.name.trim()) return setError("Give the event a name.");
        if (!event.date) return setError("Pick a date.");
        if (!event.startTime || !event.endTime) return setError("Add a start and end time.");
        if (minutes(event.endTime) <= minutes(event.startTime)) return setError("The end time needs to be after the start time.");

        const clash = (form[track] || []).find(
            (e) =>
                e.id !== event.id &&
                e.date === event.date &&
                minutes(event.startTime) < minutes(e.endTime) &&
                minutes(e.startTime) < minutes(event.endTime)
        );
        if (clash) return setError(`This overlaps with "${clash.name}" for ${trackName(track).toLowerCase()}.`);

        const cleaned: EventDetails = { ...event, name: event.name.trim() };
        const reminder = generateEventNotification(cleaned.id, cleaned.name, parseISO(cleaned.date), displayTime(cleaned.startTime));

        setForm((prev) => {
            // Remove the event from every track first, so changing who it's for moves it.
            const next: FormState = { ...prev };
            for (const t of TRACKS) next[t] = (prev[t] || []).filter((e) => e.id !== cleaned.id);
            next[track] = [...next[track], cleaned];
            next.notifications = [...(prev.notifications || []).filter((n) => n.relatedEventId !== cleaned.id), reminder];
            if (cleaned.name.toLowerCase() === "wedding ceremony") {
                if (!prev.weddingDate) next.weddingDate = cleaned.date;
                if (!prev.weddingLocation) {
                    next.weddingLocation = cleaned.location;
                    next.weddingLocationPlace = cleaned.place ?? null;
                }
            }
            return next;
        });
        toast.success(isNew ? "Event added" : "Event updated");
        setDraft(null);
    };

    const remove = (event: Draft) => {
        if (!window.confirm(`Delete "${event.name}"?`)) return;
        setForm((prev) => ({
            ...prev,
            [event.track]: (prev[event.track] || []).filter((e) => e.id !== event.id),
            notifications: (prev.notifications || []).filter((n) => n.relatedEventId !== event.id),
        }));
        setDraft(null);
    };

    const usedNames = new Set(days.flatMap(([, events]) => events.map((e) => e.name.toLowerCase())));
    const suggestions = SUGGESTIONS.filter((s) => !usedNames.has(s.toLowerCase()));

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Schedule"
                description="Every event guests should know about. Each one gets a reminder in the app the day before."
                actions={
                    <Button onClick={() => openNew()}>
                        <Plus /> Add event
                    </Button>
                }
            />

            {days.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={<CalendarPlus size={20} />}
                        title="No events yet"
                        description="Start with the ceremony, then add the welcome dinner, the sangeet, the after-party, whatever you're planning."
                        action={<Button onClick={() => openNew("Wedding ceremony", form.weddingDate)}>Add the ceremony</Button>}
                    />
                </Card>
            ) : (
                <div className="space-y-6">
                    {days.map(([date, events]) => (
                        <Card
                            key={date}
                            title={date ? format(parseISO(date), "EEEE, MMMM d, yyyy") : "No date"}
                            description={`${events.length} ${events.length === 1 ? "event" : "events"}`}
                            actions={
                                <Button variant="ghost" size="sm" onClick={() => openNew("", date)}>
                                    <Plus /> Add
                                </Button>
                            }
                            padded={false}
                        >
                            <ol className="divide-y">
                                {events.map((event) => (
                                    <li key={event.id} className="group flex gap-4 px-5 py-4 sm:px-6">
                                        <div className="w-20 shrink-0 pt-0.5 text-sm">
                                            <p className="font-medium tabular-nums text-foreground">{displayTime(event.startTime)}</p>
                                            <p className="tabular-nums text-muted-foreground">{displayTime(event.endTime)}</p>
                                        </div>
                                        <button type="button" onClick={() => openEdit(event)} className="min-w-0 flex-1 text-left">
                                            <p className="font-medium text-foreground">{event.name}</p>
                                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className={cn("h-2 w-2 rounded-full", trackDot[event.track])} />
                                                    {trackName(event.track)}
                                                </span>
                                                {event.location && (
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <MapPin size={13} /> {event.location}
                                                    </span>
                                                )}
                                                {event.dressCode && (
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Shirt size={13} /> {event.dressCode}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                        <div className="flex shrink-0 items-start gap-1 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                            <IconButton label={`Edit ${event.name}`} onClick={() => openEdit(event)}>
                                                <Pencil size={15} />
                                            </IconButton>
                                            <IconButton label={`Delete ${event.name}`} tone="danger" onClick={() => remove(event)}>
                                                <Trash2 size={15} />
                                            </IconButton>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </Card>
                    ))}
                </div>
            )}

            {suggestions.length > 0 && (
                <div className="mt-6">
                    <p className="mb-2 text-sm text-muted-foreground">Quick add</p>
                    <div className="flex flex-wrap gap-2">
                        {suggestions.map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => openNew(s)}
                                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm text-foreground shadow-xs transition hover:border-brand/50 hover:text-brand"
                            >
                                <Plus size={13} /> {s}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <StepNav onBack={goBack} onNext={goNext} />

            <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="font-serif text-2xl font-normal">{isNew ? "Add an event" : "Edit event"}</DialogTitle>
                        <DialogDescription>Guests see this on your schedule, with a reminder the day before.</DialogDescription>
                    </DialogHeader>
                    {draft && (
                        <form
                            className="space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                save();
                            }}
                        >
                            <Field label="Event name" htmlFor="ev-name">
                                <TextInput
                                    id="ev-name"
                                    autoFocus
                                    value={draft.name}
                                    placeholder="e.g. Sangeet"
                                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                />
                            </Field>
                            <Field label="Who it's for" htmlFor="ev-track">
                                <Select id="ev-track" value={draft.track} onChange={(e) => setDraft({ ...draft, track: e.target.value as Track })}>
                                    {TRACKS.map((t) => (
                                        <option key={t} value={t}>
                                            {trackName(t)}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
                                <Field label="Date" htmlFor="ev-date" className="col-span-2 sm:col-span-1">
                                    <TextInput id="ev-date" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                                </Field>
                                <Field label="Starts" htmlFor="ev-start">
                                    <TextInput id="ev-start" type="time" value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} />
                                </Field>
                                <Field label="Ends" htmlFor="ev-end">
                                    <TextInput id="ev-end" type="time" value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} />
                                </Field>
                            </div>
                            <Field label="Location" htmlFor="ev-loc" optional>
                                <PlaceInput
                                    id="ev-loc"
                                    value={draft.location}
                                    place={draft.place}
                                    placeholder="Venue name and address"
                                    onChange={(location, place) => setDraft({ ...draft, location, place })}
                                />
                            </Field>
                            <Field label="Dress code" htmlFor="ev-dress" optional>
                                <TextInput
                                    id="ev-dress"
                                    value={draft.dressCode}
                                    placeholder="e.g. Indian festive, Black tie"
                                    onChange={(e) => setDraft({ ...draft, dressCode: e.target.value })}
                                />
                            </Field>
                            {error && (
                                <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                    <Clock size={14} /> {error}
                                </p>
                            )}
                            <DialogFooter className="gap-2 pt-2 sm:justify-between">
                                {!isNew ? (
                                    <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => remove(draft)}>
                                        <Trash2 /> Delete
                                    </Button>
                                ) : (
                                    <span />
                                )}
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                                        Cancel
                                    </Button>
                                    <Button type="submit">{isNew ? "Add event" : "Save event"}</Button>
                                </div>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
