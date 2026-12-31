# Testing the couple and guest flow

## Automated tests

Run these before a change goes out. None of them touch live data.

| Part | Command | What it covers |
| --- | --- | --- |
| Backend | `cd backend && npm test` | Routes and helpers, with Firestore and outside services faked (`test/helpers/fakeFirestore.js`) |
| Website | `cd web && npm test` | Helpers in `src/lib` and the API routes, with the backend faked (Vitest) |
| Mobile app | `cd mobile && flutter test` | Models, services, providers and screens |
| Security rules | `cd tests/firebase && npm test` | Firestore rules and the members API, on the local emulators |
| App on a simulator | `mobile/integration_test/` | Real app against the local emulators; see `tests/firebase/README.md` |

## By hand

A walkthrough of WedDesigner from sign-up to a guest's RSVP. Run it on a test
account, ideally against a separate Firebase project, since every save and
publish writes real data.

## Setup

1. **Firebase key for the backend.** The key that was committed to git has
   been revoked by Google. In the Firebase console (Project settings →
   Service accounts), generate a new private key. Never commit it.
   - Local: save it as `backend/firebase/serviceAccount.json`
     (git-ignored).
   - Render: set the environment variable `FIREBASE_SERVICE_ACCOUNT` to the
     file's whole JSON content, then redeploy.
2. **Run the backend locally:** `cd backend && npm install && node app.js`
   (listens on port 4000).
3. **Point the web app at it:** in `web/.env.local` set
   `BACKEND_URL=http://localhost:4000`.
4. **Run the web app:** `cd web && npm run dev`, then open
   http://localhost:3000.

## Couple: build the wedding

- [ ] **Sign up** at /log-in. You can't log in until you click the
      verification email.
- [ ] **Getting started:** enter both names, the date and the place. Press
      "Suggest a code" and check it changes when you press it again and says
      "Available". Typing capitals or spaces in the code should give
      lowercase with dashes.
- [ ] Switch on Our story, Wedding party, Registry and Travel. Each adds a
      step in the sidebar.
- [ ] **Save** (button or Cmd/Ctrl+S). Reload the page: everything is still
      there. Leaving with unsaved changes asks first.
- [ ] **Schedule:** add a ceremony and a reception for everyone, plus one
      event on each side. A clash in time should warn you.
- [ ] **Home page & story:** add a welcome photo and two story chapters, one
      with a photo.
- [ ] **Wedding party & family:** add attendants and a parent on each side,
      with and without photos.
- [ ] **Travel & stay:** a venue, and a hotel with a booking link.
- [ ] **Registry:** two links. A bad link is refused.
- [ ] **FAQs & contacts:** answer a preset question, add your own question,
      add a contact with phone and email.
- [ ] **Guests & RSVPs:** add guests. Invite one to only the side event,
      give one 3 seats, and import a CSV
      (`name,phone,allowedGuests,invitedEvents`, events separated by `|`,
      empty for all).
- [ ] **Theme:** pick a dark preset and the Romantic typeface.
- [ ] **Preview & publish:** the checklist lists what's missing; Publish
      stays off until the "Needed" items are done. Publish.

## Guest: the website

- [ ] Open `/site/<your-code>` in a private window. Before publishing it
      should show "not found"; after, the site.
- [ ] The site uses your colours and typeface; every section you filled in
      appears, and sections you switched off don't.
- [ ] "Add to calendar" downloads an event at the right day and time.
- [ ] **Password:** turn on the guest password in FAQs & contacts, save,
      reload the site. A wrong password is refused; the right one opens the
      site and is remembered. View the page source: the password isn't in it.

## Guest: RSVP

- [ ] Find an invitation with part of the name and the phone typed
      differently (e.g. "+1 (415) 555-0101"). A wrong name or phone is
      refused.
- [ ] The guest sees only the events they're invited to, with time and
      place. Send stays off until every event has an answer.
- [ ] The party-size question only appears for a "yes" and a multi-seat
      invitation.
- [ ] "Change my reply" keeps the answers.
- [ ] Back on the dashboard, Guests & RSVPs shows the replies and the
      per-event counts.
- [ ] Rename an event on Schedule and save: invitations and replies still
      line up.

## Couple: afterwards

- [ ] **Take my wedding offline** on Preview & publish: the site and RSVP
      lookups stop working; publishing again brings them back.
- [ ] **Help:** send a message; it appears on the admin page.
- [ ] **Account:** send a password reset. Delete the account (you'll be asked
      to log in again first if your last sign-in was over 5 minutes ago);
      the site goes offline.

## Mobile app

The app moved to `mobile/`, so run `cd mobile && flutter pub get` first.
Rebuild the Flutter app so it picks up the RSVP changes, then enter the
wedding code: the app should load the wedding and take an RSVP that shows up
on the dashboard.
