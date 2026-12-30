# Roles per wedding and chats

Status: built on branch `feature/roles-and-chats`. Not merged and not
deployed. The shape below was suggested on the call with Satya and still
needs his confirmation; the open questions at the end are his to decide.

## The model

- **One account per person.** It's the same WedDesigner login as the website.
- **A role in each wedding.** Each wedding a person belongs to gives them
  exactly one role there: `couple`, `wedding_party`, `guest` or `vendor`. So
  one person can be wedding party at wedding A, a guest at B and the couple
  at C. A vendor working many weddings is the same: vendor in each.
- **The app opens on a wedding switcher** listing every wedding the person
  belongs to, with their role in each. Chats and permissions follow the
  selected wedding. Someone in exactly one wedding goes straight into it, and
  the app reopens the wedding they last had open.
- **The account that made a wedding** (its id is that account's uid) is always
  the couple there. It can't be removed or demoted.

| Role | Sees the wedding | Party chat | Vendor threads | Manages people | Edits the wedding |
| --- | --- | --- | --- | --- | --- |
| Couple (made the wedding) | yes | yes | all | yes | yes |
| Couple (creator/admin they added) | yes | yes | all | yes, except adding or removing creators | yes, including the guest list and RSVPs |
| Wedding party | yes | yes | no | no | no |
| Guest | yes | no | no | no | no |
| Vendor | yes | no | own thread only | no | no |

The table is written down in four places, which must change together:
`backend/lib/roles.js`, `mobile/lib/models/wedding_role.dart`,
`firestore.rules` and `storage.rules`.

## Creators/admins

Satya's call (Dec 29, 2026): the couple can add another account as a
**creator/admin** to edit their wedding with them, e.g. a partner, parent or
planner. A creator is the `couple` role given to an invited account:

- They edit everything the couple can: the wedding's details, photos, theme,
  publishing, the guest list and RSVPs, and they manage people.
- Only the account that made the wedding adds or removes creators. It can't be
  removed itself, and a creator can't delete the wedding.
- **Website:** Getting started has a "Who can edit this wedding" card (add a
  creator: makes a code; see who's joined; cancel or remove). Anyone signed in
  can enter a code from the dashboard sidebar ("Have a code? Join a wedding").
  Someone who can edit more than one wedding picks which in the sidebar; the
  choice is remembered on that device. Their own wedding stays a choice.
- **App:** the wedding hub shows **Edit wedding** to creators too; the builder
  saves to the shared wedding.
- **How it's enforced:** `firestore.rules` let the couple role update the
  wedding and its guest list (create and delete stay with the account that made
  it); `storage.rules` let them upload photos (they read the role from
  Firestore); the backend's guest-list and RSVP routes take an `X-Wedding-Id`
  header and check the role (`requireOwner` in `routes/rsvp.js`). The website
  sends that header from `lib/authedFetch.ts`; which wedding is being edited
  lives in `lib/currentWedding.ts`.

## Chats (starting small)

- **One group chat per wedding** (`party`) for the couple and the wedding party.
- **One thread per vendor** (`vendor_{uid}`) between that vendor and the
  couple. Vendors never see the party chat or each other's threads.
- Text only. Messages can be sent but not edited or deleted. The app reads
  and writes them straight to Firestore, so they arrive live; `firestore.rules`
  enforce who may read and post, and that a sender can't pretend to be someone
  else.
- When someone is removed or changes role they lose access at once. Their past
  messages stay. A former vendor's thread stays with the couple, marked as no
  longer active.

## Joining: invitation codes

The couple open **People** in the app, tap **Invite**, choose a role (and for
a vendor what they do), and get a code like `ABCD-EFGH` plus a ready-to-paste
message. The person installs the app, signs in or signs up, taps **Join a
wedding** and enters the code. Codes work once, last 30 days and can be
cancelled. Nothing is sent by SMS or email yet (see open questions).

Guests can still open a wedding by its code **without an account**, exactly
as before. Someone signed in can also enter the couple's **wedding code**
(the one chosen on the website, any length) under **Join a wedding**: that
adds them to the wedding as a guest, or keeps the role they already have.

Both kinds of code follow one set of rules, in `backend/lib/codes.js`: wedding
codes are lower-case letters, digits and dashes with no length limit (typed in
any case, spaces read as dashes); invitation codes are 8 characters with no
0/O or 1/I/L. The website and the app don't check codes themselves. They ask
the backend: `GET /api/codes/:code` (what a code opens), `POST
/api/codes/check` (is a wedding code free) and `POST /api/members/join`.

## Where things are

| Part | Files |
| --- | --- |
| Backend API `/api/members` | `backend/routes/members.js`, `backend/lib/roles.js` (mounted in `app.js`) |
| Security rules | `firestore.rules` (members, chats, messages, invites) |
| App: sign-in for every role | `mobile/lib/providers/account_provider.dart`, `screens/login_screen.dart` |
| App: switcher, wedding hub, people | `mobile/lib/screens/account/` |
| App: chats | `mobile/lib/screens/chats/`, `mobile/lib/services/chat_service.dart` |
| Tests | `tests/firebase/` (rules and API, on emulators), `mobile/test/roles_and_chats_test.dart`, `mobile/integration_test/` |

Data:

```
weddingApps/{weddingId}/members/{uid}       role, displayName, vendorCategory, joinedAt
weddingApps/{weddingId}/chats/{chatId}      'party' | 'vendor_{uid}', last-message preview
weddingApps/{weddingId}/chats/{chatId}/messages/{id}   senderUid, senderName, text, createdAt
users/{uid}/weddings/{weddingId}            the person's own list, for the switcher
weddingInvites/{code}                       backend only
```

Only the backend writes members, invitations and chat records (joining
touches two people's data and needs the code checked where nobody can read
it). The app writes only messages and the chat preview.

## Before this can ship

1. Satya confirms the model and answers the open questions below.
2. Deploy `firestore.rules` and `storage.rules`
   (`firebase deploy --only firestore:rules,storage`) and the backend together.
   The storage rules read members from Firestore, so the first deploy asks to
   let Storage read Firestore: say yes. The app's new screens call `/api/members`, which doesn't
   exist on Render until the backend is deployed.
3. Merge to master only when the beta tester's build can take it: couples now
   land on the wedding switcher after logging in instead of the builder
   (one more tap: their wedding, then **Edit wedding**).
4. Release a new app build.

## Open questions for Satya

1. **Push notifications for new messages.** Without them people only see
   messages with the app open. Options: send them from our backend on Render
   with Firebase Cloud Messaging (free, no new service, but messages would go
   through the backend instead of straight to Firestore), or Firebase Cloud
   Functions (needs the paid Blaze plan), or a paid chat service (Stream,
   Sendbird) instead of our own chat. Not built.
2. **Who may message whom beyond this.** Guests have no chat today. Should
   there be a guest announcements channel from the couple, a chat for one
   side's wedding party only, direct messages between wedding-party members,
   or vendor-to-wedding-party threads (e.g. the photographer and the best man)?
3. **Sending invitations.** Today the couple copy a code and send it
   themselves. Sending by SMS or email from WedDesigner needs a provider
   (e.g. Twilio, SendGrid), which costs money per message.
4. **Linking the guest list to accounts.** Guests on the RSVP list
   (`weddingApps/{id}/guests`) and guest members are separate. Should a guest
   who joins be matched to their RSVP entry (by phone or email), and should
   the couple be able to invite their whole guest list at once? This overlaps
   with the RSVP work on another branch, so it was left alone.
5. ~~What an invited partner can do.~~ Decided: they're a creator/admin and
   edit everything (see "Creators/admins" above).
6. **Wedding party on the website vs in the app.** The wedding-party section
   of the site (names and photos) and wedding-party members in the app are
   separate lists. Link them?
7. **Leaving and deleting.** When someone deletes their account, their past
   messages in other weddings' chats stay, under their name. Keep, anonymise
   ("Former member") or delete?
8. **Message history and moderation.** Keep messages forever? Should the
   couple be able to delete messages in their wedding's chats?

## Not built yet (beyond the questions above)

- People management on the website beyond creators (inviting the wedding
  party, guests and vendors is in the app only).
- Unread counts and read receipts; photos and files in chats; loading
  messages older than the latest 200.
- Invitation links that open the app directly (deep links).
