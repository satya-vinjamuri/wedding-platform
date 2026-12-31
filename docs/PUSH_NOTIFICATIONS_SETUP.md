# Push notifications: what Satya needs to set up

The app gets push notifications through Firebase Cloud Messaging (FCM). FCM replaces OneSignal, which has been removed.

**What the app does:**
- Asks to show notifications when it opens.
- Follows the open wedding, so it gets the couple's announcements.
- While signed in, registers the phone with the backend, so a push can reach one person: the test push below.
- Signing out unregisters the phone.

**What the backend does:**
- Sends with the Firebase service account from the `FIREBASE_SERVICE_ACCOUNT` setting. It's never in the code.
- `POST /api/push/devices` and `/api/push/devices/remove`: phones register and unregister.
- `POST /api/push/:weddingId/announce`: the couple send an announcement to everyone following their wedding.
- `POST /api/push/test`: a test push to the signed-in person's own phones.
- `scripts/send-test-push.js`: the same test, from the command line.

Android phones work as soon as the app and backend are deployed. iPhones also need Apple's push key in Firebase, which is the step below.

## 1. Apple push key (Apple Developer account)

1. Go to developer.apple.com, then **Account**, then **Certificates, IDs & Profiles**, then **Keys**, then **+**.
2. Name it, e.g. `WedDesigner APNs`, and tick **Apple Push Notifications service (APNs)**.
   - If it asks you to configure it, choose **Sandbox & Production**.
3. Choose **Continue**, then **Register**, then **Download**.
   - The `.p8` file downloads only once. Keep it somewhere safe, never in the repo.
4. Write down:
   - **Key ID:** shown on the key's page.
   - **Team ID:** `6542V2XN43`, the team in the Xcode project. It's at the top right of the developer site.
5. Under **Identifiers**, open the app's ID, `com.satyavinjamuri.wedDesigner`, and check **Push Notifications** is ticked. Xcode's automatic signing usually turns it on the next time it builds the app.

## 2. Give the key to Firebase

In the Firebase console:
1. Open project `wedding-app-builder`.
2. Go to **Project settings**, then **Cloud Messaging**.
3. Under **Apple app configuration**, find the iOS app `com.satyavinjamuri.wedDesigner`.
4. Under **APNs Authentication Key**, choose **Upload** and enter the `.p8` file, the Key ID and the Team ID.

One key covers both test builds and App Store builds.

## 3. Backend setting (Render)

`FIREBASE_SERVICE_ACCOUNT` must hold the current service account key's JSON. The old key, id `e1b57ef6…`, is revoked and won't work. The backend already uses this setting for Firestore, so it's probably set; check it's the new key.

## 4. Test push to your own phone

1. Install a build that includes the push code on your iPhone, from Xcode or with `flutter run --release` on the device.
2. Open the app, allow notifications, and sign in.
3. Send a test push, either way:
   - **From the backend folder**, with the service account available: `node scripts/send-test-push.js <your account email>`
   - **Without the backend folder:** call `POST /api/push/test` while signed in.

`node scripts/send-test-push.js --check` checks the credentials with a dry run, which delivers nothing.

## 5. OneSignal

The OneSignal code and its REST key are gone from the code. The key is still in git history, though, and the repo is public. In OneSignal's dashboard:
- Delete the app, or reset its REST API key.

A test call in December already got 401, so the key looks dead, but deleting the app makes sure. The old app-generator templates under `legacy/` still mention OneSignal's app id. That id isn't a secret, and nothing builds from those templates.
