# Registry: what Satya needs to set up

The registry works today with nothing set up. Couples can:
- Add gifts by pasting any product link.
- Add funds with a Venmo or PayPal link.
- Link registries they keep elsewhere.

Guests can mark gifts as bought. Three extras switch on when their settings exist: card gifts, Amazon product search and WedDesigner's own gift picks. Until then, each one stays out of sight.

All settings go in the backend's environment (the hosting dashboard, or `backend/.env` locally), never in code. Restart or redeploy the backend after changing them.

## 1. Decisions only Satya can make

These decide how card gifts behave. Each one is a setting, so a decision needs no code change.

| Decision | Setting | Default if unset |
|---|---|---|
| WedDesigner's cut of each card gift | `PLATFORM_FEE_PERCENT` (e.g. `0`, `2.5`; below 20) | `0`: no cut |
| Who pays Stripe's card fee (2.9% + 30¢) | `CARD_FEE_PAYER`: `guest-choice`, `guest` or `couple` | `guest-choice`: guests see a ticked "cover the card fee" box |
| Smallest card gift | `GIFT_MIN` (dollars) | `5` |
| Largest card gift | `GIFT_MAX` (dollars) | `10000` (guests are asked to contact the couple above it) |
| Refund policy | (no setting; see below) | Refunds are made by WedDesigner in Stripe's dashboard |

What each choice means for the money:
- **Card fee, `guest-choice` or `guest`:** a $100 gift charges the guest $103.30 and the couple gets $100.
- **Card fee, `couple`:** the guest pays $100 and the couple gets $96.80.
- **WedDesigner's cut:** it always comes out of the couple's side.

**Refunds.** Gifts are destination charges, so refunds are made from WedDesigner's Stripe dashboard (Payments, then the payment, then Refund), not by couples. Satya needs to decide:
- When to refund: a guest's mistake, a cancelled wedding, a dispute.
- Whether a refund also takes the money back from the couple. In Stripe this is the "reverse transfer" option on the refund. Without it, WedDesigner's balance pays the refund.

Whatever the choice, the site already handles a refund: the gift is marked "Refunded" in the couple's "Who's given what" list and no longer counts.

Also worth deciding before going live:
- **Who can see gifts:** names and notes are visible only to the couple and their creators.
- **Countries:** couples can connect only US bank accounts for now (the code sets `country: 'US'`). Other countries are a code change plus Stripe approval.

## 2. Card gifts (Stripe Connect)

Couples connect a Stripe Express account from the Registry step: Stripe collects their identity and bank details, and WedDesigner never sees them. Guests then pay by card on the couple's site, and the money goes to the couple's bank.

1. **Create or choose a Stripe account for WedDesigner** and finish its business verification.
2. **Turn on Connect:** Stripe dashboard, then Connect, then Get started, then "Platform or marketplace". Choose **Express** accounts. Set the platform's name, icon and colour under Connect settings, then Branding. Couples see these during setup.
3. **Start in test mode.** Copy the test secret key (`sk_test_...`) into `STRIPE_SECRET_KEY`.
4. **Add two webhook endpoints,** both pointing at `https://<backend>/api/registry/stripe/webhook`:
   - **Account endpoint** ("Events on your account"): `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`.
   - **Connect endpoint** ("Events on Connected accounts"): `account.updated`.

   Each endpoint has its own signing secret. Put both in `STRIPE_WEBHOOK_SECRET`, separated by a comma: `whsec_aaa,whsec_bbb`.
5. **Set `PAYMENTS_SITE_URL`** to where guests and couples come back after paying or connecting. The default is `https://weddesigner.io`; use the beta address while testing.
6. **Test end to end in test mode:**
   - Connect a test couple with Stripe's test bank details.
   - Give to a fund with card `4242 4242 4242 4242`.
   - Check that the gift appears in "Who's given what".
   - Refund it in Stripe and check that it shows as refunded.
7. **Go live:** switch to the live secret key and live webhook secrets. Couples who connected in test mode connect again in live mode.

Until `STRIPE_SECRET_KEY` is set, funds show only the couple's Venmo or PayPal link. Couples can keep offering that link alongside card gifts.

## 3. Amazon product search (Amazon Associates)

This lets couples search Amazon and add products in one tap. It also fills the "Gift suggestions" panel with Amazon picks by category. Purchases through these links earn WedDesigner the Associates commission.

1. **Join Amazon Associates** (affiliate-program.amazon.com) with WedDesigner's site. Amazon approves Creators API access only after the account makes qualifying sales, so it may not be available on day one.
2. **Create the API credentials:** Associates Central, then Tools, then Creators API.
3. **Set the settings:**
   - `AMAZON_CREATORS_CREDENTIAL_ID`
   - `AMAZON_CREATORS_CREDENTIAL_SECRET`
   - `AMAZON_PARTNER_TAG`, the tracking ID, e.g. `weddesigner-20`
   - Optionally `AMAZON_CREATORS_CREDENTIAL_VERSION` (`3.1` North America, the default) and `AMAZON_MARKETPLACE` (`www.amazon.com`, the default).

Amazon's rules are followed in the code:
- Product details are kept no more than 12 hours, where Amazon allows 24.
- Prices show the time they were checked.
- The "As an Amazon Associate…" line appears wherever Amazon products do.

## 4. WedDesigner's own gift picks

Products that WedDesigner chooses appear first in every couple's "Gift suggestions", from any store. Prices and pictures are refreshed from the store at most once a day.

1. **Choose who can manage them** with `ADMIN_EMAILS`, a comma-separated list of verified sign-in emails. The default is `lts-admin@lambdatechservices.com`.
2. **Add picks:** sign in as one of those accounts and open `/admin/gift-picks`. Paste a product link and choose a category (Kitchen, Dining, Bed & bath, Home, Travel & outdoors).

Without picks or Amazon, the panel tells couples that suggestions are on the way and points them to adding a gift by link.

## Settings at a glance

| Setting | For | Required |
|---|---|---|
| `STRIPE_SECRET_KEY` | Card gifts | Yes, for card gifts |
| `STRIPE_WEBHOOK_SECRET` | Recording gifts, refunds and account changes | Yes, for card gifts |
| `PAYMENTS_SITE_URL` | Return address after paying or connecting | Recommended |
| `PLATFORM_FEE_PERCENT` | WedDesigner's cut | No (0) |
| `CARD_FEE_PAYER` | Who pays the card fee | No (`guest-choice`) |
| `GIFT_MIN`, `GIFT_MAX` | Gift limits | No (5 and 10000) |
| `AMAZON_CREATORS_CREDENTIAL_ID`, `AMAZON_CREATORS_CREDENTIAL_SECRET`, `AMAZON_PARTNER_TAG` | Amazon search and picks | Yes, for Amazon |
| `ADMIN_EMAILS` | Who manages WedDesigner's picks | No |
