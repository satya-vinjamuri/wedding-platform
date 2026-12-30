'use client';

// Add or edit one invitation: a household of any size, set by the couple,
// plus any plus-one seats. When editing, the couple can also record replies
// for the guests (a reply by phone, or a change after RSVPs close).

import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Select, TextInput } from '@/components/dashboard/ui';
import { authedFetch } from '@/lib/authedFetch';
import type { GuestRecord, Reply, RsvpSettings } from '@/lib/rsvpTypes';
import { cn } from '@/lib/utils';

type EventOption = { id: string; name: string; group?: string };

interface Draft {
    id: string | null;
    name: string;
    members: { id?: string; name: string }[];
    plusOnes: number;
    phone: string;
    email: string;
    invitedEvents: string[];
}

interface Props {
    guest: GuestRecord | null; // null: a new invitation
    open: boolean;
    onOpenChange: (open: boolean) => void;
    events: EventOption[];
    settings: RsvpSettings;
    onSaved: (addAnother: boolean) => Promise<unknown> | void;
    onRemove: (guest: GuestRecord) => void;
}

// "Jordan Rivera" + "Sam Rivera" -> "Jordan & Sam Rivera" (as the server does).
export function householdName(names: string[]) {
    const list = names.map((n) => n.trim()).filter(Boolean);
    if (list.length <= 1) return list[0] || '';
    const last = (n: string) => n.split(/\s+/).slice(-1)[0].toLowerCase();
    const shared = list.every((n) => n.split(/\s+/).length > 1) && list.every((n) => last(n) === last(list[0]));
    const firsts = shared ? list.map((n) => n.split(/\s+/).slice(0, -1).join(' ')) : list;
    const joined = firsts.length === 2 ? firsts.join(' & ') : `${firsts.slice(0, -1).join(', ')} & ${firsts[firsts.length - 1]}`;
    return shared ? `${joined} ${list[0].split(/\s+/).slice(-1)[0]}` : joined;
}

const emptyDraft = (events: EventOption[]): Draft => ({
    id: null,
    name: '',
    members: [{ name: '' }],
    plusOnes: 0,
    phone: '',
    email: '',
    invitedEvents: events.map((e) => e.id),
});

