'use client';

// Guest list and RSVP tracking. Guests find their invitation on the site by
// name and phone number, so both must match what the couple enters here.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pencil, Plus, RefreshCw, Search, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { authedFetch } from '@/lib/authedFetch';
import { Card, EmptyState, Field, IconButton, PageHeader, Select, TextInput } from '@/components/dashboard/ui';
import { cn } from '@/lib/utils';

interface EventSummaryItem {
    eventId: string;
    eventName: string;
    confirmed: number;
    notResponded: number;
    notAttending: number;
}

type RsvpStatus = 'pending' | 'confirmed' | 'declined';

interface Guest {
    id: string;
    name: string;
    phone: string;
    allowedGuests: number;
    invitedEvents: string[]; // event ids
    rsvpStatus: RsvpStatus;
    guestsAttending: number;
    eventResponses: Record<string, string>;
}

interface GuestManagerProps {
    eventSummary: EventSummaryItem[];
    refreshRSVP: () => Promise<void>;
    slug: string;
    // Every event on the schedule; `group` names the side for side events.
    weddingEvents: { id: string; name: string; group?: string }[];
}

type Draft = { id: string | null; name: string; phone: string; allowedGuests: number; invitedEvents: string[] };

const STATUS: Record<RsvpStatus, { label: string; className: string }> = {
    confirmed: { label: 'Attending', className: 'bg-success/10 text-success' },
    declined: { label: 'Declined', className: 'bg-destructive/10 text-destructive' },
    pending: { label: 'Awaiting reply', className: 'bg-muted text-muted-foreground' },
};

// Splits CSV text into rows of fields. Handles quoted fields (with commas,
// quotes and line breaks inside), Windows line endings and the byte-order
// mark Excel adds to "CSV UTF-8" files.
function parseCSVRows(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    const src = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (quoted) {
            if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
            else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') { row.push(field); field = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && src[i + 1] === '\n') i++;
            row.push(field); rows.push(row); row = []; field = '';
        } else field += c;
    }
    row.push(field);
    rows.push(row);
    return rows.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f.length > 0));
}

// Column headings, matched loosely: "Allowed Guests", "allowed_guests" and
// "allowedGuests" all work.
const headingKey = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '');

// Reads a guest list CSV with a header row: name, phone, allowedGuests,
// invitedEvents (event names separated by "|" or ";", empty for every event).
// Event names become event ids; unknown names are dropped. This also reads
// the file Export makes, so a list can be exported, edited and imported again.
function parseGuestCSV(text: string, events: { id: string; name: string }[]) {
    const idFor = (key: string) => {
        const k = key.toLowerCase();
        return events.find((e) => e.id === key)?.id || events.find((e) => e.name.trim().toLowerCase() === k)?.id;
    };
    const rows = parseCSVRows(text);
    if (rows.length === 0) return [];

    const header = rows[0].map(headingKey);
    const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
    const nameIdx = col('name', 'guestname', 'guest');
    const phoneIdx = col('phone', 'phonenumber', 'mobile', 'cell');
    const allowedIdx = col('allowedguests', 'guests', 'partysize', 'seats');
    const eventsIdx = col('invitedevents', 'events');

    return rows
        .slice(1)
        .map((cols) => {
            const eventsRaw = eventsIdx >= 0 ? cols[eventsIdx] || '' : '';
            const picked = eventsRaw
                .split(/[|;]/)
                .map((e) => idFor(e.trim()))
                .filter((id): id is string => !!id);
            return {
                name: nameIdx >= 0 ? cols[nameIdx] || '' : '',
                phone: phoneIdx >= 0 ? cols[phoneIdx] || '' : '',
                allowedGuests: allowedIdx >= 0 ? parseInt(cols[allowedIdx]) || 1 : 1,
                // A blank (or unrecognised) cell invites the guest to every event.
                invitedEvents: picked.length > 0 ? picked : events.map((e) => e.id),
            };
        })
        .filter((g) => g.name && g.phone);
}

