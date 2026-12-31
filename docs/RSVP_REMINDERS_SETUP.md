# RSVP reminder emails: what Satya needs to set up

RSVP reminder emails go out from WedDesigner through Amazon SES (Simple Email Service). Couples can send them two ways:
- **Send reminders** on the Guests page.
- **Email reminders before the deadline** in RSVP settings, which sends 14 days and 3 days before the reply-by date.

Until the settings below exist:
- The Send button says emails from WedDesigner aren't switched on.
- Couples can still send a reminder from their own email.
- Nothing is ever sent.

What reminders do once switched on:
- They go only to invitations that haven't replied.
- Nobody gets two within 3 days.
- They stop when RSVPs close.
- Each guest gets their own email, linking to the wedding's RSVP page.
- Replies go to the couple's contact email.

All settings go in the backend's environment (Render's dashboard, or `backend/.env` locally), never in code. Redeploy or restart the backend after changing them.

## 1. Decision only Satya can make: the sender

| Choice | `RSVP_FROM_EMAIL` | When to pick it |
|---|---|---|
| `WedDesigner RSVPs <rsvps@weddesigner.io>` | leave unset (the default) | You might later read replies sent to the sender. |
| `WedDesigner <noreply@weddesigner.io>` | set it to exactly that | It's clear nobody reads it. Replies still reach the couple through their contact email. |

Both work with the same SES setup. Verifying the domain covers every address at weddesigner.io, so you can switch later by changing the one setting.

## 2. Pick an SES region

SES is set up separately in each AWS region. Pick one, say `us-east-1`, and do every step below in that region. The backend's `AWS_REGION` must be the same region.

## 3. Verify weddesigner.io in SES

In the AWS console:
1. Open SES and go to **Configuration**, then **Identities**, then **Create identity**.
2. Choose **Domain** and enter `weddesigner.io`.
3. Under **Advanced DKIM settings**, keep **Easy DKIM** with **RSA_2048_BIT**.
4. Turn on **Use a custom MAIL FROM domain** and enter `mail.weddesigner.io`. This lets SPF line up with the sender for DMARC.
5. Set **Behavior on MX failure** to **Use default MAIL FROM domain**.
6. Create the identity. SES then lists the DNS records to add (next section).

If weddesigner.io's DNS is in Route 53, SES offers to add the records for you. Otherwise, add them where the domain's DNS is managed.

## 4. DNS records for weddesigner.io

Copy names and values exactly from the SES identity page; the ones below show the shape. `<region>` is the region from step 2.

| Purpose | Type | Name | Value |
|---|---|---|---|
| DKIM (3 records) | CNAME | `<token1>._domainkey` | `<token1>.dkim.amazonses.com` |
| | CNAME | `<token2>._domainkey` | `<token2>.dkim.amazonses.com` |
| | CNAME | `<token3>._domainkey` | `<token3>.dkim.amazonses.com` |
| MAIL FROM bounces | MX | `mail` | `10 feedback-smtp.<region>.amazonses.com` |
| MAIL FROM SPF | TXT | `mail` | `v=spf1 include:amazonses.com ~all` |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:<an inbox you read>` |

Notes:
- The SPF record goes on `mail.weddesigner.io`, not the bare domain, so it doesn't clash with any SPF record weddesigner.io already has.
- Add the DMARC record only if `_dmarc.weddesigner.io` doesn't exist yet; if it does, keep it. `p=none` only reports. You can tighten it to `p=quarantine` once reports look clean.
- Some DNS hosts add the domain to the name for you. Enter `mail`, not `mail.weddesigner.io`, if yours does.
- SES shows **Verified** for the identity, and **Successful** for DKIM and MAIL FROM, once the records are found. That's usually minutes, but it can take up to 72 hours.

## 5. Leave the SES sandbox

A new SES account starts in the sandbox:
- It can email only addresses verified in SES.
- It can send at most 200 emails a day, one a second.

Real guests can't get reminders until AWS lifts this.
1. In SES, go to **Account dashboard** and choose **Request production access**.
2. Fill it in:
   - **Mail type:** Transactional
   - **Website URL:** `https://www.weddesigner.io`
   - **Use case description** (edit as you like):
     > WedDesigner is a wedding website builder. Couples add their own guests and invite them to RSVP. We send RSVP reminder emails only to guests on a couple's guest list who haven't replied yet: when the couple presses Send, and optionally automatically 14 and 3 days before their RSVP deadline. A guest gets at most one reminder every 3 days, and reminders stop when RSVPs close. There is no marketing email. Each email goes to one guest, links to the couple's RSVP page, and replies go to the couple. Bounces and complaints are handled by SES's account-level suppression list, so we don't send to those addresses again.
