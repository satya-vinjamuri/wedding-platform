"use client";

// Guest reminders sent by the mobile app. Event reminders are created on the
// Schedule step; RSVP reminders are generated here from the RSVP deadline.

import React from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { BellRing, CalendarClock, MailCheck } from "lucide-react";
import { FormState, Notification } from "@/types/FormState";
import { Card, Field, TextInput, ToggleRow } from "@/components/dashboard/ui";

type Props = {
    form: FormState;
    handleChange: (field: keyof FormState, value: unknown) => void;
};

/** Weekly reminders from today until the deadline, plus one the day before. */
export function rsvpReminders(deadline: string, today = new Date()): Notification[] {
    const due = parseISO(deadline);
    const start = new Date(today);
    start.setHours(0, 0, 0, 0);
    if (differenceInCalendarDays(due, start) <= 0) return [];

    const reminders: Notification[] = [];
    for (let day = start; day < due; day = addDays(day, 7)) {
        reminders.push({
            id: `rsvp-week-${format(day, "yyyyMMdd")}`,
            title: "RSVP Reminder",
            message: `Don't forget to RSVP by ${format(due, "MMMM d")}.`,
            date: format(day, "yyyy-MM-dd"),
            type: "RSVP",
            relatedEventId: "rsvp-id",
        });
    }
    const last = addDays(due, -1);
    if (last > start) {
        reminders.push({
            id: "rsvp-week-final",
            title: "Final RSVP Reminder",
            message: `Final call! RSVP deadline is tomorrow (${format(due, "MMMM d")}).`,
            date: format(last, "yyyy-MM-dd"),
            type: "RSVP",
            relatedEventId: "rsvp-id",
        });
    }
    return reminders;
}

export default function Notifications({ form, handleChange }: Props) {
    const notifications = form.notifications || [];
    const eventReminders = notifications.filter((n) => n.type === "WeddingEvents");

    const setRsvp = (enabled: boolean, deadline?: string) => {
        const others = notifications.filter((n) => n.type !== "RSVP");
        handleChange("notifications", enabled && deadline ? [...others, ...rsvpReminders(deadline)] : others);
    };

    return (
        <Card title="Guest reminders" description="Gentle nudges sent to guests through the mobile app.">
            <div className="divide-y">
                <ToggleRow
                    icon={<MailCheck size={18} />}
                    title="RSVP reminders"
                    description="A weekly reminder until your RSVP deadline, and a last call the day before."
                    checked={!!form.enableRSVPNotification}
                    onCheckedChange={(v) => {
                        handleChange("enableRSVPNotification", v);
                        setRsvp(v, form.rsvpDeadline);
                    }}
                >
                    <Field label="RSVP deadline" htmlFor="rsvp-deadline">
                        <TextInput
                            id="rsvp-deadline"
                            type="date"
                            className="max-w-[220px]"
                            value={form.rsvpDeadline || ""}
                            onChange={(e) => {
                                handleChange("rsvpDeadline", e.target.value);
                                setRsvp(true, e.target.value);
                            }}
                        />
                    </Field>
                </ToggleRow>
                <ToggleRow
                    icon={<CalendarClock size={18} />}
                    title="Event reminders"
                    description="A reminder the day before each event on your schedule."
                    checked={!!form.enableEventNotification}
                    onCheckedChange={(v) => handleChange("enableEventNotification", v)}
                >
                    {eventReminders.length > 0 ? (
                        <ul className="space-y-2">
                            {eventReminders
                                .slice()
                                .sort((a, b) => a.date.localeCompare(b.date))
                                .map((n) => (
                                    <li key={n.id} className="flex items-start gap-3 rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
                                        <BellRing size={15} className="mt-0.5 shrink-0 text-brand" />
                                        <div className="min-w-0">
                                            <p className="font-medium text-foreground">{n.title}</p>
                                            <p className="text-muted-foreground">
                                                Sent {n.date ? format(parseISO(n.date), "EEE, MMM d") : "the day before"}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-muted-foreground">Add events on the Schedule step and their reminders appear here.</p>
                    )}
                </ToggleRow>
            </div>
        </Card>
    );
}