// Turns rows into a CSV file and downloads it. The byte-order mark makes
// Excel open accented names correctly.
function downloadCSV(filename: string, rows: string[][]) {
    const csv = rows.map((r) => r.map((v) => `"${(v ?? '').toString().replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
    return (
        <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 font-serif text-3xl tabular-nums text-foreground">{value}</p>
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export default function GuestManager({ eventSummary, slug, weddingEvents, refreshRSVP }: GuestManagerProps) {
    const [guests, setGuests] = useState<Guest[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState('');

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | RsvpStatus>('all');
    const [eventFilter, setEventFilter] = useState<string>('all');

    const [draft, setDraft] = useState<Draft | null>(null);
    const [draftError, setDraftError] = useState('');
    const [saving, setSaving] = useState(false);

    const [importing, setImporting] = useState(false);
    const [importHelpOpen, setImportHelpOpen] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);

    const fetchGuests = async () => {
        setLoading(true);
        setLoadError('');
        try {
            const res = await authedFetch('/api/rsvp/guests');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            setGuests(data.guests || []);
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

    const openAdd = () => {
        setDraftError('');
        setDraft({ id: null, name: '', phone: '', allowedGuests: 1, invitedEvents: allEventIds });
    };
    const openEdit = (g: Guest) => {
        setDraftError('');
        setDraft({ id: g.id, name: g.name, phone: g.phone, allowedGuests: g.allowedGuests || 1, invitedEvents: (g.invitedEvents || []).filter((id) => allEventIds.includes(id)) });
    };

    const saveDraft = async (addAnother = false) => {
        if (!draft) return;
        const name = draft.name.trim();
        const phone = draft.phone.trim();
        if (!name || !phone) return setDraftError('Add a name and phone number. Guests use both to find their invitation.');
        if (allEventIds.length > 0 && draft.invitedEvents.length === 0) return setDraftError('Pick at least one event.');

        setSaving(true);
        try {
            const body = { name, phone, allowedGuests: draft.allowedGuests, invitedEvents: draft.invitedEvents };
            const res = draft.id
                ? await authedFetch(`/api/rsvp/guests/${draft.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                  })
                : await authedFetch('/api/rsvp/guests', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ guests: [{ name, phone, allowedGuests: draft.allowedGuests, invitedEvents: draft.invitedEvents }] }),
                  });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            toast.success(draft.id ? `Updated ${name}` : `Added ${name}`);
            await refreshAll();
            if (addAnother) openAdd();
            else setDraft(null);
        } catch (err) {
            console.error('Failed to save guest:', err);
            setDraftError("That didn't save. Please try again.");
        }
        setSaving(false);
    };

    const removeGuest = async (guest: Guest) => {
        if (!window.confirm(`Remove ${guest.name} from the guest list?`)) return;
        try {
            const res = await authedFetch(`/api/rsvp/guests/${guest.id}`, { method: 'DELETE' });
            if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
            setDraft(null);
            await refreshAll();
        } catch (err) {
            console.error('Failed to remove guest:', err);
            toast.error("We couldn't remove that guest. Please try again.");
        }
    };

    const importCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setImporting(true);
        setImportHelpOpen(false);
        try {
            const parsed = parseGuestCSV(await file.text(), weddingEvents);
            if (parsed.length === 0) {
                toast.error('No guests found. Use the template: each guest needs a name and a phone number. Save the file as CSV.');
            } else {
                const res = await authedFetch('/api/rsvp/guests', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ guests: parsed }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                toast.success(`Imported ${parsed.length} guest${parsed.length === 1 ? '' : 's'}`);
                await refreshAll();
            }
        } catch (err) {
            console.error('Import failed:', err);
            toast.error("The import didn't work. Check the file and try again.");
        }
        setImporting(false);
    };

    const exportCSV = () => {
        const header = ['name', 'phone', 'allowedGuests', 'invitedEvents', 'rsvpStatus', 'guestsAttending'];
        const rows = guests.map((g) => [
            g.name,
            g.phone,
            String(g.allowedGuests ?? ''),
            (g.invitedEvents || []).map((id) => weddingEvents.find((e) => e.id === id)?.name).filter(Boolean).join('|'),
            g.rsvpStatus,
            String(g.guestsAttending ?? ''),
        ]);
        downloadCSV(`guest-list-${slug || 'export'}.csv`, [header, ...rows]);
    };

    // A ready-to-fill template with two example rows, using this wedding's
    // own event names so the invitedEvents column is easy to copy.
    const downloadTemplate = () => {
        const names = weddingEvents.map((e) => e.name).filter(Boolean);
        const someEvents = names.slice(0, 2).join('|');
        downloadCSV('guest-list-template.csv', [
            ['name', 'phone', 'allowedGuests', 'invitedEvents'],
            ['Jordan & Sam Rivera', '(555) 123-4567', '2', ''],
            ['Taylor Kim', '555-987-6543', '1', someEvents],
        ]);
    };

    const filtered = useMemo(
        () =>
            guests.filter((g) => {
                const q = search.trim().toLowerCase();
                if (q && !g.name.toLowerCase().includes(q) && !(g.phone || '').includes(q)) return false;
                if (statusFilter !== 'all' && g.rsvpStatus !== statusFilter) return false;
                if (eventFilter !== 'all' && !(g.invitedEvents || []).includes(eventFilter)) return false;
                return true;
            }),
        [guests, search, statusFilter, eventFilter]
    );

    const totals = useMemo(() => {
        const seats = guests.reduce((n, g) => n + (g.allowedGuests || 0), 0);
        const attending = guests.filter((g) => g.rsvpStatus === 'confirmed').reduce((n, g) => n + (g.guestsAttending || 0), 0);
        const replied = guests.filter((g) => g.rsvpStatus !== 'pending').length;
        return { seats, attending, replied, awaiting: guests.length - replied };
    }, [guests]);

    return (
        <div>
            <PageHeader
                eyebrow="Guests"
                title="Guests & RSVPs"
                description="Guests find their invitation with their name and phone number, so enter both the way they'll type them."
                actions={
                    <>
                        <input ref={fileInput} type="file" accept=".csv" className="sr-only" onChange={importCSV} />
                        <Button variant="outline" onClick={() => setImportHelpOpen(true)} disabled={importing}>
                            <Upload /> {importing ? 'Importing…' : 'Import'}
                        </Button>
                        <Button onClick={openAdd}>
                            <UserPlus /> Add guest
                        </Button>
                    </>
                }
            />

            <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Stat label="Invitations" value={guests.length} hint={`${totals.seats} seats in total`} />
                    <Stat label="Attending" value={totals.attending} hint="people, including plus-ones" />
                    <Stat label="Replied" value={totals.replied} hint={guests.length ? `${Math.round((totals.replied / guests.length) * 100)}% of invitations` : undefined} />
                    <Stat label="Awaiting reply" value={totals.awaiting} />
                </div>

                {eventSummary.length > 0 && (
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
                        <Button variant="ghost" size="sm" onClick={exportCSV} disabled={guests.length === 0}>
                            <Download /> Export
                        </Button>
                    }
                >
                    {guests.length > 0 && (
                        <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:px-6">
                            <div className="relative flex-1">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <TextInput aria-label="Search guests" placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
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
                                description="Add guests one at a time, or import your whole list from Google Sheets or Excel. Press Import for a template and step-by-step instructions."
                                action={
                                    <Button onClick={openAdd}>
                                        <Plus /> Add your first guest
                                    </Button>
                                }
                            />
                        </div>
                    ) : filtered.length === 0 ? (
                        <p className="px-6 py-10 text-center text-sm text-muted-foreground">No guests match these filters.</p>
                    ) : (
                        <>
                        {/* Phones: one card per guest, so nothing hides off-screen. */}
                        <ul className="divide-y sm:hidden">
                            {filtered.map((g) => (
                                <li key={g.id} className="flex items-start gap-3 px-5 py-4">
                                    <button type="button" onClick={() => openEdit(g)} className="min-w-0 flex-1 text-left">
                                        <p className="font-medium text-foreground">{g.name}</p>
                                        <p className="text-xs text-muted-foreground">{g.phone}</p>
                                        <p className="mt-1.5 text-xs text-muted-foreground">
                                            {allEventIds.length > 1 && allEventIds.every((id) => (g.invitedEvents || []).includes(id))
                                                ? 'All events'
                                                : (g.invitedEvents || []).map(eventLabel).filter(Boolean).join(', ') || '—'}
                                            {' · '}
                                            {g.rsvpStatus === 'confirmed' ? `${g.guestsAttending} of ${g.allowedGuests} coming` : `Party of ${g.allowedGuests}`}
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
                                        <th className="px-6 py-3 font-medium">Guest</th>
                                        <th className="px-3 py-3 font-medium">Events</th>
                                        <th className="px-3 py-3 font-medium">Reply</th>
                                        <th className="px-3 py-3 text-right font-medium">Party</th>
                                        <th className="w-24 px-6 py-3" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {filtered.map((g) => (
                                        <tr key={g.id} className="group hover:bg-muted/40">
                                            <td className="px-6 py-3">
                                                <button type="button" onClick={() => openEdit(g)} className="text-left">
                                                    <p className="font-medium text-foreground">{g.name}</p>
                                                    <p className="text-xs text-muted-foreground">{g.phone}</p>
                                                </button>
                                            </td>
                                            <td className="px-3 py-3 text-muted-foreground">
                                                {allEventIds.length > 1 && allEventIds.every((id) => (g.invitedEvents || []).includes(id))
                                                    ? 'All events'
                                                    : (g.invitedEvents || []).map(eventLabel).filter(Boolean).join(', ') || '—'}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS[g.rsvpStatus]?.className)}>
                                                    {STATUS[g.rsvpStatus]?.label ?? g.rsvpStatus}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                                                {g.rsvpStatus === 'confirmed' ? `${g.guestsAttending} of ${g.allowedGuests}` : g.allowedGuests}
                                            </td>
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
            </div>

            <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="font-serif text-2xl font-normal">{draft?.id ? 'Edit guest' : 'Add a guest'}</DialogTitle>
                        <DialogDescription>One invitation per household. Plus-ones are counted in the party size.</DialogDescription>
                    </DialogHeader>
                    {draft && (
                        <form
                            className="space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                saveDraft();
                            }}
                        >
                            <Field label="Name" htmlFor="guest-name" hint="The name this guest will type to find their invitation, e.g. Sam Lee.">
                                <TextInput id="guest-name" autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                            </Field>
                            <div className="grid grid-cols-[1fr_120px] gap-3">
                                <Field label="Phone" htmlFor="guest-phone">
                                    <TextInput id="guest-phone" type="tel" value={draft.phone} placeholder="(555) 123-4567" onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
                                </Field>
                                <Field label="Party size" htmlFor="guest-allowed">
                                    <TextInput
                                        id="guest-allowed"
                                        type="number"
                                        min={1}
                                        value={draft.allowedGuests}
                                        onChange={(e) => setDraft({ ...draft, allowedGuests: Math.max(1, parseInt(e.target.value) || 1) })}
                                    />
                                </Field>
                            </div>
                            {weddingEvents.length > 0 && (
                                <Field label="Invited to">
                                    <div className="flex flex-wrap gap-2">
                                        {weddingEvents.map((event) => {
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
                                                    {eventLabel(event.id)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </Field>
                            )}
                            {draftError && (
                                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                    {draftError}
                                </p>
                            )}
                            <DialogFooter className="gap-2 pt-2 sm:justify-between">
                                {draft.id ? (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                        onClick={() => {
                                            const g = guests.find((x) => x.id === draft.id);
                                            if (g) removeGuest(g);
                                        }}
                                    >
                                        <Trash2 /> Remove
                                    </Button>
                                ) : (
                                    <Button type="button" variant="outline" disabled={saving} onClick={() => saveDraft(true)}>
                                        Save &amp; add another
                                    </Button>
                                )}
                                <Button type="submit" disabled={saving}>
                                    {saving ? 'Saving…' : draft.id ? 'Save guest' : 'Add guest'}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={importHelpOpen} onOpenChange={setImportHelpOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Import your guest list</DialogTitle>
                        <DialogDescription>
                            Fill in the template in Google Sheets or Excel, save it as a CSV file, and upload it here.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-5 text-sm">
                        <div>
                            <Button variant="outline" onClick={downloadTemplate}>
                                <Download /> Download the template
                            </Button>
                            <p className="mt-2 text-muted-foreground">One row per invitation. Keep the first row (the column names) as it is.</p>
                        </div>

                        <div className="overflow-hidden rounded-xl border">
                            <table className="w-full text-left">
                                <tbody className="divide-y">
                                    <tr>
                                        <th className="w-36 bg-muted/40 px-3 py-2 align-top font-medium">name</th>
                                        <td className="px-3 py-2 text-muted-foreground">How guests will type their name, e.g. &ldquo;Jordan &amp; Sam Rivera&rdquo;. Required.</td>
                                    </tr>
                                    <tr>
                                        <th className="bg-muted/40 px-3 py-2 align-top font-medium">phone</th>
                                        <td className="px-3 py-2 text-muted-foreground">Their mobile number, any format. Guests use it to find their invitation. Required.</td>
                                    </tr>
                                    <tr>
                                        <th className="bg-muted/40 px-3 py-2 align-top font-medium">allowedGuests</th>
                                        <td className="px-3 py-2 text-muted-foreground">How many people this invitation covers, including the guest. Leave empty for 1.</td>
                                    </tr>
                                    <tr>
                                        <th className="bg-muted/40 px-3 py-2 align-top font-medium">invitedEvents</th>
                                        <td className="px-3 py-2 text-muted-foreground">
                                            Leave empty to invite them to everything. Otherwise list event names separated by <code className="rounded bg-muted px-1">|</code>
                                            {weddingEvents.length > 0 && (
                                                <>
                                                    , spelled as on your schedule:{' '}
                                                    {weddingEvents.map((e) => e.name).filter(Boolean).join(', ')}
                                                </>
                                            )}
                                            .
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div>
                            <p className="font-medium">Google Sheets</p>
                            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
                                <li>Open a new sheet, then File &rarr; Import &rarr; Upload and choose the template.</li>
                                <li>Pick &ldquo;Replace current sheet&rdquo; and fill in one row per invitation.</li>
                                <li>File &rarr; Download &rarr; Comma-separated values (.csv).</li>
                            </ol>
                        </div>

                        <div>
                            <p className="font-medium">Excel</p>
                            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
                                <li>Open the template in Excel and fill in one row per invitation.</li>
                                <li>File &rarr; Save As, and choose &ldquo;CSV UTF-8 (Comma delimited) (.csv)&rdquo;.</li>
                                <li>If Excel warns that some features will be lost, choose Keep Current Format.</li>
                            </ol>
                        </div>

                        <p className="text-muted-foreground">
                            Already have a list? Export it from this page, edit it the same way, and import it again. Importing adds guests; it
                            doesn&rsquo;t remove or replace the ones already here.
                        </p>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setImportHelpOpen(false)}>
                            Cancel
                        </Button>
                        <Button onClick={() => fileInput.current?.click()} disabled={importing}>
                            <Upload /> {importing ? 'Importing…' : 'Choose CSV file'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
