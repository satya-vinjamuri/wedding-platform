'use client';

// Guest RSVP on the wedding site.
// 1. The guest types their first and last name. Every invitation with that
//    name on it is shown (nicknames count: Bob finds Robert), and they pick theirs.
// 2. They reply for each person on the invitation, for each event they're
//    invited to, choose a meal where the couple asks, and name any plus-one
//    the invitation allows. Nobody else can be added.
// 3. After the RSVP deadline the replies are shown but can't be changed.

import { useMemo, useState } from 'react';
import type { Invitation, InvitationEvent, InvitationMatch, InvitationPerson, Reply } from '@/lib/rsvpTypes';

type Replies = Record<string, Record<string, Reply | ''>>;
type Meals = Record<string, Record<string, string>>;

function formatWhen(event: InvitationEvent) {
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

function formatDeadline(deadline: string) {
    const d = new Date(`${deadline}T00:00:00`);
    return isNaN(d.getTime()) ? deadline : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

const inputClass =
    'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10';
const primaryButton =
    'w-full rounded-xl bg-gray-900 py-3 font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50';
const linkButton = 'w-full text-sm text-gray-500 underline-offset-4 hover:underline';

export default function RSVPForm({ weddingId }: { weddingId: string }) {
    const [step, setStep] = useState<'search' | 'pick' | 'reply' | 'done'>('search');
    const [name, setName] = useState('');
    const [matches, setMatches] = useState<InvitationMatch[]>([]);
    const [invite, setInvite] = useState<Invitation | null>(null);
    const [replies, setReplies] = useState<Replies>({});
    const [meals, setMeals] = useState<Meals>({});
    const [plusOneNames, setPlusOneNames] = useState<Record<string, string>>({});
    const [smsOptIn, setSmsOptIn] = useState(false);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);

    const members = useMemo(() => (invite?.people || []).filter((p) => !p.plusOne), [invite]);
    const seats = useMemo(() => (invite?.people || []).filter((p) => p.plusOne), [invite]);
    const anyPlusOneEvent = !!invite?.events.some((e) => e.plusOnes);

    // People to ask about at one event: everyone named, plus each plus-one
    // seat the guest has put a name to, where the event allows plus-ones.
    const peopleAt = (event: InvitationEvent): InvitationPerson[] => [
        ...members,
        ...(event.plusOnes ? seats.filter((s) => (plusOneNames[s.id] || '').trim()) : []),
    ];
    const displayName = (p: InvitationPerson) => (p.plusOne ? (plusOneNames[p.id] || '').trim() || 'Your guest' : p.name || invite?.name || 'Guest');

    const show = (found: Invitation) => {
        const r: Replies = {};
        const m: Meals = {};
        found.events.forEach((e) => {
            r[e.id] = { ...e.replies };
            m[e.id] = { ...e.meals };
        });
        const names: Record<string, string> = {};
        found.people.filter((p) => p.plusOne).forEach((p) => (names[p.id] = p.name || ''));
        setInvite(found);
        setReplies(r);
        setMeals(m);
        setPlusOneNames(names);
        setSmsOptIn(!!found.smsOptIn);
        setMessage('');
        // Already replied, or too late to change: start from the summary.
        setStep(found.locked || found.rsvpStatus !== 'pending' ? 'done' : 'reply');
    };

    const openInvitation = async (guestId: string) => {
        setBusy(true);
        setMessage('');
        try {
            const res = await fetch(`/api/rsvp/invitation?weddingId=${encodeURIComponent(weddingId)}&guestId=${encodeURIComponent(guestId)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return setMessage(data.error || "We couldn't open that invitation. Please try again.");
            show(data as Invitation);
        } catch {
            setMessage("We couldn't reach the server. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const search = async () => {
        setBusy(true);
        setMessage('');
        try {
            const res = await fetch(`/api/rsvp/find?weddingId=${encodeURIComponent(weddingId)}&name=${encodeURIComponent(name.trim())}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return setMessage(data.error || "We couldn't find your invitation. Please check the spelling.");
            const found: InvitationMatch[] = data.matches || [];
            if (found.length === 1) {
                await openInvitation(found[0].id);
                return;
            }
            setMatches(found);
            setStep('pick');
        } catch {
            setMessage("We couldn't reach the server. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const setReply = (eventId: string, personId: string, value: Reply) =>
        setReplies((prev) => ({ ...prev, [eventId]: { ...prev[eventId], [personId]: value } }));
    const setMeal = (eventId: string, personId: string, value: string) =>
        setMeals((prev) => ({ ...prev, [eventId]: { ...prev[eventId], [personId]: value } }));

    // "Everyone's coming": yes for everyone named (and every named plus-one)
    // at every event. "No one can make it" is the reverse.
    const setAll = (value: Reply) => {
        if (!invite) return;
        const next: Replies = {};
        invite.events.forEach((e) => {
            next[e.id] = {};
            peopleAt(e).forEach((p) => (next[e.id][p.id] = value));
        });
        setReplies(next);
    };

    // What still needs an answer before the reply can be sent.
    const missing = useMemo(() => {
        if (!invite) return [] as string[];
        const out: string[] = [];
        invite.events.forEach((e) => {
            peopleAt(e).forEach((p) => {
                const r = replies[e.id]?.[p.id];
                if (!r && !p.plusOne) out.push(`${displayName(p)} · ${e.name}`);
                if (r === 'yes' && e.askMeal && !meals[e.id]?.[p.id]) out.push(`${displayName(p)}'s meal · ${e.name}`);
            });
        });
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invite, replies, meals, plusOneNames]);

    const anyYes = invite?.events.some((e) => peopleAt(e).some((p) => replies[e.id]?.[p.id] === 'yes')) ?? false;

    const submit = async () => {
        if (!invite || missing.length > 0) return;
        setBusy(true);
        setMessage('');
        // Send only the people asked about at each event, and only plus-ones with a name.
        const out: Record<string, Record<string, Reply>> = {};
        const outMeals: Record<string, Record<string, string>> = {};
        invite.events.forEach((e) => {
            out[e.id] = {};
            outMeals[e.id] = {};
            peopleAt(e).forEach((p) => {
                const r = replies[e.id]?.[p.id];
                if (r) out[e.id][p.id] = r;
                if (r === 'yes' && e.askMeal && meals[e.id]?.[p.id]) outMeals[e.id][p.id] = meals[e.id][p.id];
            });
        });
        try {
            const res = await fetch('/api/rsvp/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    weddingId,
                    guestId: invite.id,
                    replies: out,
                    meals: outMeals,
                    plusOneGuests: seats.map((s) => ({ id: s.id, name: (plusOneNames[s.id] || '').trim() })),
                    smsOptIn,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (data.locked) setInvite({ ...invite, locked: true });
                return setMessage(data.error || "Your RSVP didn't go through. Please try again.");
            }
            show(data as Invitation);
            setStep('done');
        } catch {
            setMessage("Your RSVP didn't go through. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const restart = () => {
        setInvite(null);
        setMatches([]);
        setMessage('');
        setStep('search');
    };

    const alert = message && (
        <p role="alert" className="text-center font-medium text-red-600">
            {message}
        </p>
    );

    return (
        <div className="mx-auto max-w-2xl rounded-3xl bg-white p-6 font-sans text-gray-800 shadow-xl sm:p-8">
            {step === 'search' && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        search();
                    }}
                    className="space-y-4"
                >
                    <p className="text-center text-sm text-gray-500">Enter your first and last name to find your invitation.</p>
                    <input
                        type="text"
                        autoComplete="name"
                        placeholder="First and last name"
                        aria-label="First and last name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={inputClass}
                        required
                    />
                    <button type="submit" disabled={busy || name.trim().length < 3} className={primaryButton}>
                        {busy ? 'Looking…' : 'Find my invitation'}
                    </button>
                    {alert}
                </form>
            )}

            {step === 'pick' && (
                <div className="space-y-4">
                    <p className="text-center text-sm text-gray-500">We found more than one invitation. Which one is yours?</p>
                    <ul className="space-y-2">
                        {matches.map((m) => (
                            <li key={m.id}>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => openInvitation(m.id)}
                                    className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-left transition hover:border-gray-900 disabled:opacity-60"
                                >
                                    <span className="block font-medium">{m.name}</span>
                                    {m.people.length > 1 && <span className="block text-sm text-gray-500">{m.people.join(', ')}</span>}
                                </button>
                            </li>
                        ))}
                    </ul>
                    {alert}
                    <button type="button" className={linkButton} onClick={restart}>
                        None of these? Search again
                    </button>
                </div>
            )}

            {step === 'reply' && invite && (
                <div className="space-y-6">
                    <div className="text-center">
                        <p className="text-xl font-semibold">{invite.name}</p>
                        <p className="mt-1 text-sm text-gray-500">
                            {invite.deadline ? `Kindly reply by ${formatDeadline(invite.deadline)}.` : 'Let us know who can make it.'}
                        </p>
                    </div>

                    {invite.smallWeddingNote && (
                        <p className="rounded-2xl bg-gray-50 px-4 py-3 text-center text-sm text-gray-600">
                            We&rsquo;re keeping our celebration small, so we can only welcome the guests named on this invitation. Thank you for
                            understanding.
                        </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setAll('yes')} className="rounded-xl border border-gray-900 px-3 py-2.5 text-sm font-medium transition hover:bg-gray-900 hover:text-white">
                            {members.length > 1 ? 'Everyone’s coming' : 'I’ll be there'}
                        </button>
                        <button type="button" onClick={() => setAll('no')} className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm font-medium transition hover:border-gray-500">
                            {members.length > 1 ? 'We can’t make it' : 'I can’t make it'}
                        </button>
                    </div>

                    {seats.length > 0 && anyPlusOneEvent && (
                        <div className="rounded-2xl border border-gray-200 p-4">
                            <p className="font-medium">{seats.length > 1 ? `You may bring up to ${seats.length} guests` : 'You may bring a guest'}</p>
                            <p className="mt-0.5 text-sm text-gray-500">Add their full name to reply for them. Leave it empty if you&rsquo;re coming without a guest.</p>
                            <div className="mt-3 space-y-2">
                                {seats.map((s, i) => (
                                    <input
                                        key={s.id}
                                        type="text"
                                        aria-label={seats.length > 1 ? `Guest ${i + 1} name` : 'Guest name'}
                                        placeholder={seats.length > 1 ? `Guest ${i + 1}: full name` : 'Guest’s full name'}
                                        value={plusOneNames[s.id] || ''}
                                        onChange={(e) => setPlusOneNames((prev) => ({ ...prev, [s.id]: e.target.value }))}
                                        className={inputClass}
                                        maxLength={120}
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="space-y-3">
                        {invite.events.map((event) => {
                            const when = formatWhen(event);
                            return (
                                <fieldset key={event.id} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                                    <legend className="sr-only">{event.name}</legend>
                                    <p className="font-medium">{event.name}</p>
                                    {when && <p className="mt-0.5 text-sm text-gray-500">{when}</p>}
                                    <div className="mt-3 space-y-3">
                                        {peopleAt(event).map((p) => {
                                            const r = replies[event.id]?.[p.id] || '';
                                            return (
                                                <div key={p.id}>
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className="text-sm font-medium">
                                                            {displayName(p)}
                                                            {p.plusOne && <span className="ml-1 font-normal text-gray-500">(your guest)</span>}
                                                        </span>
                                                        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={`${displayName(p)} at ${event.name}`}>
                                                            {(['yes', 'no'] as const).map((value) => {
                                                                const on = r === value;
                                                                return (
                                                                    <button
                                                                        key={value}
                                                                        type="button"
                                                                        role="radio"
                                                                        aria-checked={on}
                                                                        onClick={() => setReply(event.id, p.id, value)}
                                                                        className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                                                                            on
                                                                                ? value === 'yes'
                                                                                    ? 'border-gray-900 bg-gray-900 text-white'
                                                                                    : 'border-gray-500 bg-gray-200 text-gray-900'
                                                                                : 'border-gray-300 bg-white hover:border-gray-500'
                                                                        }`}
                                                                    >
                                                                        {value === 'yes' ? 'Attending' : 'Not attending'}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                    {r === 'yes' && event.askMeal && (
                                                        <select
                                                            aria-label={`Meal for ${displayName(p)} at ${event.name}`}
                                                            value={meals[event.id]?.[p.id] || ''}
                                                            onChange={(e) => setMeal(event.id, p.id, e.target.value)}
                                                            className={`${inputClass} mt-2 py-2 text-sm`}
                                                        >
                                                            <option value="">Choose a meal for {firstName(displayName(p))}</option>
                                                            {invite.mealOptions.map((m) => (
                                                                <option key={m} value={m}>
                                                                    {m}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                            );
                        })}
                    </div>

                    <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-0.5" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} />
                        <span>Send me reminders and updates about the wedding by text message.</span>
                    </label>

                    {alert}

                    <button type="button" className={primaryButton} onClick={submit} disabled={busy || missing.length > 0}>
                        {busy ? 'Sending…' : 'Send RSVP'}
                    </button>
                    {missing.length > 0 && (
                        <p className="text-center text-xs text-gray-500">
                            Still needed: {missing.slice(0, 3).join('; ')}
                            {missing.length > 3 ? ` and ${missing.length - 3} more` : ''}.
                        </p>
                    )}
                    <button type="button" className={linkButton} onClick={restart}>
                        Not you? Look up another invitation
                    </button>
                </div>
            )}

            {step === 'done' && invite && (
                <div className="space-y-5 text-center">
                    {invite.rsvpStatus === 'pending' ? (
                        <p className="text-lg font-semibold">{invite.name}</p>
                    ) : (
                        <p className="text-lg font-semibold text-green-700">
                            {anyYes ? 'Thank you! We can’t wait to celebrate with you.' : 'Thank you for letting us know. You’ll be missed.'}
                        </p>
                    )}
                    {invite.locked && (
                        <p className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
                            RSVPs closed{invite.deadline ? ` on ${formatDeadline(invite.deadline)}` : ''}. To change your reply, please contact the couple.
                        </p>
                    )}
                    {invite.rsvpStatus !== 'pending' && (
                        <div className="mx-auto max-w-sm space-y-3 text-left text-sm">
                            {invite.events.map((e) => (
                                <div key={e.id}>
                                    <p className="font-medium">{e.name}</p>
                                    <ul className="mt-0.5 text-gray-600">
                                        {peopleAt(e)
                                            .filter((p) => replies[e.id]?.[p.id])
                                            .map((p) => (
                                                <li key={p.id}>
                                                    {displayName(p)}: {replies[e.id]?.[p.id] === 'yes' ? 'Attending' : 'Not attending'}
                                                    {replies[e.id]?.[p.id] === 'yes' && meals[e.id]?.[p.id] ? ` · ${meals[e.id][p.id]}` : ''}
                                                </li>
                                            ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    )}
                    {!invite.locked && (
                        <button type="button" className="rounded-xl bg-gray-100 px-4 py-2 text-gray-900 hover:bg-gray-200" onClick={() => setStep('reply')}>
                            {invite.rsvpStatus === 'pending' ? 'Reply now' : 'Change my reply'}
                        </button>
                    )}
                    {message && <p className="text-sm text-red-600">{message}</p>}
                    <button type="button" className={linkButton} onClick={restart}>
                        Look up another invitation
                    </button>
                </div>
            )}
        </div>
    );
}
