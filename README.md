# WedDesigner

Wedding websites and a guest app, built together. Couples build their
wedding on the web (weddesigner.io); guests RSVP on the website or in the
mobile app, which serves couples, the wedding party and guests.

## Folders

| Folder | What it is | Stack |
| --- | --- | --- |
| `web/` | The website: homepage, the couple's dashboard, and each couple's wedding site at `/site/<wedding-code>` | Next.js, Tailwind, Firebase Auth and Firestore |
| `backend/` | Shared API the wedding site, the mobile app and RSVPs read and save wedding data through. Holds the Firebase admin key. | Node, Express, firebase-admin |
| `mobile/` | The mobile app guests and couples open with a wedding code | Flutter |
| `legacy/` | Code from the old one-app-per-couple builder, no longer used. Kept for now; see `legacy/README.md`. | |

`TESTING.md` walks through setting everything up locally and testing the
couple and guest flow end to end. `REFACTOR_ROADMAP.md` records the earlier
refactoring plan.

## Running locally

1. **Backend** (port 4000). Put a Firebase service account key at
   `backend/firebase/serviceAccount.json` (git-ignored; never commit it), or
   set `FIREBASE_SERVICE_ACCOUNT` to the key's JSON.

   ```bash
   cd backend && npm install && node app.js
   ```

2. **Website** (port 3000). Firebase web config goes in `web/.env`; set
   `BACKEND_URL=http://localhost:4000` in `web/.env.local` to use the local
   backend.

   ```bash
   cd web && npm install && npm run dev
   ```

3. **Mobile app**

   ```bash
   cd mobile && flutter pub get && flutter run
   ```

## Deploying

- `backend/` runs on Render. Set `FIREBASE_SERVICE_ACCOUNT` there.
- `buildspec-frontend.yaml` and `buildspec-backend.yaml` are AWS CodeBuild
  specs for `web/` and `backend/`.