3. Before submitting, check **Configuration**, then **Suppression list**: the account-level suppression list should be on for **Bounces and complaints**. Turn it on if it isn't, since the description above relies on it.

AWS usually answers within a day. If they ask questions, reply in the case.

While still in the sandbox, you can test with your own address: add it under **Identities**, then **Create identity**, then **Email address**, and click the link AWS emails you. See step 8.

## 6. An AWS key that can only send email

1. In IAM, create a user named `weddesigner-ses-sender` with no console access.
2. Give it this inline policy. Replace `<region>` and `<account-id>` (your 12-digit AWS account number).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ses:SendEmail",
      "Resource": [
        "arn:aws:ses:<region>:<account-id>:identity/*",
        "arn:aws:ses:<region>:<account-id>:configuration-set/*"
      ],
      "Condition": { "StringLike": { "ses:FromAddress": "*@weddesigner.io" } }
    }
  ]
}
```

What the policy allows:
- It can only send email, and only from a weddesigner.io address.
- `identity/*` rather than just `weddesigner.io`, so test sends to your own verified address also work while you're in the sandbox.

3. Under **Security credentials**, choose **Create access key**, then **Application running outside AWS**.
4. Copy the access key ID and the secret into Render (next step). Don't put them anywhere else.

## 7. Settings on Render (backend service `wedding-platform`)

| Setting | Value | Needed? |
|---|---|---|
| `AWS_ACCESS_KEY_ID` | the key ID from step 6 | yes |
| `AWS_SECRET_ACCESS_KEY` | the secret from step 6 | yes |
| `AWS_REGION` | the region from step 2, e.g. `us-east-1` | yes |
| `RSVP_FROM_EMAIL` | see step 1 | no: defaults to `WedDesigner RSVPs <rsvps@weddesigner.io>` |
| `SITE_URL` | `https://www.weddesigner.io` | no: that's the default |
| `CRON_SECRET` | a long random string, e.g. from `openssl rand -hex 32` | yes, for automatic reminders |
| `EMAIL_ALLOWLIST` | your own address or domain, comma-separated | only while testing: everyone else is skipped |
| `SES_CONFIGURATION_SET` | the name of an SES configuration set | optional, for bounce and open tracking later |

Two more rules:
- `SES_REGION` overrides `AWS_REGION` if you ever need SES in a different region from other AWS use.
- Don't set `SES_ENDPOINT`. It exists only for tests.

## 8. Automatic reminders: a daily job

Automatic reminders need something to call the backend once a day. On Render, create a **Cron Job**:
- **Schedule:** daily, e.g. `17 16 * * *` (16:17 UTC)
- **Command:**
  ```
  curl -fsS -X POST -H "X-Cron-Secret: $CRON_SECRET" https://wedding-platform.onrender.com/api/rsvp/reminders/run
  ```
- **Environment:** the same `CRON_SECRET` as the backend.

A GitHub Actions schedule running the same `curl`, with the secret stored as a repository secret, works too. Without the daily job:
- The Send button still works.
- The automatic 14-day and 3-day reminders don't go out.

## 9. First test, without reaching real guests

1. Deploy the backend and the website.
2. Set `EMAIL_ALLOWLIST` to your own address.
3. While in the sandbox, also verify that address in SES (step 5).
4. Make a test wedding:
   - Publish its website and set a reply-by date.
   - Add yourself as a guest who hasn't replied.
5. On the Guests page, press **Send reminders**. The email should arrive from the sender in step 1, with a link to the test wedding's RSVP page.
6. After production access is granted, remove `EMAIL_ALLOWLIST`.

## Cost

SES charges $0.10 per 1,000 emails. A wedding with 150 invitations and both automatic reminders costs a few cents at most.
