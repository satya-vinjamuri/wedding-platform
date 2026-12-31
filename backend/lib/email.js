// Sending email from WedDesigner (RSVP reminders), through Amazon SES
// (Simple Email Service, API v2). Everything comes from environment
// settings, never from the code:
//
//   AWS_ACCESS_KEY_ID       an IAM user's access key, allowed only to send
//   AWS_SECRET_ACCESS_KEY   email (ses:SendEmail). Without both, and a region,
//                           nothing is sent and the dashboard says email
//                           isn't set up.
//   AWS_REGION              the SES region weddesigner.io is verified in,
//                           e.g. us-east-1. SES_REGION, if set, wins.
//   RSVP_FROM_EMAIL         the sender, default "WedDesigner RSVPs <rsvps@weddesigner.io>".
//                           Its domain must be verified in SES.
//   SES_CONFIGURATION_SET   optional: an SES configuration set, for bounce
//                           and complaint tracking.
//   SES_ENDPOINT            optional: another SES address (a local test
//                           server). Leave unset in production.
//   EMAIL_ALLOWLIST         optional, for testing: comma-separated addresses or
//                           domains (e.g. "example.com,me@gmail.com"). When set,
//                           mail to anyone else is skipped, never sent.
//   SITE_URL                where links point, default https://www.weddesigner.io.

const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');

const DEFAULT_FROM = 'WedDesigner RSVPs <rsvps@weddesigner.io>';
// Messages in flight at once. SES allows 14 a second once out of the
// sandbox (1 a second inside it); the library retries when SES says slow down.
const PARALLEL = 5;

function emailConfig(env = process.env) {
  const t = (k) => (env[k] || '').trim();
  return {
    region: t('SES_REGION') || t('AWS_REGION'),
    accessKeyId: t('AWS_ACCESS_KEY_ID'),
    secretAccessKey: t('AWS_SECRET_ACCESS_KEY'),
    configurationSet: t('SES_CONFIGURATION_SET'),
    endpoint: t('SES_ENDPOINT'),
    from: t('RSVP_FROM_EMAIL') || DEFAULT_FROM,
    allowlist: t('EMAIL_ALLOWLIST').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    siteUrl: (t('SITE_URL') || 'https://www.weddesigner.io').replace(/\/$/, ''),
  };
}

const isConfigured = (config) => !!(config.region && config.accessKeyId && config.secretAccessKey);

// Whether the allowlist (if any) lets this address through.
function allowed(config, address) {
  if (config.allowlist.length === 0) return true;
  const a = String(address || '').toLowerCase();
  const domain = a.split('@')[1] || '';
  return config.allowlist.some((entry) => (entry.includes('@') ? entry === a : entry === domain));
}

function sesClient(config) {
  return new SESv2Client({
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
  });
}

// One SES request: a single recipient, so guests never see each other.
function sendRequest(config, m) {
  const body = { Text: { Data: m.text, Charset: 'UTF-8' } };
  if (m.html) body.Html = { Data: m.html, Charset: 'UTF-8' };
  return {
    FromEmailAddress: config.from,
    Destination: { ToAddresses: [m.to] },
    ...(m.reply_to ? { ReplyToAddresses: [m.reply_to] } : {}),
    Content: { Simple: { Subject: { Data: m.subject, Charset: 'UTF-8' }, Body: body } },
    ...(config.configurationSet ? { ConfigurationSetName: config.configurationSet } : {}),
  };
}

// Sends messages ({ to, subject, text, html, reply_to? }) from the configured
// sender. Returns { sent, skipped, failed, sentTo }: skipped are blocked by
// the allowlist; failed are messages SES refused. `client` is for tests.
async function sendEmails(config, messages, client = null) {
  if (!isConfigured(config)) throw new Error('Email is not set up (AWS SES settings).');
  const ok = messages.filter((m) => allowed(config, m.to));
  const result = { sent: 0, skipped: messages.length - ok.length, failed: 0, sentTo: [] };
  if (ok.length === 0) return result;
  const ses = client || sesClient(config);
  let next = 0;
  const worker = async () => {
    while (next < ok.length) {
      const m = ok[next++];
      try {
        await ses.send(new SendEmailCommand(sendRequest(config, m)));
        result.sent += 1;
        result.sentTo.push(m.to);
      } catch (error) {
        result.failed += 1;
        // The error's name and message only: never the credentials.
        console.error('SES refused a reminder:', error.name, error.message);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, ok.length) }, worker));
  if (!client) ses.destroy();
  return result;
}

/** The bare address from "Name <address>". */
function address(from) {
  const m = /<([^>]+)>/.exec(from || '');
  return (m ? m[1] : from || '').trim();
}

module.exports = {
  address, emailConfig, isConfigured, allowed, sendEmails, sendRequest, DEFAULT_FROM };
