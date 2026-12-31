// Reminder helpers with no sign-in or browser code, so tests can load them.

/**
 * The RSVP page as a full link for an email. siteUrl is the site's path
 * ("/site/<code>"); RSVP is its own page on the site.
 */
export function rsvpLink(siteUrl: string, origin: string) {
    const base = /^https?:\/\//i.test(siteUrl) ? siteUrl : `${origin.replace(/\/$/, '')}${siteUrl.startsWith('/') ? '' : '/'}${siteUrl}`;
    return `${base.replace(/\/$/, '')}/rsvp`;
}

/** What the server says about WedDesigner reminder emails. */
export interface ReminderStatus {
    configured: boolean;
    blocked: string | null;
    due: number;
    withoutEmail: number;
    remindAgainDays: number;
    /** The sender address (RSVP_FROM_EMAIL on the server). */
    from?: string;
    /** Where guests' replies go: the couple's contact email, if they gave one. */
    repliesTo?: string | null;
}

/** The send button's wording, or why there's nothing to send. */
export function sendState(status: ReminderStatus | null): { canSend: boolean; note: string } {
    if (!status) return { canSend: false, note: '' };
    if (!status.configured) return { canSend: false, note: 'Emails from WedDesigner aren’t switched on yet. Use your own email below for now.' };
    if (status.blocked) return { canSend: false, note: status.blocked };
    if (status.due === 0) return { canSend: false, note: `Everyone waiting with an email was reminded in the last ${status.remindAgainDays} days.` };
    const sender = status.from || 'WedDesigner';
    const replies = status.repliesTo
        ? ` Replies come to ${status.repliesTo}.`
        : ' Add an email to your contact info so guests can reply to you.';
    return { canSend: true, note: `Each guest gets their own email from ${sender} with a link to your RSVP page.${replies}` };
}
