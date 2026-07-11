'use client';

import { useState } from 'react';

interface Guest {
    id: string;
    name: string;
    allowedGuests: number;
    invitedEvents: string[];
    rsvpStatus: 'pending' | 'confirmed' | 'declined';
    guestsAttending: number;
    eventResponses: Record<string, string>;
}

export default function RSVPForm({ slug }: { slug: string }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const [isFound, setIsFound] = useState(false);
    const [isConfirmed, setIsConfirmed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [guest, setGuest] = useState<Guest | null>(null);
    const [selectedGuestCount, setSelectedGuestCount] = useState(1);
    const [eventRSVPChoices, setEventRSVPChoices] = useState<Record<string, string>>({});
    const [smsOptIn, setSmsOptIn] = useState(false);

    const lookupGuest = async () => {
        setLoading(true);
        setIsFound(false);
        setStatusMessage('');

        try {
            const res = await fetch(
                `/api/rsvp/lookup?slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}&phone=${encodeURIComponent(phone)}`
            );
            const data = await res.json();

            if (!res.ok) {
                setStatusMessage(data.error || 'Guest not found. Please check your details.');
                return;
            }

            const found: Guest = data;
            const invitedEvents = found.invitedEvents?.length ? found.invitedEvents : [];
            const choices: Record<string, string> = {};
            invitedEvents.forEach((e) => (choices[e] = found.eventResponses?.[e] || ''));

            setGuest(found);
            setIsFound(true);
            setSelectedGuestCount(found.guestsAttending || 1);
            setEventRSVPChoices(choices);
        } catch (err) {
            setStatusMessage('Error looking up guest.');
        } finally {
            setLoading(false);
        }
    };

    const submitRSVP = async () => {
        if (!guest) return;

        const confirmedEvents = Object.entries(eventRSVPChoices)
            .filter(([_, val]) => val === 'yes')
            .map(([key]) => key);

        const payload = {
            slug,
            guestId: guest.id,
            eventResponses: eventRSVPChoices,
            guestsAttending: confirmedEvents.length > 0 ? selectedGuestCount : 0,
            smsOptIn,
        };

        try {
            const res = await fetch('/api/rsvp/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                setStatusMessage('Failed to submit RSVP. Please try again.');
                return;
            }

            setIsConfirmed(true);
        } catch (err) {
            setStatusMessage('Failed to submit RSVP. Please try again.');
        }
    };

    return (
        <div className="max-w-2xl mx-auto p-8 font-sans text-gray-800 bg-white shadow-xl rounded-3xl transition-all duration-300">
            <h1 className="text-3xl font-bold mb-8 text-center tracking-wide">RSVP</h1>

            {loading ? (
                <div className="text-center text-gray-500">Loading...</div>
            ) : (
                <>
                    {!isFound && (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                lookupGuest();
                            }}
                            className="space-y-5"
                        >
                            <input
                                type="text"
                                placeholder="Full Name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full px-4 py-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-pink-400 focus:outline-none text-lg"
                                required
                            />
                            <input
                                type="tel"
                                placeholder="Phone Number"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className="w-full px-4 py-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-pink-400 focus:outline-none text-lg"
                                required
                            />
                            <button
                                type="submit"
                                className="w-full bg-black hover:bg-gray-800 text-white py-3 rounded-md font-semibold transition"
                            >
                                Look Up Invitation
                            </button>
                            {statusMessage && (
                                <p className="text-center text-red-600 font-medium">{statusMessage}</p>
                            )}
                        </form>
                    )}

                    {isFound && guest && !isConfirmed && (
                        <div className="space-y-6 mt-6">
                            <p className="text-xl font-semibold text-center">
                                {guest.name.trim()} {guest.allowedGuests > 1 ? 'and family' : ''}
                            </p>

                            {guest.invitedEvents.map((event) => (
                                <div key={event} className="bg-gray-50 rounded-lg p-4 shadow-sm">
                                    <p className="font-medium mb-2">Will you attend <span className="italic">{event}</span>?</p>
                                    <div className="flex gap-6">
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="radio"
                                                name={event}
                                                value="yes"
                                                checked={eventRSVPChoices[event] === 'yes'}
                                                onChange={() =>
                                                    setEventRSVPChoices((prev) => ({
                                                        ...prev,
                                                        [event]: 'yes',
                                                    }))
                                                }
                                            />
                                            Yes
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="radio"
                                                name={event}
                                                value="no"
                                                checked={eventRSVPChoices[event] === 'no'}
                                                onChange={() =>
                                                    setEventRSVPChoices((prev) => ({
                                                        ...prev,
                                                        [event]: 'no',
                                                    }))
                                                }
                                            />
                                            No
                                        </label>
                                    </div>
                                </div>
                            ))}

                            <div>
                                <label className="block mb-1 font-medium">Guests Attending</label>
                                <select
                                    className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-pink-400"
                                    value={selectedGuestCount}
                                    onChange={(e) => setSelectedGuestCount(parseInt(e.target.value))}
                                >
                                    {Array.from({ length: guest.allowedGuests }, (_, i) => i + 1).map((num) => (
                                        <option key={num} value={num}>
                                            {num}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <input
                                    type="checkbox"
                                    required
                                    id="sms-reminder"
                                    className="mr-2"
                                    checked={smsOptIn}
                                    onChange={(e) => setSmsOptIn(e.target.checked)}
                                />
                                <label htmlFor="sms-reminder" className="font-medium">
                                    I agree to receive wedding reminders and updates via SMS.
                                </label>
                            </div>
                            {statusMessage && (
                                <p className="text-center text-red-600 font-medium">{statusMessage}</p>
                            )}
                            <button
                                className="w-full bg-pink-600 hover:bg-pink-700 text-white py-3 rounded-md font-bold transition"
                                onClick={submitRSVP}
                                disabled={Object.values(eventRSVPChoices).every((v) => v === '')}
                            >
                                Submit RSVP
                            </button>
                        </div>
                    )}

                    {isConfirmed && (
                        <div className="text-center mt-10 space-y-4">
                            <p className="text-lg font-semibold text-green-700">
                                ✅ Thank you for confirming your RSVP!
                            </p>
                            <button
                                className="bg-gray-100 hover:bg-gray-200 text-black px-4 py-2 rounded-md"
                                onClick={() => {
                                    setIsConfirmed(false);
                                    setEventRSVPChoices({});
                                }}
                            >
                                Change RSVP
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
