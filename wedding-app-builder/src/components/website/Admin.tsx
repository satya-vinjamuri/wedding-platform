'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import TextBlast from '../utilities/TextBlast';
import { useRouter } from "next/navigation";
import { User } from 'lucide-react';

interface EventSummaryItem {
    eventName: string;
    confirmed: number;
    notResponded: number;
    notAttending: number;
}

interface Guest {
    id: string;
    name: string;
    phone: string;
    allowedGuests: number;
    invitedEvents: string[];
    rsvpStatus: 'pending' | 'confirmed' | 'declined';
    guestsAttending: number;
    eventResponses: Record<string, string>;
}

interface AdminProps {
    eventSummary: EventSummaryItem[];
    refreshRSVP: () => Promise<void>;
    slug: string;
    weddingEvents: { id: string; name: string }[];
    eventList: any[];
}

export default function Admin({ eventSummary, slug, weddingEvents, refreshRSVP, eventList }: AdminProps) {
    const router = useRouter();
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);

    // Guest-add form — replaces the old workflow where couples edited a
    // Google Sheet directly.
    const [guestName, setGuestName] = useState('');
    const [guestPhone, setGuestPhone] = useState('');
    const [allowedGuests, setAllowedGuests] = useState(1);
    const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
    const [addingGuest, setAddingGuest] = useState(false);
    const [addGuestMessage, setAddGuestMessage] = useState('');

    // Full guest list / table.
    const [guests, setGuests] = useState<Guest[]>([]);
    const [guestsLoading, setGuestsLoading] = useState(false);
    const [guestsError, setGuestsError] = useState('');

    // Search / filter.
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'declined'>('all');
    const [eventFilter, setEventFilter] = useState<string>('all');

    // Inline edit.
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editAllowedGuests, setEditAllowedGuests] = useState(1);
    const [editEvents, setEditEvents] = useState<string[]>([]);
    const [savingEdit, setSavingEdit] = useState(false);

    // CSV import.
    const [importing, setImporting] = useState(false);
    const [importMessage, setImportMessage] = useState('');

    const fetchGuests = async () => {
        if (!slug) return;
        setGuestsLoading(true);
        setGuestsError('');
        try {
            const res = await fetch(`/api/rsvp/guests?slug=${encodeURIComponent(slug)}`);
            const data = await res.json();
            setGuests(data.guests || []);
        } catch (err) {
            setGuestsError('Failed to load guest list.');
        }
        setGuestsLoading(false);
    };

    useEffect(() => {
        fetchGuests();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug]);

    const handleSendTextBlast = async () => {
        setSending(true);
        try {
            const res = await fetch('/api/sendTextBlast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message }),
            });
            await res.json();
            alert('Text blast sent!');
        } catch (err) {
            alert('Failed to send text blast.');
        }
        setSending(false);
    };

    const toggleEvent = (eventName: string) => {
        setSelectedEvents((prev) =>
            prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName]
        );
    };

    const handleAddGuest = async () => {
        if (!guestName.trim() || !guestPhone.trim() || selectedEvents.length === 0) {
            setAddGuestMessage('Name, phone, and at least one event are required.');
            return;
        }

        setAddingGuest(true);
        setAddGuestMessage('');
        try {
            const res = await fetch('/api/rsvp/guests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slug,
                    guests: [{
                        name: guestName.trim(),
                        phone: guestPhone.trim(),
                        allowedGuests,
                        invitedEvents: selectedEvents,
                    }],
                }),
            });

            if (!res.ok) throw new Error('Failed to add guest');

            setAddGuestMessage(`Added ${guestName.trim()} to the guest list.`);
            setGuestName('');
            setGuestPhone('');
            setAllowedGuests(1);
            setSelectedEvents([]);
            await Promise.all([refreshRSVP(), fetchGuests()]);
        } catch (err) {
            setAddGuestMessage('Failed to add guest. Please try again.');
        }
        setAddingGuest(false);
    };

    const startEdit = (guest: Guest) => {
        setEditingId(guest.id);
        setEditName(guest.name);
        setEditPhone(guest.phone);
        setEditAllowedGuests(guest.allowedGuests || 1);
        setEditEvents(guest.invitedEvents || []);
    };

    const cancelEdit = () => {
        setEditingId(null);
    };

    const toggleEditEvent = (eventName: string) => {
        setEditEvents((prev) =>
            prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName]
        );
    };

    const saveEdit = async () => {
        if (!editingId) return;
        setSavingEdit(true);
        try {
            const res = await fetch(`/api/rsvp/guests/${editingId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slug,
                    name: editName.trim(),
                    phone: editPhone.trim(),
                    allowedGuests: editAllowedGuests,
                    invitedEvents: editEvents,
                }),
            });
            if (!res.ok) throw new Error('Failed to update guest');
            setEditingId(null);
            await Promise.all([refreshRSVP(), fetchGuests()]);
        } catch (err) {
            alert('Failed to update guest. Please try again.');
        }
        setSavingEdit(false);
    };

    const handleDeleteGuest = async (guest: Guest) => {
        if (!confirm(`Remove ${guest.name} from the guest list?`)) return;
        try {
            const res = await fetch(`/api/rsvp/guests/${guest.id}?slug=${encodeURIComponent(slug)}`, {
                method: 'DELETE',
            });
            if (!res.ok && res.status !== 204) throw new Error('Failed to delete guest');
            await Promise.all([refreshRSVP(), fetchGuests()]);
        } catch (err) {
            alert('Failed to remove guest. Please try again.');
        }
    };

    // Parses a CSV with header row: name,phone,allowedGuests,invitedEvents
    // (invitedEvents is a single field with events separated by "|" or ";").
    const parseGuestCSV = (text: string) => {
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length === 0) return [];

        const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
        const nameIdx = header.indexOf('name');
        const phoneIdx = header.indexOf('phone');
        const allowedIdx = header.indexOf('allowedguests');
        const eventsIdx = header.indexOf('invitedevents');

        return lines.slice(1).map((line) => {
            const cols = line.split(',').map((c) => c.trim());
            const eventsRaw = eventsIdx >= 0 ? cols[eventsIdx] || '' : '';
            return {
                name: nameIdx >= 0 ? cols[nameIdx] || '' : '',
                phone: phoneIdx >= 0 ? cols[phoneIdx] || '' : '',
                allowedGuests: allowedIdx >= 0 ? parseInt(cols[allowedIdx]) || 1 : 1,
                invitedEvents: eventsRaw
                    .split(/[|;]/)
                    .map((e) => e.trim())
                    .filter(Boolean),
            };
        }).filter((g) => g.name && g.phone);
    };

    const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImporting(true);
        setImportMessage('');
        try {
            const text = await file.text();
            const parsed = parseGuestCSV(text);

            if (parsed.length === 0) {
                setImportMessage('No valid guest rows found. Expected columns: name, phone, allowedGuests, invitedEvents.');
                setImporting(false);
                e.target.value = '';
                return;
            }

            const res = await fetch('/api/rsvp/guests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slug, guests: parsed }),
            });

            if (!res.ok) throw new Error('Import failed');

            setImportMessage(`Imported ${parsed.length} guest${parsed.length === 1 ? '' : 's'}.`);
            await Promise.all([refreshRSVP(), fetchGuests()]);
        } catch (err) {
            setImportMessage('Failed to import guest list. Please check the file format and try again.');
        }
        setImporting(false);
        e.target.value = '';
    };

    const handleExportCSV = () => {
        const header = ['name', 'phone', 'allowedGuests', 'invitedEvents', 'rsvpStatus', 'guestsAttending'];
        const rows = guests.map((g) => [
            g.name,
            g.phone,
            String(g.allowedGuests ?? ''),
            (g.invitedEvents || []).join('|'),
            g.rsvpStatus,
            String(g.guestsAttending ?? ''),
        ]);
        const csv = [header, ...rows].map((r) => r.map((v) => `"${(v ?? '').toString().replace(/"/g, '""')}"`).join(',')).join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `guest-list-${slug || 'export'}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const filteredGuests = useMemo(() => {
        return guests.filter((g) => {
            if (search.trim() && !g.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
            if (statusFilter !== 'all' && g.rsvpStatus !== statusFilter) return false;
            if (eventFilter !== 'all' && !(g.invitedEvents || []).includes(eventFilter)) return false;
            return true;
        });
    }, [guests, search, statusFilter, eventFilter]);

    return (
        <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-8 text-[#1A1A1A]">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-3xl font-extrabold text-[#D14D72]">Site Settings</h1>
                <Button
                    variant="outline"
                    className="text-black border border-gray-500 hover:bg-gray-100 text-sm font-bold"
                    onClick={() => {
                        router.push("/designer-settings");
                    }}
                >
                    <User size={16} className="mr-2" /> Account
                </Button>
            </div>

            {/* Text Blast */}
            <TextBlast onSend={handleSendTextBlast} groups={eventList} />

            {/* Add Guest */}
            <div className="space-y-4 border border-black rounded-md p-4">
                <h2 className="text-xl font-semibold">Add Guest</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                        type="text"
                        placeholder="Guest name"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        className="border border-gray-400 rounded-md px-3 py-2"
                    />
                    <input
                        type="tel"
                        placeholder="Phone number"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        className="border border-gray-400 rounded-md px-3 py-2"
                    />
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium">Allowed guests</label>
                        <input
                            type="number"
                            min={1}
                            value={allowedGuests}
                            onChange={(e) => setAllowedGuests(parseInt(e.target.value) || 1)}
                            className="border border-gray-400 rounded-md px-3 py-2 w-20"
                        />
                    </div>
                </div>
                {weddingEvents.length > 0 && (
                    <div>
                        <p className="text-sm font-medium mb-1">Invited to:</p>
                        <div className="flex flex-wrap gap-3">
                            {weddingEvents.map((event) => (
                                <label key={event.id} className="flex items-center gap-1 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={selectedEvents.includes(event.name)}
                                        onChange={() => toggleEvent(event.name)}
                                    />
                                    {event.name}
                                </label>
                            ))}
                        </div>
                    </div>
                )}
                <Button
                    onClick={handleAddGuest}
                    disabled={addingGuest}
                    className="bg-black text-white font-bold"
                >
                    {addingGuest ? 'Adding…' : 'Add Guest'}
                </Button>
                {addGuestMessage && <p className="text-sm">{addGuestMessage}</p>}

                <div className="border-t border-gray-300 pt-3 flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-sm font-medium">
                        Bulk import (CSV: name, phone, allowedGuests, invitedEvents)
                    </label>
                    <input
                        type="file"
                        accept=".csv"
                        onChange={handleImportCSV}
                        disabled={importing}
                        className="text-sm"
                    />
                </div>
                {importMessage && <p className="text-sm">{importMessage}</p>}
            </div>

            {/* RSVP Viewer */}
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">View RSVP Summary</h2>
                <div className="flex flex-col sm:flex-row items-start sm:items-center ml-[-20px]">
                    <Button
                        variant="outline"
                        onClick={refreshRSVP}
                        className="w-full border border-black font-bold sm:w-auto sm:mx-4 mb-2 sm:mb-0"
                    >
                        Refresh RSVP Data
                    </Button>
                </div>

                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm border border-black rounded-md">
                        <thead className="bg-gray-100 border-b border-black">
                            <tr className='border-b border-black'>
                                <th className="px-4 py-2 text-left text-pink-700 border-r border-black">Event</th>
                                <th className="px-4 py-2 text-left border-r border-black">Attending</th>
                                <th className="px-4 py-2 text-left border-r border-black">Not Attending</th>
                                <th className="px-4 py-2 text-left border-r border-black">No Response</th>
                            </tr>
                        </thead>
                        <tbody className="border-r border-black">
                            {eventSummary.map((item, idx) => (
                                <tr key={idx} className="border-t border-black">
                                    <td className="px-4 py-2 font-bold text-pink-700 border-r border-black">{item.eventName}</td>
                                    <td className="px-4 py-2 border-r border-black">{item.confirmed}</td>
                                    <td className="px-4 py-2 border-r border-black">{item.notAttending}</td>
                                    <td className="px-4 py-2 border-r border-black">{item.notResponded}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Guest List */}
            <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <h2 className="text-xl font-semibold">Guest List</h2>
                    <Button
                        variant="outline"
                        onClick={handleExportCSV}
                        disabled={guests.length === 0}
                        className="border border-black font-bold"
                    >
                        Export CSV
                    </Button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                    <input
                        type="text"
                        placeholder="Search by name"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="border border-gray-400 rounded-md px-3 py-2 flex-1"
                    />
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as any)}
                        className="border border-gray-400 rounded-md px-3 py-2"
                    >
                        <option value="all">All statuses</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="declined">Declined</option>
                        <option value="pending">Pending</option>
                    </select>
                    <select
                        value={eventFilter}
                        onChange={(e) => setEventFilter(e.target.value)}
                        className="border border-gray-400 rounded-md px-3 py-2"
                    >
                        <option value="all">All events</option>
                        {weddingEvents.map((event) => (
                            <option key={event.id} value={event.name}>{event.name}</option>
                        ))}
                    </select>
                </div>

                {guestsLoading && <p className="text-sm text-gray-500">Loading guests…</p>}
                {guestsError && <p className="text-sm text-red-600">{guestsError}</p>}

                {!guestsLoading && !guestsError && (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm border border-black rounded-md">
                            <thead className="bg-gray-100 border-b border-black">
                                <tr>
                                    <th className="px-3 py-2 text-left border-r border-black">Name</th>
                                    <th className="px-3 py-2 text-left border-r border-black">Phone</th>
                                    <th className="px-3 py-2 text-left border-r border-black">Allowed</th>
                                    <th className="px-3 py-2 text-left border-r border-black">Invited Events</th>
                                    <th className="px-3 py-2 text-left border-r border-black">Status</th>
                                    <th className="px-3 py-2 text-left border-r border-black">Attending</th>
                                    <th className="px-3 py-2 text-left">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredGuests.map((guest) => (
                                    <tr key={guest.id} className="border-t border-black align-top">
                                        {editingId === guest.id ? (
                                            <>
                                                <td className="px-3 py-2 border-r border-black">
                                                    <input
                                                        value={editName}
                                                        onChange={(e) => setEditName(e.target.value)}
                                                        className="border border-gray-400 rounded px-2 py-1 w-full"
                                                    />
                                                </td>
                                                <td className="px-3 py-2 border-r border-black">
                                                    <input
                                                        value={editPhone}
                                                        onChange={(e) => setEditPhone(e.target.value)}
                                                        className="border border-gray-400 rounded px-2 py-1 w-full"
                                                    />
                                                </td>
                                                <td className="px-3 py-2 border-r border-black">
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        value={editAllowedGuests}
                                                        onChange={(e) => setEditAllowedGuests(parseInt(e.target.value) || 1)}
                                                        className="border border-gray-400 rounded px-2 py-1 w-16"
                                                    />
                                                </td>
                                                <td className="px-3 py-2 border-r border-black">
                                                    <div className="flex flex-col gap-1">
                                                        {weddingEvents.map((event) => (
                                                            <label key={event.id} className="flex items-center gap-1 text-xs">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={editEvents.includes(event.name)}
                                                                    onChange={() => toggleEditEvent(event.name)}
                                                                />
                                                                {event.name}
                                                            </label>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2 border-r border-black text-xs text-gray-500">{guest.rsvpStatus}</td>
                                                <td className="px-3 py-2 border-r border-black text-xs text-gray-500">{guest.guestsAttending}</td>
                                                <td className="px-3 py-2">
                                                    <div className="flex gap-2">
                                                        <Button
                                                            onClick={saveEdit}
                                                            disabled={savingEdit}
                                                            className="bg-black text-white text-xs px-2 py-1"
                                                        >
                                                            {savingEdit ? 'Saving…' : 'Save'}
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            onClick={cancelEdit}
                                                            className="text-xs px-2 py-1 border border-black"
                                                        >
                                                            Cancel
                                                        </Button>
                                                    </div>
                                                </td>
                                            </>
                                        ) : (
                                            <>
                                                <td className="px-3 py-2 border-r border-black font-medium">{guest.name}</td>
                                                <td className="px-3 py-2 border-r border-black">{guest.phone}</td>
                                                <td className="px-3 py-2 border-r border-black">{guest.allowedGuests}</td>
                                                <td className="px-3 py-2 border-r border-black">{(guest.invitedEvents || []).join(', ')}</td>
                                                <td className="px-3 py-2 border-r border-black capitalize">{guest.rsvpStatus}</td>
                                                <td className="px-3 py-2 border-r border-black">{guest.guestsAttending}</td>
                                                <td className="px-3 py-2">
                                                    <div className="flex gap-2">
                                                        <Button
                                                            variant="outline"
                                                            onClick={() => startEdit(guest)}
                                                            className="text-xs px-2 py-1 border border-black"
                                                        >
                                                            Edit
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            onClick={() => handleDeleteGuest(guest)}
                                                            className="text-xs px-2 py-1 border border-red-600 text-red-600 hover:bg-red-50"
                                                        >
                                                            Delete
                                                        </Button>
                                                    </div>
                                                </td>
                                            </>
                                        )}
                                    </tr>
                                ))}
                                {filteredGuests.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-3 py-4 text-center text-gray-500">
                                            No guests match your filters.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
