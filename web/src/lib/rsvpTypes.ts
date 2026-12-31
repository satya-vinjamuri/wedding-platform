// Shapes shared by the guest RSVP form and the couple's guest list. They
// mirror backend/routes/rsvp.js; see backend/routes/rsvpPeople.js for how
// invitations, households and replies are stored.

export type Reply = 'yes' | 'no';

/** The couple's RSVP choices, saved with the wedding (FormState.rsvpSettings). */
export interface RsvpSettings {
    /** Meal choices offered wherever an event asks for one. */
    mealOptions: string[];
    /** Per event id: ask attending guests for a meal; allow plus-ones (default yes). */
    events: Record<string, { meals?: boolean; plusOnes?: boolean }>;
    /** Show guests a note that only the people named on the invitation are invited. */
    smallWeddingNote?: boolean;
    /** Stop guests changing replies after the RSVP deadline (default on). */
    lockAtDeadline?: boolean;
    /** Email guests who haven't replied, from WedDesigner, 14 and 3 days before the deadline. */
    autoReminders?: boolean;
}

export const defaultRsvpSettings: RsvpSettings = { mealOptions: [], events: {}, smallWeddingNote: false, lockAtDeadline: true };

/**
 * When replies close: the end of the deadline day wherever the guest is (the
 * last time zone to finish that day is UTC-12). Same rule as deadlineState()
 * in backend/routes/rsvpPeople.js. Null when there's no valid deadline.
 */
export function rsvpClosesAt(deadline?: string): Date | null {
    if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return null;
    const closes = new Date(`${deadline}T23:59:59-12:00`);
    return isNaN(closes.getTime()) ? null : closes;
}

/** Whether guests can no longer change their replies. */
export function rsvpClosed(deadline: string | undefined, settings: Pick<RsvpSettings, 'lockAtDeadline'> | undefined, now = new Date()): boolean {
    const closes = rsvpClosesAt(deadline);
    return !!closes && settings?.lockAtDeadline !== false && now.getTime() > closes.getTime();
}

/** A deadline as people say it: "June 1, 2027". */
export function formatRsvpDate(deadline: string): string {
    const d = new Date(`${deadline}T12:00:00Z`);
    return isNaN(d.getTime()) ? deadline : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export interface InvitationPerson {
    id: string;
    name: string;
    /** A seat the guest may fill with someone of their choosing. */
    plusOne: boolean;
}

export interface InvitationEvent {
    id: string;
    name: string;
    date?: string;
    startTime?: string;
    location?: string;
    dressCode?: string;
    askMeal: boolean;
    plusOnes: boolean;
    replies: Record<string, Reply>;
    meals: Record<string, string>;
}

/** What a guest sees of their invitation. */
export interface Invitation {
    id: string;
    name: string;
    rsvpStatus: 'pending' | 'confirmed' | 'declined';
    smsOptIn?: boolean;
    people: InvitationPerson[];
    events: InvitationEvent[];
    mealOptions: string[];
    smallWeddingNote: boolean;
    deadline: string;
    locked: boolean;
}

export interface InvitationMatch {
    id: string;
    name: string;
    people: string[];
}

/** The couple's view of one invitation (a household). */
export interface GuestRecord {
    id: string;
    name: string;
    phone: string;
    email: string;
    members: { id: string; name: string }[];
    plusOnes: number;
    plusOneGuests: { id: string; name: string }[];
    allowedGuests: number;
    invitedEvents: string[];
    rsvpStatus: 'pending' | 'confirmed' | 'declined';
    guestsAttending: number;
    eventResponses: Record<string, string>;
    replies: Record<string, Record<string, Reply>>;
    meals: Record<string, Record<string, string>>;
    respondedAt: string | null;
    /** The spreadsheet import that added it (its file name), if any. */
    importBatch?: { id: string; name: string } | null;
}

export interface EventSummaryItem {
    eventId: string;
    eventName: string;
    confirmed: number;
    notResponded: number;
    notAttending: number;
    askMeal?: boolean;
    meals?: Record<string, number>;
}
