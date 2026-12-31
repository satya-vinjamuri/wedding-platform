// Sending email from WedDesigner (RSVP reminders), through Resend
// (https://resend.com). Everything comes from environment settings, never
// from the code:
//
//   RESEND_API_KEY     the Resend API key. Without it nothing is sent and
//                      the dashboard says email isn't set up.
//   RSVP_FROM_EMAIL    the sender, default "WedDesigner RSVPs <rsvps@weddesigner.io>".
//                      Its domain must be verified in Resend.
//   EMAIL_ALLOWLIST    optional, for testing: comma-separated addresses or
//                      domains (e.g. "example.com,me@gmail.com"). When set,
//                      mail to anyone else is skipped, never sent.
//   SITE_URL           where links point, default https://www.weddesigner.io.

const DEFAULT_FROM = 'WedDesigner RSVPs <rsvps@weddesigner.io>';
const RESEND_BATCH = 100; // Resend's batch limit

function emailConfig(env = process.env) {
  return {
    apiKey: (env.RESEND_API_KEY || '').trim(),
    from: (env.RSVP_FROM_EMAIL || '').trim() || DEFAULT_FROM,
    allowlist: (env.EMAIL_ALLOWLIST || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    siteUrl: ((env.SITE_URL || '').trim() || 'https://www.weddesigner.io').replace(/\/$/, ''),
  };
}

const isConfigured = (config) => !!config.apiKey;

// Whether the allowlist (if any) lets this address through.
function allowed(config, address) {
  if (config.allowlist.length === 0) return true;
  const a = String(address || '').toLowerCase();
  const domain = a.split('@')[1] || '';
  return config.allowlist.some((entry) => (entry.includes('@') ? entry === a : entry === domain));
}

// Sends messages ({ to, subject, text, html, reply_to? }) from the configured
// sender. Returns { sent, skipped, failed, sentTo }: skipped are blocked by
// the allowlist; failed are batches Resend refused.
async function sendEmails(config, messages, fetchImpl = fetch) {
  if (!isConfigured(config)) throw new Error('Email is not set up (RESEND_API_KEY).');
  const ok = messages.filter((m) => allowed(config, m.to));
  const result = { sent: 0, skipped: messages.length - ok.length, failed: 0, sentTo: [] };
  for (let i = 0; i < ok.length; i += RESEND_BATCH) {
    const batch = ok.slice(i, i + RESEND_BATCH);
    const res = await fetchImpl('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(batch.map((m) => ({ from: config.from, ...m, to: [m.to] }))),
    });
    if (res.ok) {
      result.sent += batch.length;
      result.sentTo.push(...batch.map((m) => m.to));
    } else {
      result.failed += batch.length;
      console.error('Resend refused a batch:', res.status, await res.text().catch(() => ''));
    }
  }
  return result;
}

/** The bare address from "Name <address>". */
function address(from) {
  const m = /<([^>]+)>/.exec(from || '');
  return (m ? m[1] : from || '').trim();
}

module.exports = {
  address, emailConfig, isConfigured, allowed, sendEmails, DEFAULT_FROM };
