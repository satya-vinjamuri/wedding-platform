'use client';

// The couple's RSVP choices: the deadline and whether replies lock after it,
// meal choices, which events ask for a meal or allow plus-ones, and the
// small-wedding note. Saved with the wedding (the Save button).

import { useState } from 'react';
import { BellRing, Lock, Plus, UtensilsCrossed, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, Field, TextInput, Toggle, ToggleRow } from '@/components/dashboard/ui';
import { rsvpReminders } from '@/components/mobile/Notifications';
import { defaultRsvpSettings, formatRsvpDate, rsvpClosed, rsvpClosesAt, type RsvpSettings } from '@/lib/rsvpTypes';
import type { FormState } from '@/types/FormState';

interface Props {
    form: FormState;
    handleChange: (field: keyof FormState, value: unknown) => void;
    events: { id: string; name: string; group?: string }[];
}

export default function RsvpSettingsCard({ form, handleChange, events }: Props) {
    const settings: RsvpSettings = { ...defaultRsvpSettings, ...(form.rsvpSettings || {}) };
    const [newMeal, setNewMeal] = useState('');

    const update = (patch: Partial<RsvpSettings>) => handleChange('rsvpSettings', { ...settings, ...patch });
    const setEvent = (id: string, patch: { meals?: boolean; plusOnes?: boolean }) => {
        const current = settings.events[id] || {};
        update({ events: { ...settings.events, [id]: { meals: !!current.meals, plusOnes: current.plusOnes !== false, ...patch } } });
    };

    const setDeadline = (deadline: string) => {
        handleChange('rsvpDeadline', deadline);
        // Keep the mobile app's RSVP reminders in step with the new date.
        if (form.enableRSVPNotification) {
            const others = (form.notifications || []).filter((n) => n.type !== 'RSVP');
            handleChange('notifications', deadline ? [...others, ...rsvpReminders(deadline)] : others);
        }
    };

    const addMeal = () => {
        const meal = newMeal.trim();
        if (!meal || settings.mealOptions.some((m) => m.toLowerCase() === meal.toLowerCase())) return;
        update({ mealOptions: [...settings.mealOptions, meal.slice(0, 60)] });
        setNewMeal('');
    };

    const askingMeals = events.some((e) => settings.events[e.id]?.meals);
    const deadline = form.rsvpDeadline || '';
    const closed = rsvpClosed(deadline, settings);
    const locks = !!rsvpClosesAt(deadline) && settings.lockAtDeadline !== false;

    return (
        <Card title="RSVP settings" description="How guests reply on your website. Press Save to apply changes.">
            <div className="divide-y">
                <div className="pb-4">
                    <Field label="Reply by" htmlFor="rsvp-settings-deadline" hint="Shown to guests on your website.">
                        <TextInput
                            id="rsvp-settings-deadline"
                            type="date"
                            className="sm:w-56"
                            value={form.rsvpDeadline || ''}
                            onChange={(e) => setDeadline(e.target.value)}
                        />
                    </Field>
                    {closed ? (
                        <p role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                            RSVPs closed on {formatRsvpDate(deadline)}. Guests can see their reply but not change it, and you can still edit any reply. To
                            reopen, move the date or turn off &ldquo;Close RSVPs after the deadline&rdquo;, then press Save.
                        </p>
                    ) : locks ? (
                        <p className="mt-2 text-sm text-muted-foreground">Replies close at the end of {formatRsvpDate(deadline)}.</p>
                    ) : null}
                </div>

                <ToggleRow
                    icon={<Lock size={17} />}
                    title="Close RSVPs after the deadline"
                    description="Guests can see their reply but not change it. You can still edit replies here."
                    checked={settings.lockAtDeadline !== false}
                    onCheckedChange={(v) => update({ lockAtDeadline: v })}
                />

                <ToggleRow
                    icon={<BellRing size={17} />}
                    title="Email reminders before the deadline"
                    description={deadline
                        ? 'WedDesigner emails invitations that haven’t replied, 14 days and 3 days before your deadline. Needs a published website.'
                        : 'Set a reply-by date first. WedDesigner then emails invitations that haven’t replied, 14 days and 3 days before it.'}
                    checked={!!settings.autoReminders}
                    onCheckedChange={(v) => update({ autoReminders: v })}
                />

                <ToggleRow
                    icon={<Users size={17} />}
                    title="Small-wedding note"
                    description="Tell guests that only the people named on their invitation are invited."
                    checked={!!settings.smallWeddingNote}
                    onCheckedChange={(v) => update({ smallWeddingNote: v })}
                />

                <div className="py-4">
                    <div className="flex items-start gap-4">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <UtensilsCrossed size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-foreground">Meal choices</p>
                            <p className="mt-0.5 text-sm text-muted-foreground">Guests pick one for each person attending an event that asks for a meal.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {settings.mealOptions.map((m) => (
                                    <span key={m} className="inline-flex items-center gap-1 rounded-full border bg-card py-1 pl-3 pr-1 text-sm">
                                        {m}
                                        <button
                                            type="button"
                                            aria-label={`Remove ${m}`}
                                            onClick={() => update({ mealOptions: settings.mealOptions.filter((x) => x !== m) })}
                                            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <X size={13} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                            <form
                                className="mt-2 flex gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    addMeal();
                                }}
                            >
                                <TextInput aria-label="New meal choice" placeholder="e.g. Chicken, Vegetarian, Kids' meal" value={newMeal} onChange={(e) => setNewMeal(e.target.value)} />
                                <Button type="submit" variant="outline" disabled={!newMeal.trim()}>
                                    <Plus /> Add
                                </Button>
                            </form>
                            {askingMeals && settings.mealOptions.length === 0 && (
                                <p className="mt-2 text-sm text-destructive">Add at least one meal choice, or guests won&rsquo;t be asked.</p>
                            )}
                        </div>
                    </div>
                </div>

                {events.length > 0 && (
                    <div className="pt-4">
                        <p className="text-sm font-medium text-foreground">By event</p>
                        <div className="mt-2 overflow-hidden rounded-xl border">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                                        <th className="px-3 py-2 font-medium">Event</th>
                                        <th className="w-24 px-3 py-2 text-center font-medium">Ask meal</th>
                                        <th className="w-24 px-3 py-2 text-center font-medium">Plus-ones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {events.map((e) => {
                                        const o = settings.events[e.id] || {};
                                        const label = e.group ? `${e.name} (${e.group})` : e.name;
                                        return (
                                            <tr key={e.id}>
                                                <td className="px-3 py-2">{label}</td>
                                                <td className="px-3 py-2 text-center">
                                                    <Toggle label={`Ask for a meal at ${label}`} checked={!!o.meals} onCheckedChange={(v) => setEvent(e.id, { meals: v })} />
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <Toggle label={`Plus-ones at ${label}`} checked={o.plusOnes !== false} onCheckedChange={(v) => setEvent(e.id, { plusOnes: v })} />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                            Plus-ones only come to events marked here, and only on invitations you give plus-ones to.
                        </p>
                    </div>
                )}
            </div>
        </Card>
    );
}
