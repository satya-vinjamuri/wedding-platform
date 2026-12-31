// RSVP reminder emails from WedDesigner to invitations that haven't replied.
//
// The couple can send them now from the guest list, and can switch on
// automatic reminders (rsvpSettings.autoReminders), sent AUTO_DAYS_BEFORE
// the deadline by the daily run (POST /api/rsvp/reminders/run). Nothing is
// sent once RSVPs close, and an invitation is reminded at most once every
// REMIND_AGAIN_DAYS. Sending itself: lib/email.js.

const { deadlineState } = require('../routes/rsvpPeople');

const REMIND_AGAIN_DAYS = 3;
const AUTO_DAYS_BEFORE = [14, 3];
const DAY = 24 * 3600 * 1000;

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
const millis = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'string' ? Date.parse(v) : NaN);

function coupleNames(data) {
  return [data.brideName, data.groomName].map((n) => String(n || '').trim()).filter(Boolean).join(' & ');
}

const hasReplied = (g) => !!g.rsvpStatus && g.rsvpStatus !== 'pending';

// The invitations to remind now: no reply yet, an email address, and not
// reminded in the last REMIND_AGAIN_DAYS. One email per address.
function dueInvitations(guests, now = Date.now()) {
  const seen = new Set();
  return guests.filter((g) => {
    if (hasReplied(g.data) || !isEmail(g.data.email)) return false;
    const last = millis(g.data.lastReminderAt);
    if (Number.isFinite(last) && now - last < REMIND_AGAIN_DAYS * DAY) return false;
    const email = g.data.email.trim().toLowerCase();
    if (seen.has(email)) return false;
    seen.add(email);
    return true;
  });
}

function waitingWithoutEmail(guests) {
  return guests.filter((g) => !hasReplied(g.data) && !isEmail(g.data.email)).length;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatDeadline(deadline) {
  const d = new Date(`${deadline}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? deadline : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

// The couple's first contact email, so guests' replies reach them.
function replyToOf(data) {
  const c = (Array.isArray(data.contactInfo) ? data.contactInfo : []).find((x) => x && isEmail(x.email));
  return c ? c.email.trim() : '';
}

function reminderEmail(data, guest, siteUrl) {
  const couple = coupleNames(data) || 'the couple';
  const { deadline } = deadlineState(data);
  const by = deadline ? ` by ${formatDeadline(deadline)}` : '';
  const link = `${siteUrl}/site/${encodeURIComponent(data.websiteSlug || '')}/rsvp`;
  const name = String(guest.name || '').trim();
  const greeting = name ? `Hi ${name},` : 'Hi,';
  const lines = [
    greeting,
    '',
    `${couple} would love to know if you can celebrate with them. Please reply${by}.`,
    '',
    `RSVP here: ${link}`,
    'Search for your name to find your invitation.',
    '',
    `Sent by WedDesigner for ${couple}.`,
  ];
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#2b2320;max-width:520px">
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(couple)} would love to know if you can celebrate with them. Please reply${escapeHtml(by)}.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#5F0F40;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">RSVP now</a></p>
<p style="color:#6b5f5a;font-size:14px">Search for your name to find your invitation.<br>Sent by WedDesigner for ${escapeHtml(couple)}.</p>
</div>`;
  const msg = { to: guest.email.trim(), subject: `Please RSVP${by}: ${couple}`, text: lines.join('\n'), html };
  const replyTo = replyToOf(data);
  if (replyTo) msg.reply_to = replyTo;
  return msg;
}

// Why reminders can't go out for this wedding now, or null.
function blockedReason(data, isLive, now = new Date()) {
  if (!isLive(data) || !data.websiteSlug) return 'Publish your website first: reminders link to its RSVP page.';
  if (data.enableRSVP === false) return 'RSVPs are switched off for this wedding.';
  if (deadlineState(data, now).locked) return 'RSVPs have closed, so reminders are off.';
  return null;
}

// The automatic stage due now (14 or 3 days before), or null. Each stage
// goes out once; a stage that was missed (switched on late) is skipped in
// favour of the latest one due.
function autoStageDue(data, now = new Date()) {
  const s = data.rsvpSettings || {};
  if (!s.autoReminders) return null;
  const { deadline, locked } = deadlineState(data, now);
  if (!deadline || locked) return null;
  const closes = new Date(`${deadline}T23:59:59-12:00`).getTime();
  const daysLeft = (closes - now.getTime()) / DAY;
  const sent = data.rsvpRemindersSent || {};
  const due = AUTO_DAYS_BEFORE.filter((d) => daysLeft <= d).sort((a, b) => a - b)[0];
  return due !== undefined && !sent[String(due)] ? due : null;
}

// Sends to the invitations due and marks them reminded.
// guestsRef: the wedding's guests collection; send: messages => result.
async function remindWedding({ data, guestsRef }, { siteUrl, send, now = Date.now(), serverTime }) {
  const snap = await guestsRef.get();
  const guests = snap.docs.map((d) => ({ id: d.id, ref: d.ref || guestsRef.doc(d.id), data: d.data() || {} }));
  const due = dueInvitations(guests, now);
  if (due.length === 0) return { sent: 0, skipped: 0, failed: 0, due: 0 };
  const result = await send(due.map((g) => reminderEmail(data, g.data, siteUrl)));
  const reached = new Set(result.sentTo.map((e) => e.toLowerCase()));
  await Promise.all(due
    .filter((g) => reached.has(g.data.email.trim().toLowerCase()))
    .map((g) => g.ref.update({ lastReminderAt: serverTime(), remindersSent: (Number(g.data.remindersSent) || 0) + 1 })));
  return { sent: result.sent, skipped: result.skipped, failed: result.failed, due: due.length };
}

module.exports = {
  replyToOf,
  REMIND_AGAIN_DAYS, AUTO_DAYS_BEFORE, coupleNames, dueInvitations, waitingWithoutEmail,
  reminderEmail, blockedReason, autoStageDue, remindWedding, formatDeadline,
};
