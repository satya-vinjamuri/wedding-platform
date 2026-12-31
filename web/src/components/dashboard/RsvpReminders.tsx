'use client';

// Reminders for invitations that haven't replied. WedDesigner can email them
// from WedDesigner's own address, each guest their own message with a link to the
// RSVP page; or the couple sends one from their own email with everyone in BCC.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Mail, Send } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { authedFetch } from '@/lib/authedFetch';
import { rsvpLink, sendState, type ReminderStatus } from '@/lib/rsvpReminders';
import { Card } from '@/components/dashboard/ui';
import type { GuestRecord } from '@/lib/rsvpTypes';

interface Props {
    guests: GuestRecord[];
    siteUrl: string | null; // the published site, or null
    deadline?: string;
    coupleNames: string;
    /** Replies are closed (the deadline passed with the lock on). */
    closed?: boolean;
}

// Mail apps cope with a few dozen BCC addresses in one link.
const BATCH = 50;

function formatDeadline(deadline?: string) {
    if (!deadline) return '';
    const d = new Date(`${deadline}T00:00:00`);
    return isNaN(d.getTime()) ? deadline : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}

export default function RsvpReminders({ guests, siteUrl, deadline, coupleNames, closed }: Props) {
    const waiting = useMemo(() => guests.filter((g) => g.rsvpStatus === 'pending'), [guests]);
    const emails = useMemo(() => [...new Set(waiting.map((g) => g.email).filter(Boolean))], [waiting]);
    const noEmail = waiting.filter((g) => !g.email);
    const [status, setStatus] = useState<ReminderStatus | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);

    const loadStatus = useCallback(async () => {
        try {
            const res = await authedFetch('/api/rsvp/reminders');
            if (res.ok) setStatus(await res.json());
        } catch {
            // The own-email option still works.
        }
    }, []);
    useEffect(() => {
        if (waiting.length > 0 && !closed) void loadStatus();
    }, [waiting.length, closed, loadStatus]);

    const send = async () => {
        setSending(true);
        try {
            const res = await authedFetch('/api/rsvp/reminders/send', { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Couldn’t send reminders.');
            const parts = [`Sent ${data.sent} reminder${data.sent === 1 ? '' : 's'}`];
            if (data.failed) parts.push(`${data.failed} couldn’t be sent`);
            toast.success(parts.join('. ') + '.');
            setConfirming(false);
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Couldn’t send reminders.');
        } finally {
            setSending(false);
            void loadStatus();
        }
    };

    if (guests.length === 0) return null;
    const fromUs = sendState(status);

    const by = formatDeadline(deadline);
    const subject = `Please RSVP${by ? ` by ${by}` : ''}`;
    const body = [
        'Hi!',
        '',
        `We'd love to know if you can celebrate with us. Please let us know${by ? ` by ${by}` : ''}.`,
        siteUrl ? `Reply here: ${rsvpLink(siteUrl, typeof window === 'undefined' ? 'https://www.weddesigner.io' : window.location.origin)} (search for your name to find your invitation).` : '',
        '',
        'Thank you!',
        coupleNames,
    ]
        .filter((line, i, all) => line || all[i - 1])
        .join('\n');

    const batches: string[][] = [];
    for (let i = 0; i < emails.length; i += BATCH) batches.push(emails.slice(i, i + BATCH));
    const mailto = (list: string[]) => `mailto:?bcc=${encodeURIComponent(list.join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(emails.join(', '));
            toast.success(`Copied ${emails.length} email address${emails.length === 1 ? '' : 'es'}`);
        } catch {
            toast.error("Couldn't copy. Select the addresses in Export instead.");
        }
    };

    return (
        <Card title="Remind guests" description={waiting.length ? `${waiting.length} invitation${waiting.length === 1 ? ' hasn’t' : 's haven’t'} replied yet.` : 'Everyone has replied.'}>
            {waiting.length > 0 && closed && (
                <p className="text-sm text-muted-foreground">
                    RSVPs are closed, so a reminder would send guests to a reply they can&rsquo;t change. Reopen RSVPs in RSVP settings to send one, or
                    take their replies by phone and enter them here.
                </p>
            )}
            {waiting.length > 0 && !closed && (
                <div className="space-y-3 text-sm">
                    {emails.length > 0 && status && (
                        <div className="space-y-2 rounded-lg border p-3">
                            <p className="font-medium">Email from WedDesigner</p>
                            <p className="text-muted-foreground">{fromUs.note}</p>
                            {fromUs.canSend && (
                                <Button onClick={() => setConfirming(true)}>
                                    <Send /> Send {status.due} reminder{status.due === 1 ? '' : 's'}
                                </Button>
                            )}
                        </div>
                    )}
                    {emails.length > 0 ? (
                        <>
                            <p className="text-muted-foreground">
                                Or send a reminder from your own email. It opens a ready-written message with {emails.length === 1 ? 'their address' : `all ${emails.length} addresses`} in BCC, so guests don&rsquo;t see each other&rsquo;s.
                                {!siteUrl && ' Publish your website first so the message can include your RSVP link.'}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {batches.map((list, i) => (
                                    <Button key={i} asChild variant={i === 0 ? 'default' : 'outline'}>
                                        <a href={mailto(list)}>
                                            <Mail /> {batches.length > 1 ? `Email ${i * BATCH + 1}–${i * BATCH + list.length}` : 'Email them'}
                                        </a>
                                    </Button>
                                ))}
                                <Button variant="outline" onClick={copy}>
                                    <Copy /> Copy addresses
                                </Button>
                            </div>
                        </>
                    ) : (
                        <p className="text-muted-foreground">Add email addresses to your invitations to send reminders.</p>
                    )}
                    {noEmail.length > 0 && (
                        <p className="text-muted-foreground">
                            No email for {noEmail.slice(0, 4).map((g) => g.name).join(', ')}
                            {noEmail.length > 4 ? ` and ${noEmail.length - 4} more` : ''}.
                        </p>
                    )}
                </div>
            )}
            <Dialog open={confirming} onOpenChange={(open) => !sending && setConfirming(open)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Send {status?.due} reminder{status?.due === 1 ? '' : 's'}?</DialogTitle>
                        <DialogDescription>
                            WedDesigner will email every invitation that hasn&rsquo;t replied{by ? ` and ask them to reply by ${by}` : ''}. Anyone reminded now
                            won&rsquo;t get another for {status?.remindAgainDays ?? 3} days.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirming(false)} disabled={sending}>Cancel</Button>
                        <Button onClick={send} disabled={sending}>{sending ? 'Sending…' : 'Send reminders'}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