export default function GuestDialog({ guest, open, onOpenChange, events, settings, onSaved, onRemove }: Props) {
    const [draft, setDraft] = useState<Draft>(emptyDraft(events));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [replies, setReplies] = useState<Record<string, Record<string, Reply | ''>>>({});
    const [meals, setMeals] = useState<Record<string, Record<string, string>>>({});
    const [replyError, setReplyError] = useState('');

    const allIds = events.map((e) => e.id);
    const label = (e: EventOption) => (e.group ? `${e.name} (${e.group})` : e.name);

    useEffect(() => {
        if (!open) return;
        setError('');
        setReplyError('');
        if (!guest) {
            setDraft(emptyDraft(events));
            return;
        }
        // Older invitations used the invitation name as the one person on it.
        const derived = householdName(guest.members.map((m) => m.name));
        setDraft({
            id: guest.id,
            name: guest.name === derived ? '' : guest.name,
            members: guest.members.length ? guest.members.map((m) => ({ id: m.id, name: m.name })) : [{ name: guest.name }],
            plusOnes: guest.plusOnes || 0,
            phone: guest.phone,
            email: guest.email,
            invitedEvents: (guest.invitedEvents || []).filter((id) => allIds.includes(id)),
        });
        setReplies(JSON.parse(JSON.stringify(guest.replies || {})));
        setMeals(JSON.parse(JSON.stringify(guest.meals || {})));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, guest]);

    const names = draft.members.map((m) => m.name.trim()).filter(Boolean);
    const autoName = householdName(names);

    const save = async (addAnother = false) => {
        if (names.length === 0 && !draft.name.trim()) return setError('Add at least one name.');
        if (allIds.length > 0 && draft.invitedEvents.length === 0) return setError('Pick at least one event.');
        if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) return setError('That email address doesn’t look right.');
        setSaving(true);
        setError('');
        const body = {
            name: draft.name.trim() || autoName,
            members: draft.members.filter((m) => m.name.trim()).map((m) => (m.id ? { id: m.id, name: m.name.trim() } : { name: m.name.trim() })),
            plusOnes: draft.plusOnes,
            phone: draft.phone.trim(),
            email: draft.email.trim(),
            invitedEvents: draft.invitedEvents,
        };
        try {
            const res = draft.id
                ? await authedFetch(`/api/rsvp/guests/${draft.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                : await authedFetch('/api/rsvp/guests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guests: [body] }) });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            await onSaved(addAnother);
            if (addAnother) setDraft(emptyDraft(events));
        } catch (err) {
            setError(err instanceof Error && err.message && !err.message.startsWith('HTTP') ? err.message : "That didn't save. Please try again.");
        }
        setSaving(false);
    };

    // Replies the couple records for the guest, per person per event.
    const replyPeople = guest
        ? [
              ...guest.members.map((m) => ({ id: m.id, name: m.name || guest.name, plusOne: false })),
              ...guest.plusOneGuests.map((p) => ({ id: p.id, name: p.name, plusOne: true })),
          ]
        : [];
    const invitedEvents = events.filter((e) => (guest?.invitedEvents || []).includes(e.id));
    const askMeal = (eventId: string) => !!settings.events[eventId]?.meals && settings.mealOptions.length > 0;

    const saveReplies = async () => {
        if (!guest) return;
        setSaving(true);
        setReplyError('');
        const out: Record<string, Record<string, Reply>> = {};
        const outMeals: Record<string, Record<string, string>> = {};
        invitedEvents.forEach((e) => {
            out[e.id] = {};
            outMeals[e.id] = {};
            replyPeople.forEach((p) => {
                const r = replies[e.id]?.[p.id];
                if (r) out[e.id][p.id] = r;
                if (r === 'yes' && meals[e.id]?.[p.id]) outMeals[e.id][p.id] = meals[e.id][p.id];
            });
        });
        try {
            const res = await authedFetch(`/api/rsvp/guests/${guest.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ replies: out, meals: outMeals, plusOneGuests: guest.plusOneGuests }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            await onSaved(false);
        } catch (err) {
            setReplyError(err instanceof Error && !err.message.startsWith('HTTP') ? err.message : "Those replies didn't save. Please try again.");
        }
        setSaving(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="font-serif text-2xl font-normal">{guest ? 'Edit invitation' : 'Add an invitation'}</DialogTitle>
                    <DialogDescription>One invitation per household. Guests find it on your website by any name on it.</DialogDescription>
                </DialogHeader>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        save();
                    }}
                >
                    <Field label="Who's invited" hint="Everyone in the household, one name each. Guests reply for each person.">
                        <div className="space-y-2">
                            {draft.members.map((m, i) => (
                                <div key={m.id || `new-${i}`} className="flex gap-2">
                                    <TextInput
                                        aria-label={`Person ${i + 1}`}
                                        placeholder={i === 0 ? 'First and last name' : 'Another person'}
                                        autoFocus={i === 0 && !guest}
                                        value={m.name}
                                        onChange={(e) => setDraft({ ...draft, members: draft.members.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)) })}
                                    />
                                    {draft.members.length > 1 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Remove ${m.name || `person ${i + 1}`}`}
                                            onClick={() => setDraft({ ...draft, members: draft.members.filter((_, n) => n !== i) })}
                                        >
                                            <X />
                                        </Button>
                                    )}
                                </div>
                            ))}
                            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft({ ...draft, members: [...draft.members, { name: '' }] })}>
                                <Plus /> Add a person
                            </Button>
                        </div>
                    </Field>

                    <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                        <Field label="Invitation name" htmlFor="guest-name" hint="How it's addressed. Left empty, we use the names above.">
                            <TextInput id="guest-name" placeholder={autoName || 'e.g. The Rivera Family'} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                        </Field>
                        <Field label="Plus-ones" htmlFor="guest-plus" hint="Guests name them.">
                            <Select id="guest-plus" value={draft.plusOnes} onChange={(e) => setDraft({ ...draft, plusOnes: parseInt(e.target.value) || 0 })}>
                                {[0, 1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>
                                        {n === 0 ? 'None' : `+${n}`}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Email" htmlFor="guest-email" hint="For RSVP reminders.">
                            <TextInput id="guest-email" type="email" value={draft.email} placeholder="name@example.com" onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
                        </Field>
                        <Field label="Phone" htmlFor="guest-phone" hint="Optional.">
                            <TextInput id="guest-phone" type="tel" value={draft.phone} placeholder="(555) 123-4567" onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
                        </Field>
                    </div>

                    {events.length > 0 && (
                        <Field label="Invited to">
                            <div className="flex flex-wrap gap-2">
                                {events.map((event) => {
                                    const on = draft.invitedEvents.includes(event.id);
                                    return (
                                        <button
                                            key={event.id}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() =>
                                                setDraft({
                                                    ...draft,
                                                    invitedEvents: on ? draft.invitedEvents.filter((id) => id !== event.id) : [...draft.invitedEvents, event.id],
                                                })
                                            }
                                            className={cn(
                                                'rounded-full border px-3 py-1.5 text-sm transition',
                                                on ? 'border-brand bg-brand-soft text-brand' : 'bg-card text-muted-foreground hover:border-foreground/30'
                                            )}
                                        >
                                            {label(event)}
                                        </button>
                                    );
                                })}
                            </div>
                        </Field>
                    )}

                    {error && (
                        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                            {error}
                        </p>
                    )}

                    <DialogFooter className="gap-2 pt-2 sm:justify-between">
                        {guest ? (
                            <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => onRemove(guest)}>
                                <Trash2 /> Remove
                            </Button>
                        ) : (
                            <Button type="button" variant="outline" disabled={saving} onClick={() => save(true)}>
                                Save &amp; add another
                            </Button>
                        )}
                        <Button type="submit" disabled={saving}>
                            {saving ? 'Saving…' : guest ? 'Save invitation' : 'Add invitation'}
                        </Button>
                    </DialogFooter>
                </form>

                {guest && invitedEvents.length > 0 && replyPeople.length > 0 && (
                    <div className="mt-2 space-y-3 border-t pt-4">
                        <div>
                            <p className="text-sm font-medium text-foreground">Replies</p>
                            <p className="text-sm text-muted-foreground">Record a reply for them, even after RSVPs close. Save the invitation first if you changed who&rsquo;s on it.</p>
                        </div>
                        {invitedEvents.map((e) => (
                            <div key={e.id} className="rounded-xl border p-3">
                                <p className="text-sm font-medium">{label(e)}</p>
                                <div className="mt-2 space-y-2">
                                    {replyPeople.map((p) => {
                                        const r = replies[e.id]?.[p.id] || '';
                                        return (
                                            <div key={p.id} className="grid grid-cols-[1fr_140px] items-center gap-2 text-sm">
                                                <span className="truncate">
                                                    {p.name}
                                                    {p.plusOne && <span className="text-muted-foreground"> (guest)</span>}
                                                </span>
                                                <Select
                                                    aria-label={`${p.name} at ${e.name}`}
                                                    value={r}
                                                    onChange={(ev) => setReplies((prev) => ({ ...prev, [e.id]: { ...prev[e.id], [p.id]: ev.target.value as Reply | '' } }))}
                                                >
                                                    <option value="">No reply</option>
                                                    <option value="yes">Attending</option>
                                                    <option value="no">Not attending</option>
                                                </Select>
                                                {r === 'yes' && askMeal(e.id) && (
                                                    <Select
                                                        aria-label={`Meal for ${p.name} at ${e.name}`}
                                                        className="col-span-2"
                                                        value={meals[e.id]?.[p.id] || ''}
                                                        onChange={(ev) => setMeals((prev) => ({ ...prev, [e.id]: { ...prev[e.id], [p.id]: ev.target.value } }))}
                                                    >
                                                        <option value="">Choose a meal</option>
                                                        {settings.mealOptions.map((m) => (
                                                            <option key={m} value={m}>
                                                                {m}
                                                            </option>
                                                        ))}
                                                    </Select>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                        {replyError && (
                            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                {replyError}
                            </p>
                        )}
                        <Button variant="outline" onClick={saveReplies} disabled={saving}>
                            {saving ? 'Saving…' : 'Save replies'}
                        </Button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
