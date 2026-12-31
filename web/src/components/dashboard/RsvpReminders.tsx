'use client';

// Reminders for invitations that haven't replied. The couple sends them from
// their own email: a ready-written message with everyone in BCC. (Sending
// from WedDesigner itself needs an email service; see the RSVP notes.)

import { useMemo } from 'react';
import { Copy, Mail } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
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

/**
 * The RSVP page as a full link for an email. siteUrl is the site's path
 * ("/site/<code>"); RSVP is its own page on the site.
 */
export function rsvpLink(siteUrl: string, origin: string) {
    const base = /^https?:\/\//i.test(siteUrl) ? siteUrl : `${origin.replace(/\/$/, '')}${siteUrl.startsWith('/') ? '' : '/'}${siteUrl}`;
    return `${base.replace(/\/$/, '')}/rsvp`;
}

function formatDeadline(deadline?: string) {
    if (!deadline) return '';
    const d = new Date(`${deadline}T00:00:00`);
    return isNaN(d.getTime()) ? deadline : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}

export default function RsvpReminders({ guests, siteUrl, deadline, coupleNames, closed }: Props) {
    const waiting = useMemo(() => guests.filter((g) => g.rsvpStatus === 'pending'), [guests]);
    const emails = useMemo(() => [...new Set(waiting.map((g) => g.email).filter(Boolean))], [waiting]);
    const noEmail = waiting.filter((g) => !g.email);

    if (guests.length === 0) return null;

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
                    {emails.length > 0 ? (
                        <>
                            <p className="text-muted-foreground">
                                Send a reminder from your own email. It opens a ready-written message with {emails.length === 1 ? 'their address' : `all ${emails.length} addresses`} in BCC, so guests don&rsquo;t see each other&rsquo;s.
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
        </Card>
    );
}
