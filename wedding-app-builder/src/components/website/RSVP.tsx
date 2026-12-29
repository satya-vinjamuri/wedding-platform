'use client';

// Guest RSVP on the wedding site. A guest finds their invitation with the
// name and phone number the couple has for them, then replies yes or no to
// every event they're invited to.

import { useState } from 'react';

type Reply = 'yes' | 'no' | '';

interface InvitedEvent {
    id: string;
    name: string;
    date?: string;
    startTime?: string;
    location?: string;
    response?: string;
}

interface Guest {
    id: string;
    name: string;
    allowedGuests: number;
    invitedEvents: string[];
    events?: InvitedEvent[];
    rsvpStatus: 'pending' | 'confirmed' | 'declined';
    guestsAttending: number;
    eventResponses: Record<string, string>;
    smsOptIn?: boolean;
}

// The events to ask about. Older servers send only event names, so fall back
// to those, keyed by name.
function eventsOf(guest: Guest): InvitedEvent[] {
    if (Array.isArray(guest.events) && guest.events.length > 0) return guest.events;
    return (guest.invitedEvents || []).map((name) => ({ id: name, name, response: guest.eventResponses?.[name] }));
}

function formatWhen(event: InvitedEvent) {
    const parts: string[] = [];
    if (event.date) {
        const d = new Date(`${event.date}T00:00:00`);
        if (!isNaN(d.getTime())) parts.push(d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
    }
    if (event.startTime) {
        const [h, m] = event.startTime.split(':').map(Number);
        if (!isNaN(h)) {
            const t = new Date();
            t.setHours(h, m || 0);
            parts.push(t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
        }
    }
    if (event.location) parts.push(event.location);
    return parts.join(' · ');
}

export default function RSVPForm({ slug }: { slug: string }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [isConfirmed, setIsConfirmed] = useState(false);
    const [guest, setGuest] = useState<Guest | null>(null);
    const [events, setEvents] = useState<InvitedEvent[]>([]);
    const [choices, setChoices] = useState<Record<string, Reply>>({});
    const [guestCount, setGuestCount] = useState(1);
    const [smsOptIn, setSmsOptIn] = useState(false);

    const showGuest = (found: Guest) => {
        const list = eventsOf(found);
        const next: Record<string, Reply> = {};
        list.forEach((e) => {
            const r = e.response;
            next[e.id] = r === 'yes' || r === 'no' ? r : '';
        });
        setGuest(found);
        setEvents(list);
        setChoices(next);
        setGuestCount(Math.min(Math.max(found.guestsAttending || 1, 1), Math.max(found.allowedGuests || 1, 1)));
        setSmsOptIn(!!found.smsOptIn);
    };

    const lookupGuest = async () => {
        setLoading(true);
        setStatusMessage('');
        try {
            const res = await fetch(
                `/api/rsvp/lookup?slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(name.trim())}&phone=${encodeURIComponent(phone.trim())}`
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setStatusMessage(data.error || "We couldn't find your invitation. Please check your details.");
                return;
            }
            showGuest(data as Guest);
        } catch {
            setStatusMessage("We couldn't reach the server. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const unanswered = events.filter((e) => !choices[e.id]);
    const anyYes = events.some((e) => choices[e.id] === 'yes');
    const allowed = Math.max(guest?.allowedGuests || 1, 1);

    const submitRSVP = async () => {
        if (!guest || unanswered.length > 0) return;
        setSubmitting(true);
        setStatusMessage('');
        try {
            const res = await fetch('/api/rsvp/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slug,
                    guestId: guest.id,
                    eventResponses: choices,
                    guestsAttending: anyYes ? guestCount : 0,
                    smsOptIn,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setStatusMessage(data.error || "Your RSVP didn't go through. Please try again.");
                return;
            }
            // Keep the answers on screen so "Change my reply" starts from them.
            if (data && data.id) showGuest(data as Guest);
            setIsConfirmed(true);
        } catch {
            setStatusMessage("Your RSVP didn't go through. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const inputClass =
        'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10';

    return (
        <div className="mx-auto max-w-2xl rounded-3xl bg-white p-6 font-sans text-gray-800 shadow-xl sm:p-8">
            <h1 className="mb-2 text-center text-3xl font-semibold tracking-wide">RSVP</h1>

            {!guest && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        lookupGuest();
                    }}
                    className="mt-6 space-y-4"
                >
                    <p className="text-center text-sm text-gray-500">
                        Enter your name and phone number as the couple has them to find your invitation.
                    </p>
                    <input
                        type="text"
                        autoComplete="name"
                        placeholder="Your name"
                        aria-label="Your name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={inputClass}
                        required
                    />
                    <input
                        type="tel"
                        autoComplete="tel"
                        placeholder="Phone number"
                        aria-label="Phone number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={inputClass}
                        required
                    />
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-xl bg-gray-900 py-3 font-semibold text-white transition hover:bg-gray-800 disabled:opacity-60"
                    >
                        {loading ? 'Looking…' : 'Find my invitation'}
                    </button>
                    {statusMessage && (
                        <p role="alert" className="text-center font-medium text-red-600">
                            {statusMessage}
                        </p>
                    )}
                </form>
            )}

            {guest && !isConfirmed && (
                <div className="mt-6 space-y-6">
                    <div className="text-center">
                        <p className="text-xl font-semibold">{guest.name.trim()}</p>
                        <p className="mt-1 text-sm text-gray-500">
                            {events.length > 1 ? 'Let us know for each event.' : 'Let us know if you can make it.'}
                            {allowed > 1 && ` Your invitation is for up to ${allowed} people.`}
                        </p>
                    </div>

                    <div className="space-y-3">
                        {events.map((event) => {
                            const when = formatWhen(event);
                            return (
                                <fieldset key={event.id} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                                    <legend className="sr-only">{event.name}</legend>
                                    <p className="font-medium">{event.name}</p>
                                    {when && <p className="mt-0.5 text-sm text-gray-500">{when}</p>}
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        {(['yes', 'no'] as const).map((value) => {
                                            const on = choices[event.id] === value;
                                            return (
                                                <label
                                                    key={value}
                                                    className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                                                        on
                                                            ? value === 'yes'
                                                                ? 'border-gray-900 bg-gray-900 text-white'
                                                                : 'border-gray-500 bg-gray-200 text-gray-900'
                                                            : 'border-gray-300 bg-white hover:border-gray-500'
                                                    }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        className="sr-only"
                                                        name={`rsvp-${event.id}`}
                                                        value={value}
                                                        checked={on}
                                                        onChange={() => setChoices((prev) => ({ ...prev, [event.id]: value }))}
                                                    />
                                                    {value === 'yes' ? 'Joyfully accept' : 'Regretfully decline'}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                            );
                        })}
                    </div>

                    {anyYes && allowed > 1 && (
                        <div>
                            <label htmlFor="rsvp-count" className="mb-1 block font-medium">
                                How many of you are coming?
                            </label>
                            <select
                                id="rsvp-count"
                                className={inputClass}
                                value={guestCount}
                                onChange={(e) => setGuestCount(parseInt(e.target.value))}
                            >
                                {Array.from({ length: allowed }, (_, i) => i + 1).map((num) => (
                                    <option key={num} value={num}>
                                        {num}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-0.5" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} />
                        <span>Send me reminders and updates about the wedding by text message.</span>
                    </label>

                    {statusMessage && (
                        <p role="alert" className="text-center font-medium text-red-600">
                            {statusMessage}
                        </p>
                    )}

                    <button
                        type="button"
                        className="w-full rounded-xl bg-gray-900 py-3 font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={submitRSVP}
                        disabled={submitting || unanswered.length > 0}
                    >
                        {submitting ? 'Sending…' : 'Send RSVP'}
                    </button>
                    {unanswered.length > 0 && events.length > 1 && (
                        <p className="text-center text-xs text-gray-500">
                            Reply to every event to send your RSVP ({unanswered.length} left).
                        </p>
                    )}
                    <button
                        type="button"
                        className="w-full text-sm text-gray-500 underline-offset-4 hover:underline"
                        onClick={() => {
                            setGuest(null);
                            setStatusMessage('');
                        }}
                    >
                        Not you? Look up another invitation
                    </button>
                </div>
            )}

            {guest && isConfirmed && (
                <div className="mt-8 space-y-4 text-center">
                    <p className="text-lg font-semibold text-green-700">
                        {anyYes ? 'Thank you! We can’t wait to celebrate with you.' : 'Thank you for letting us know. You’ll be missed.'}
                    </p>
                    <ul className="mx-auto max-w-sm space-y-1 text-sm text-gray-600">
                        {events.map((e) => (
                            <li key={e.id}>
                                {e.name}: {choices[e.id] === 'yes' ? 'Attending' : 'Not attending'}
                            </li>
                        ))}
                        {anyYes && allowed > 1 && <li>Party of {guestCount}</li>}
                    </ul>
                    <button
                        type="button"
                        className="rounded-xl bg-gray-100 px-4 py-2 text-gray-900 hover:bg-gray-200"
                        onClick={() => setIsConfirmed(false)}
                    >
                        Change my reply
                    </button>
                </div>
            )}
        </div>
    );
}
