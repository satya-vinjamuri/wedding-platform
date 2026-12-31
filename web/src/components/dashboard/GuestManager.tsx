'use client';

// Guest list and RSVP tracking. Each row is one invitation: a household of
// named people, plus any plus-one seats. Guests find it on the website by
// any name on it and reply for each person.

import { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, RefreshCw, Search, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { authedFetch } from '@/lib/authedFetch';
import { Card, EmptyState, IconButton, PageHeader, Select, TextInput } from '@/components/dashboard/ui';
import { downloadCSV } from '@/lib/guestImport';
import { rsvpClosed, type EventSummaryItem, type GuestRecord, type RsvpSettings } from '@/lib/rsvpTypes';
import { cn } from '@/lib/utils';
import GuestDialog from './GuestDialog';
import GuestImport from './GuestImport';
import RemoveGuestsDialog, { type RemoveRequest } from './RemoveGuestsDialog';
import RsvpReminders from './RsvpReminders';

type RsvpStatus = GuestRecord['rsvpStatus'];

interface GuestManagerProps {
    eventSummary: EventSummaryItem[];
    refreshRSVP: () => Promise<void>;
    slug: string;
    // Every event on the schedule; `group` names the side for side events.
    weddingEvents: { id: string; name: string; group?: string }[];
    settings: RsvpSettings;
    siteUrl: string | null;
    deadline?: string;
    coupleNames: string;
}

const STATUS: Record<RsvpStatus, { label: string; className: string }> = {
    confirmed: { label: 'Attending', className: 'bg-success/10 text-success' },
    declined: { label: 'Declined', className: 'bg-destructive/10 text-destructive' },
    pending: { label: 'Awaiting reply', className: 'bg-muted text-muted-foreground' },
};

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
    return (
        <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 font-serif text-3xl tabular-nums text-foreground">{value}</p>
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export default function GuestManager({ eventSummary, slug, weddingEvents, refreshRSVP, settings, siteUrl, deadline, coupleNames }: GuestManagerProps) {
    const [guests, setGuests] = useState<GuestRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState('');

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | RsvpStatus>('all');
    const [eventFilter, setEventFilter] = useState<string>('all');

    const [editing, setEditing] = useState<GuestRecord | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);

    // Taking invitations back off the list: the ones ticked, a whole import,
    // or all of them, always after a confirm step.
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [removeRequest, setRemoveRequest] = useState<RemoveRequest | null>(null);

    const fetchGuests = async () => {
        setLoading(true);
        setLoadError('');
        try {
            const res = await authedFetch('/api/rsvp/guests');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const list: GuestRecord[] = data.guests || [];
            setGuests(list);
            // Keep an open invitation in step with what was saved.
            setEditing((cur) => (cur ? list.find((g) => g.id === cur.id) || null : cur));
        } catch (err) {
            console.error('Failed to load guests:', err);
            setLoadError("We couldn't load your guest list. Please try again.");
        }
        setLoading(false);
    };

    const refreshAll = () => Promise.all([refreshRSVP(), fetchGuests()]);

    useEffect(() => {
        fetchGuests();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const allEventIds = weddingEvents.map((e) => e.id);
    const eventLabel = (id: string) => {
        const e = weddingEvents.find((ev) => ev.id === id);
        return e ? (e.group ? `${e.name} (${e.group})` : e.name) : '';
    };
    const eventsText = (g: GuestRecord) =>
        allEventIds.length > 1 && allEventIds.every((id) => (g.invitedEvents || []).includes(id))
            ? 'All events'
            : (g.invitedEvents || []).map(eventLabel).filter(Boolean).join(', ') || '—';
    const peopleText = (g: GuestRecord) => {
        const names = g.members.map((m) => m.name).filter(Boolean);
        const shown = names.length > 1 || (names[0] && names[0] !== g.name) ? names.join(', ') : '';
        return [shown, g.plusOnes ? `+${g.plusOnes}` : ''].filter(Boolean).join(' ');
    };
    const partyText = (g: GuestRecord) => (g.rsvpStatus === 'confirmed' ? `${g.guestsAttending} of ${g.allowedGuests}` : String(g.allowedGuests));

    const openAdd = () => {
        setEditing(null);
        setDialogOpen(true);
    };
    const openEdit = (g: GuestRecord) => {
        setEditing(g);
        setDialogOpen(true);
    };

    // Keep the selection to invitations still on the list.
    useEffect(() => {
        setSelected((prev) => {
            const ids = new Set(guests.map((g) => g.id));
            const next = new Set([...prev].filter((id) => ids.has(id)));
            return next.size === prev.size ? prev : next;
        });
    }, [guests]);

    const toggle = (id: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    // Each spreadsheet import, newest first by appearance, with its size.
    const imports = useMemo(() => {
        const byId = new Map<string, { id: string; name: string; count: number }>();
        guests.forEach((g) => {
            const b = g.importBatch;
            if (!b) return;
            const entry = byId.get(b.id) || { id: b.id, name: b.name || 'Spreadsheet', count: 0 };
            entry.count++;
            byId.set(b.id, entry);
        });
        return [...byId.values()];
    }, [guests]);

    const removeMany = async ({ all, guests: chosen }: RemoveRequest) => {
        try {
            const res = await authedFetch('/api/rsvp/guests/remove', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(all ? { all: true } : { ids: chosen.map((g) => g.id) }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            const n = typeof data.removed === 'number' ? data.removed : chosen.length;
            toast.success(`Removed ${n} invitation${n === 1 ? '' : 's'}`);
            setSelected(new Set());
            setRemoveRequest(null);
            await refreshAll();
        } catch (err) {
            console.error('Failed to remove guests:', err);
            toast.error("We couldn't remove those invitations. Please try again.");
        }
    };

    const removeGuest = async (guest: GuestRecord) => {
        if (!window.confirm(`Remove ${guest.name} from the guest list?`)) return;
        try {
            const res = await authedFetch(`/api/rsvp/guests/${guest.id}`, { method: 'DELETE' });
            if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
            setDialogOpen(false);
            await refreshAll();
        } catch (err) {
            console.error('Failed to remove guest:', err);
            toast.error("We couldn't remove that invitation. Please try again.");
        }
    };

    // One row per person, with each event's reply and meal: ready for the
    // caterer, and it imports back in (rows grouped by Household).
    const exportCSV = () => {
        const mealEvents = weddingEvents.filter((e) => settings.events[e.id]?.meals);
        const header = ['Household', 'Name', 'Plus-one', 'Email', 'Phone', ...weddingEvents.map((e) => eventLabel(e.id)), ...mealEvents.map((e) => `${eventLabel(e.id)} meal`)];
        const rows: string[][] = [];
        guests.forEach((g) => {
            const people = [...g.members.map((m) => ({ ...m, plusOne: false })), ...g.plusOneGuests.map((p) => ({ ...p, plusOne: true }))];
            people.forEach((p, i) => {
                rows.push([
                    g.name,
                    p.name || g.name,
                    p.plusOne ? 'yes' : '',
                    i === 0 ? g.email : '',
                    i === 0 ? g.phone : '',
                    ...weddingEvents.map((e) => {
                        if (!(g.invitedEvents || []).includes(e.id)) return '';
                        const r = g.replies?.[e.id]?.[p.id];
                        return r === 'yes' ? 'attending' : r === 'no' ? 'declined' : 'invited';
                    }),
                    ...mealEvents.map((e) => g.meals?.[e.id]?.[p.id] || ''),
                ]);
            });
        });
        downloadCSV(`guest-list-${slug || 'export'}.csv`, [header, ...rows]);
    };

    const filtered = useMemo(
        () =>
            guests.filter((g) => {
                const q = search.trim().toLowerCase();
                const haystack = [g.name, g.phone, g.email, ...g.members.map((m) => m.name)].join(' ').toLowerCase();
                if (q && !haystack.includes(q)) return false;
                if (statusFilter !== 'all' && g.rsvpStatus !== statusFilter) return false;
                if (eventFilter !== 'all' && !(g.invitedEvents || []).includes(eventFilter)) return false;
                return true;
            }),
        [guests, search, statusFilter, eventFilter]
    );

    const allShownSelected = filtered.length > 0 && filtered.every((g) => selected.has(g.id));
    const someShownSelected = filtered.some((g) => selected.has(g.id));

    const totals = useMemo(() => {
        const people = guests.reduce((n, g) => n + g.members.length, 0);
        const seats = guests.reduce((n, g) => n + (g.allowedGuests || 0), 0);
        const attending = guests.filter((g) => g.rsvpStatus === 'confirmed').reduce((n, g) => n + (g.guestsAttending || 0), 0);
        const replied = guests.filter((g) => g.rsvpStatus !== 'pending').length;
        return { people, seats, attending, replied, awaiting: guests.length - replied };
    }, [guests]);

    return (
        <div>
            <PageHeader
                eyebrow="Guests"
                title="Guests & RSVPs"
                description="One invitation per household. Guests find theirs on your website by searching for their name."
                actions={
                    <>
                        <Button variant="outline" onClick={() => setImportOpen(true)}>
                            <Upload /> Import
                        </Button>
                        <Button onClick={openAdd}>
                            <UserPlus /> Add invitation
                        </Button>
                    </>
                }
            />

            <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Stat label="Invitations" value={guests.length} hint={`${totals.people} people · ${totals.seats} seats`} />
                    <Stat label="Attending" value={totals.attending} hint="most at any one event" />
                    <Stat label="Replied" value={totals.replied} hint={guests.length ? `${Math.round((totals.replied / guests.length) * 100)}% of invitations` : undefined} />
                    <Stat label="Awaiting reply" value={totals.awaiting} />
                </div>

                {eventSummary.length > 0 && guests.length > 0 && (
                    <Card
                        title="By event"
                        actions={
                            <Button variant="ghost" size="sm" onClick={refreshAll}>
                                <RefreshCw /> Refresh
                            </Button>
                        }
                    >
                        <div className="space-y-4">
                            {eventSummary.map((item) => {
                                const total = item.confirmed + item.notAttending + item.notResponded || 1;
                                const meals = Object.entries(item.meals || {});
                                return (
                                    <div key={item.eventId || item.eventName}>
                                        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                                            <span className="font-medium text-foreground">{item.eventName}</span>
                                            <span className="text-muted-foreground">
                                                <span className="text-success">{item.confirmed} attending</span> · {item.notAttending} declined · {item.notResponded} no reply
                                            </span>
                                        </div>
                                        <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                                            <div className="bg-success" style={{ width: `${(item.confirmed / total) * 100}%` }} />
                                            <div className="bg-destructive/60" style={{ width: `${(item.notAttending / total) * 100}%` }} />
                                        </div>
                                        {item.askMeal && (
                                            <p className="mt-1.5 text-xs text-muted-foreground">
                                                Meals: {meals.length ? meals.map(([m, n]) => `${m} ${n}`).join(' · ') : 'none chosen yet'}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                )}

                <Card
                    title="Guest list"
                    padded={false}
                    actions={
                        <div className="flex gap-1">
                            <Button variant="ghost" size="sm" onClick={exportCSV} disabled={guests.length === 0}>
                                <Download /> Export
                            </Button>
                            {guests.length > 0 && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => setRemoveRequest({ all: true, guests })}
                                >
                                    <Trash2 /> Remove all
                                </Button>
                            )}
                        </div>
                    }
                >
                    {guests.length > 0 && (
                        <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:px-6">
                            <div className="relative flex-1">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <TextInput aria-label="Search guests" placeholder="Search names, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
                            </div>
                            <Select aria-label="Filter by reply" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | RsvpStatus)} className="sm:w-44">
                                <option value="all">Any reply</option>
                                <option value="confirmed">Attending</option>
                                <option value="declined">Declined</option>
                                <option value="pending">Awaiting reply</option>
                            </Select>
                            {weddingEvents.length > 0 && (
                                <Select aria-label="Filter by event" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} className="sm:w-44">
                                    <option value="all">All events</option>
                                    {weddingEvents.map((event) => (
                                        <option key={event.id} value={event.id}>
                                            {eventLabel(event.id)}
                                        </option>
                                    ))}
                                </Select>
                            )}
                        </div>
                    )}

                    {guests.length > 0 && (selected.size > 0 || imports.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-5 py-3 text-sm sm:px-6" data-testid="selection-bar">
                            {imports.length > 0 && (
                                <Select
                                    aria-label="Select an import"
                                    value=""
                                    onChange={(e) => {
                                        const id = e.target.value;
                                        if (id) setSelected(new Set(guests.filter((g) => g.importBatch?.id === id).map((g) => g.id)));
                                    }}
                                    className="sm:w-64"
                                >
                                    <option value="">Select everything from an import…</option>
                                    {imports.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name} ({b.count})
                                        </option>
                                    ))}
                                </Select>
                            )}
                            {selected.size > 0 && (
                                <>
                                    <span className="font-medium text-foreground">{selected.size} selected</span>
                                    <Button
                                        size="sm"
                                        variant="destructive"
                                        onClick={() => setRemoveRequest({ all: false, guests: guests.filter((g) => selected.has(g.id)) })}
                                    >
                                        <Trash2 /> Remove selected
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                                        Clear selection
                                    </Button>
                                </>
                            )}
                        </div>
                    )}

                    {loading && guests.length === 0 ? (
                        <p className="px-6 py-10 text-center text-sm text-muted-foreground">Loading your guests…</p>
                    ) : loadError ? (
                        <div className="px-6 py-10 text-center text-sm">
                            <p className="text-destructive">{loadError}</p>
                            <Button variant="outline" size="sm" className="mt-3" onClick={fetchGuests}>
                                Try again
                            </Button>
                        </div>
                    ) : guests.length === 0 ? (
                        <div className="p-5 sm:p-6">
                            <EmptyState
                                icon={<Users size={20} />}
                                title="Your guest list is empty"
                                description="Add invitations one at a time, or import the list you already have from Excel, Google Sheets or Numbers."
                                action={
                                    <div className="flex flex-wrap justify-center gap-2">
                                        <Button onClick={openAdd}>
                                            <Plus /> Add an invitation
                                        </Button>
                                        <Button variant="outline" onClick={() => setImportOpen(true)}>
                                            <Upload /> Import a list
                                        </Button>
                                    </div>
                                }
                            />
                        </div>
                    ) : filtered.length === 0 ? (
                        <p className="px-6 py-10 text-center text-sm text-muted-foreground">No guests match these filters.</p>
                    ) : (
                        <>
                            {/* Phones: one card per invitation, so nothing hides off-screen. */}
                            <ul className="divide-y sm:hidden">
                                {filtered.map((g) => (
                                    <li key={g.id} className="flex items-start gap-3 px-5 py-4">
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${g.name}`}
                                            checked={selected.has(g.id)}
                                            onChange={() => toggle(g.id)}
                                            className="mt-1 size-4 shrink-0 accent-[rgb(var(--brand))]"
                                        />
                                        <button type="button" onClick={() => openEdit(g)} className="min-w-0 flex-1 text-left">
                                            <p className="font-medium text-foreground">{g.name}</p>
                                            {peopleText(g) && <p className="text-xs text-muted-foreground">{peopleText(g)}</p>}
                                            <p className="mt-1.5 text-xs text-muted-foreground">
                                                {eventsText(g)} · {g.rsvpStatus === 'confirmed' ? `${partyText(g)} coming` : `Party of ${g.allowedGuests}`}
                                            </p>
                                            <span className={cn('mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS[g.rsvpStatus]?.className)}>
                                                {STATUS[g.rsvpStatus]?.label ?? g.rsvpStatus}
                                            </span>
                                        </button>
                                        <div className="flex shrink-0 gap-1">
                                            <IconButton label={`Edit ${g.name}`} onClick={() => openEdit(g)}>
                                                <Pencil size={15} />
                                            </IconButton>
                                            <IconButton label={`Remove ${g.name}`} tone="danger" onClick={() => removeGuest(g)}>
                                                <Trash2 size={15} />
                                            </IconButton>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            <div className="hidden overflow-x-auto sm:block">
                                <table className="w-full min-w-[640px] text-sm">
                                    <thead>
                                        <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                                            <th className="w-10 py-3 pl-6">
                                                <input
                                                    type="checkbox"
                                                    aria-label={allShownSelected ? 'Unselect all shown' : 'Select all shown'}
                                                    checked={allShownSelected}
                                                    ref={(el) => {
                                                        if (el) el.indeterminate = someShownSelected && !allShownSelected;
                                                    }}
                                                    onChange={() =>
                                                        setSelected((prev) => {
                                                            const next = new Set(prev);
                                                            filtered.forEach((g) => (allShownSelected ? next.delete(g.id) : next.add(g.id)));
                                                            return next;
                                                        })
                                                    }
                                                    className="size-4 accent-[rgb(var(--brand))]"
                                                />
                                            </th>
                                            <th className="px-3 py-3 font-medium">Invitation</th>
                                            <th className="px-3 py-3 font-medium">Events</th>
                                            <th className="px-3 py-3 font-medium">Reply</th>
                                            <th className="px-3 py-3 text-right font-medium">Party</th>
                                            <th className="w-24 px-6 py-3" />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {filtered.map((g) => (
                                            <tr key={g.id} className={cn('group hover:bg-muted/40', selected.has(g.id) && 'bg-muted/40')}>
                                                <td className="py-3 pl-6">
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Select ${g.name}`}
                                                        checked={selected.has(g.id)}
                                                        onChange={() => toggle(g.id)}
                                                        className="size-4 accent-[rgb(var(--brand))]"
                                                    />
                                                </td>
                                                <td className="px-3 py-3">
                                                    <button type="button" onClick={() => openEdit(g)} className="text-left">
                                                        <p className="font-medium text-foreground">{g.name}</p>
                                                        {peopleText(g) && <p className="text-xs text-muted-foreground">{peopleText(g)}</p>}
                                                    </button>
                                                </td>
                                                <td className="px-3 py-3 text-muted-foreground">{eventsText(g)}</td>
                                                <td className="px-3 py-3">
                                                    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS[g.rsvpStatus]?.className)}>
                                                        {STATUS[g.rsvpStatus]?.label ?? g.rsvpStatus}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">{partyText(g)}</td>
                                                <td className="px-6 py-3">
                                                    <div className="flex justify-end gap-1 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                                        <IconButton label={`Edit ${g.name}`} onClick={() => openEdit(g)}>
                                                            <Pencil size={15} />
                                                        </IconButton>
                                                        <IconButton label={`Remove ${g.name}`} tone="danger" onClick={() => removeGuest(g)}>
                                                            <Trash2 size={15} />
                                                        </IconButton>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </Card>

                <RsvpReminders guests={guests} siteUrl={siteUrl} deadline={deadline} coupleNames={coupleNames} closed={rsvpClosed(deadline, settings)} />
            </div>

            <GuestDialog
                guest={editing}
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                events={weddingEvents}
                settings={settings}
                onRemove={removeGuest}
                onSaved={async (addAnother) => {
                    await refreshAll();
                    toast.success('Saved');
                    if (!addAnother) setDialogOpen(false);
                }}
            />

            <RemoveGuestsDialog request={removeRequest} onCancel={() => setRemoveRequest(null)} onConfirm={removeMany} />

            <GuestImport open={importOpen} onOpenChange={setImportOpen} weddingEvents={weddingEvents} onImported={refreshAll} />
        </div>
    );
}
