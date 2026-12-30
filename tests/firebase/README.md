# Firebase tests (local emulators only)

Tests for roles and chats (see `docs/ROLES_AND_CHATS.md`). Everything here
runs against the Firebase emulators on your machine and never touches the
live project.

Needs Node 20, the Firebase CLI and Java (for the Firestore emulator), and
`npm install` in `backend/`.

## Security rules and the members API

```bash
cd tests/firebase
npm install
npm test
```

Starts the Firestore and Auth emulators under the demo project
`demo-weddesigner` (demo projects can't reach any real Firebase project),
runs `rules.test.js` and `members.test.js`, and stops them.

## Trying the app end to end

1. Start the emulators (this uses the app's project id so the app's own
   config connects, but only the emulators are started):

   ```bash
   cd tests/firebase
   firebase emulators:start --config firebase.json --project wedding-app-builder --only firestore,auth
   ```

2. In another terminal, run the backend against them on port 4100:

   ```bash
   cd backend
   PORT=4100 FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199 \
     GCLOUD_PROJECT=wedding-app-builder node app.js
   ```

   With `FIRESTORE_EMULATOR_HOST` set the backend ignores any real key.

3. Seed some people and weddings (refuses to run without the emulator
   variables):

   ```bash
   cd tests/firebase
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199 \
     GCLOUD_PROJECT=wedding-app-builder BACKEND_URL=http://localhost:4100 node seed-app-demo.js
   ```

   Maya (`maya@example.test`) is wedding party at Priya & Arjun's, a guest at
   Lena & Tom's and the couple of her own wedding; Rio (`rio@example.test`) is
   the DJ at Priya & Arjun's; Priya (`priya@example.test`) is that couple.
   Password `secret123` for all.

4. Run the app on an iOS simulator pointed at them, by hand or with the
   integration test:

   ```bash
   cd mobile
   flutter run --dart-define=USE_FIREBASE_EMULATORS=true --dart-define=BACKEND_URL=http://localhost:4100
   flutter test integration_test/roles_chats_test.dart -d <simulator id> \
     --dart-define=USE_FIREBASE_EMULATORS=true --dart-define=BACKEND_URL=http://localhost:4100
   ```

   On an Android emulator add `--dart-define=EMULATOR_HOST=10.0.2.2` and use
   `BACKEND_URL=http://10.0.2.2:4100` (not tried yet; Android may block plain http).

`node seed-app-demo.js check` prints the messages stored in each chat.
