> **Folders renamed (Dec 29, 2026):** `wedding-app-builder/` is now `web/`,
> `app-generator/` is now `backend/`, and the Flutter app moved from
> `flutterapp/src/main/resources/flutter_template/` to `mobile/`. Old
> generator code is in `legacy/`. Paths below use the old names.

# Wedding Platform — Refactor Roadmap
**From: Per-Couple App Generation → Multi-Tenant Dynamic App**

---

## The Problem We're Solving

Apple rejected the "generate a unique app per couple" model because it creates thousands of near-identical apps targeting tiny audiences. The fix: **one app on the App Store, infinite weddings inside it.**

The core architectural shift is:
- **Before:** Data injected at compile time (`{{BRIDE_NAME}}` replaced by code generator → ZIP download)
- **After:** Data fetched at runtime from Firestore (one app reads any couple's config dynamically)

---

## Scope Update (Aug 2026) — Mobile Is Not Just a Guest Viewer

Original Phase 2/5 treated the Flutter app as guest-first: enter a wedding code, view a published wedding read-only, with couple/admin editing as an afterthought. That's not the target product.

**The actual goal:** the mobile app has full parity with the web designer. A couple can start building their wedding on weddesigner.io, then open the mobile app, log in with the same account, and keep building — same data, same editing capability, not just a viewer. Guests still use the code-entry path read-only; couples use a login path with full edit access. See **Phase 2R** and **Phase 5R** below, which supersede the shallow versions of those phases originally written.

---

## Current State Snapshot

| Layer | Status | What needs to change |
|---|---|---|
| **Flutter App** | Template-only, placeholder-driven | Full rebuild as a data-driven multi-tenant app |
| **Next.js Designer** | ✅ Saves to Firestore, mostly good | Remove ZIP generation, add Publish/QR code flow |
| **Express App Generator** | Generates custom ZIPs | Deprecate entirely |
| **Firestore Schema** | ✅ Already well-structured | Minor additions for multi-tenancy |

---

## New Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│              Flutter App (ONE app, many weddings)           │
│                                                             │
│  Entry Screen → Find Wedding (by code/slug)                 │
│      ↓                                                      │
│  Firestore fetch → Load WeddingConfig                       │
│      ↓                                                      │
│  Auth Gate → Optional password check                        │
│      ↓                                                      │
│  Dynamic Home → Screens/Theme driven by WeddingConfig       │
└───────────────────────┬─────────────────────────────────────┘
                        │ reads/writes
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    Firestore Database                       │
│   weddingApps/{slug}  ← source of truth for all weddings   │
└───────────────────────┬─────────────────────────────────────┘
                        │ reads/writes
                        ▼
┌─────────────────────────────────────────────────────────────┐
│           Next.js Web Designer (mostly unchanged)           │
│   - Couples design their wedding → saves to Firestore       │
│   - "Publish" button replaces "Generate App"                │
│   - QR code generated for guest sharing                     │
└─────────────────────────────────────────────────────────────┘
```

---

## Phase 1 — Flutter: Foundation & Data Layer
**Goal:** Wire up Firebase and build the data models that replace all placeholders.
**Estimated effort:** 3–4 days

### 1.1 Add Firebase to Flutter
- Add `firebase_core`, `cloud_firestore`, `firebase_auth` to `pubspec.yaml`
- Initialize Firebase in `main.dart`
- Remove `google_fonts`, `shared_preferences`, etc. that are no longer needed at startup (keep for session caching)

### 1.2 Create Data Models
Build typed Dart models that mirror the Firestore schema:

```dart
WeddingConfig
  ├── brideName, groomName, weddingDate, weddingLocation, appName
  ├── selectedColor, selectedFont, selectedFontColor
  ├── backgroundImageUrl
  ├── enableRSVP, rsvpSheetUrl, rsvpDeadline
  ├── enableGallery, galleryDriveUrl
  ├── enableItinerary, enableWeddingParty, enableRegistry
  ├── enableOurStory, enableTravel, enableSettings
  ├── enablePassword, appPassword
  ├── weddingEvents[], brideEvents[], groomEvents[]
  ├── weddingParty { bride[], groom[] }
  ├── faqs[], contactInfo[], registries[]
  └── websiteSlug (used as lookup key)

Event { title, date, time, location, dresscode, description }
PartyMember { name, role, relation, imageUrl }
FamilyMember { name, description, imageUrl }
FAQ { question, answer }
Registry { label, url }
```

### 1.3 Build WeddingDataService
Single service class that:
- Fetches a `weddingApps` Firestore document by `websiteSlug`
- Caches the result in memory for the session
- Exposes a `WeddingConfig` stream or Future
- Handles loading/error states

### 1.4 Add State Management
Add `provider` package. Create `WeddingConfigProvider` so all screens can read config without passing it manually.

---

## Phase 2 — Flutter: Wedding Entry Flow
**Goal:** Replace the hardcoded single-wedding experience with a code-based multi-wedding entry screen.
**Estimated effort:** 2 days

### 2.1 New Entry Screen
The app's first screen (instead of `AuthGate`):

```
┌─────────────────────────┐
│   💍 WeddingApp         │
│                         │
│  Enter your wedding     │
│  code to get started:   │
│                         │
│  [ satya-and-priya    ] │
│                         │
│       [ Find Wedding ]  │
│                         │
│  (Or scan a QR code)    │
└─────────────────────────┘
```

- Stores last-used wedding code in `SharedPreferences` for auto-load on relaunch
- Fetches Firestore doc, shows loading + error states cleanly
- Deep link support: `weddingapp://satya-and-priya` opens directly to correct wedding

### 2.2 Updated Auth Flow
After finding the wedding, the existing password protection logic runs — but now reads `appPassword` and `enablePassword` from `WeddingConfig` instead of `{{APP_PASSWORD}}` placeholder.

> **Superseded by Phase 2R below.** This flow is guest-only. Couples get a separate login path.

---

## Phase 2R — Flutter: Couple Login & Continue-Building Flow
**Goal:** A couple who started their wedding on weddesigner.io can open the mobile app, log in with the same account, and land directly on *their* wedding — in edit mode, not the guest viewer.
**Estimated effort:** 1–2 days
**Status:** Not started. `WeddingConfigProvider.loadWeddingAsOwner()` / `WeddingDataService.fetchBySlugForOwner()` already exist as scaffolding (bypass the `isPublished` gate) but nothing calls them — there is no login screen yet.

### 2R.1 Entry Screen Gets a Second Path
Alongside "Enter your wedding code" (guest), add a **"Log in"** option:

```
┌─────────────────────────┐
│   💍 WeddingApp         │
│                         │
│  [ Log in ]  (couples)  │
│  ───────── or ─────────  │
│  Enter your wedding     │
│  code: [ ... ]  (guests)│
└─────────────────────────┘
```

### 2R.2 Firebase Auth (Same Project as Web)
- Use the **same Firebase project/Auth config** the Next.js app uses (`src/lib/firebaseConfig.ts`), so a couple's web account works unmodified in the app.
- Implement email/password sign-in first (mirrors `src/lib/authService.ts`'s `login()`); add Google sign-in as a follow-up to match `loginWithGoogle()` on web.

### 2R.3 Owner-Based Lookup (Not Slug-Based)
The web app keys each couple's Firestore doc by `weddingApps/{user.uid}` (see `Preview.tsx`: `doc(db, "weddingApps", user.uid)`), not by slug. Add to `WeddingDataService`:
- `fetchByOwnerUid(uid)` / `streamByOwnerUid(uid)` — direct doc-ID lookup, bypasses `isPublished`, works even if the couple hasn't set a `websiteSlug` yet (i.e., wedding not yet started/incomplete).
- On successful login, call this instead of the slug flow, and route to the **in-app builder** (Phase 5R), not `WeddingHomePage`.

---

## Phase 3 — Flutter: Dynamic Theming
**Goal:** Apply each couple's colors and fonts at runtime — no compile-time injection needed.
**Estimated effort:** 1–2 days

### 3.1 Runtime ThemeData
Build a `WeddingTheme` class that takes `selectedColor` and `selectedFont` from `WeddingConfig` and returns a `ThemeData` object. Wrap the whole app in it.

```dart
ThemeData buildTheme(WeddingConfig config) {
  return ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: Color(config.selectedColorHex)),
    textTheme: config.selectedFont == 'Serif'
      ? GoogleFonts.playfairDisplayTextTheme()
      : GoogleFonts.latoTextTheme(),
    ...
  );
}
```

### 3.2 Dynamic Background Images
Home screen background image loaded from Firestore `backgroundImageUrl` via `CachedNetworkImage` instead of a bundled asset.

---

## Phase 4 — Flutter: Rebuild All Screens (Data-Driven)
**Goal:** Replace every placeholder/template screen with a screen that reads from `WeddingConfig`.
**Estimated effort:** 4–5 days

### Screen-by-Screen Plan

| Screen | Current state | New state |
|---|---|---|
| **Home** | `{{BRIDE_NAME}}`, `{{WEDDING_DATE}}` hardcoded | Reads from `WeddingConfig` |
| **Itinerary** | Empty template, marker comments | Renders `weddingEvents[]`, `brideEvents[]`, `groomEvents[]` |
| **Gallery** | `{{DRIVE_FOLDER_ID}}` placeholder | Reads `galleryDriveUrl` from config |
| **Wedding Party** | Empty template | Renders `weddingParty.bride[]` + `weddingParty.groom[]` |
| **Our Family** | Empty template | Renders family members from config |
| **RSVP** | `{{SHEET_ID}}` placeholder | Reads `rsvpSheetUrl` from config |
| **Registry** | Empty template | Renders `registries[]` from config |
| **Settings** | Hardcoded FAQ + contacts | Reads `faqs[]` + `contactInfo[]` from config |

### 4.1 Dynamic Navigation
The bottom nav bar only shows tabs for enabled screens:

```dart
// Only show tabs the couple turned on
if (config.enableGallery) tabs.add(GalleryTab());
if (config.enableItinerary) tabs.add(ItineraryTab());
if (config.enableWeddingParty) tabs.add(WeddingPartyTab());
// etc.
```

---

## Phase 5 — Flutter: User Roles
**Goal:** Support guests, couples, and admins in the same app.
**Estimated effort:** 2 days

### 5.1 Guest Mode (default)
- Enter wedding code → view wedding → RSVP
- Read-only access

### 5.2 Couple / Admin Mode
- Firebase Auth login within the app
- Couple can edit their own wedding config directly in the app
- Admin can send push notifications from the app

### 5.3 Push Notifications
- Add `firebase_messaging` + `flutter_local_notifications`
- Subscribe guests to a wedding topic on entry (e.g., `wedding_satya-and-priya`)
- Couple/admin can send blasts from the app or web designer

> **5.2 is superseded by Phase 5R below** — "couple can edit their own wedding config directly in the app" turned out to mean full parity with the web builder, not light editing.

---

## Phase 5R — Flutter: Full In-App Builder (Web Parity)
**Goal:** Every section a couple can build on weddesigner.io, they can also build in the mobile app, writing to the same Firestore doc. No web-only editing capability.
**Estimated effort:** 6–8 days (this is the largest remaining chunk of work in the whole refactor)
**Status:** Not started — every screen in `flutter_template/lib/` today is read-only (guest viewer). None of them have edit forms.

### 5R.1 Reference: What the Web Builder Actually Has
The Next.js wizard (`src/components/mobile/*.tsx`) is the source of truth for scope — each of these becomes a Flutter editor screen against `WeddingConfig`:

| Web step component | Flutter editor to build | Firestore fields it writes |
|---|---|---|
| `AppInfo.tsx` | `CoreInfoEditor` | `brideName`, `groomName`, `weddingDate`, `weddingLocation`, `appName` |
| `Themes.tsx` | `ThemeEditor` | `selectedFont`, `selectedColor`, `selectedFontColor`, `backgroundImage` (Storage upload) |
| `SaveTheDate.tsx` | `SaveTheDateEditor` | `enableSaveDate`, `saveTheDateImage` (Storage upload) |
| `RSVPAndGallery.tsx` | `RSVPGalleryEditor` | `enableRSVP`, `rsvpSheetUrl`, `rsvpDeadline`, `enableGallery`, `galleryDriveUrl` |
| `OurStory.tsx` | `OurStoryEditor` | `enableStory`, `storySections[]` (repeatable title/paragraph/image, each with Storage upload) |
| `Travel.tsx` | `TravelEditor` | `enableTravel`, `hotelDetails[]`, `venueDetails[]` |
| `WeddingParty.tsx` | `WeddingPartyEditor` | `enableWeddingParty`, `weddingParty.bride[]` / `.groom[]` (name/role/relation + photo upload each) |
| `Registry.tsx` (mobile) | `RegistryEditor` | `enableRegistry`, `registries[]` (label/url) |
| `Settings.tsx` (mobile) | `SettingsEditor` | `enableSettings`, `faqs[]`, `contactInfo[]` |
| `Notifications.tsx` | `NotificationsEditor` | `notifications[]`, `enableRSVPNotification`, `enableEventNotification`, `enablePlannerUpdates` — ties into Phase 5.3 push |
| — (itinerary editing has no dedicated web step yet; events are edited elsewhere) | `ItineraryEditor` | `weddingEvents[]`, `brideEvents[]`, `groomEvents[]` |

`FormState` (`src/types/FormState.ts`) is the authoritative field list — the Dart `WeddingConfig` model (already built in Phase 1) needs a pass to confirm every field above has a corresponding writable property, not just a readable one.

### 5R.2 New Shared Infra (doesn't exist yet)
- **`WeddingConfigWriter` service** — mirrors `saveFormToFirestore.ts`: merges partial edits into `weddingApps/{uid}`, keeps web and app from clobbering each other's writes.
- **Image upload helper** — wraps Firebase Storage upload (mirrors the `uploadBytes`/`getDownloadURL` calls in `Preview.tsx`) for background image, save-the-date image, story images, and party member photos. Needs an image-picker package (`image_picker`) not currently in `pubspec.yaml`.
- **Form validation port** — mirrors `FormValidation.tsx`'s `validateRequiredFields` so the app enforces the same required-field rules as web before allowing publish.
- **Builder shell/navigation** — a step-based or side-menu flow analogous to `AppInfo.tsx`'s wizard, replacing `WeddingHomePage` as the post-login destination for the wedding's owner.
- **Live cross-platform sync** — since couples may edit from both web and app, editor screens should use `streamByOwnerUid()` (Firestore snapshots), not one-shot fetches, so a change made on web appears in the app without a manual refresh (and vice versa).

### 5R.3 Suggested Build Order
1. `WeddingConfigWriter` + image upload helper (everything else depends on these)
2. `CoreInfoEditor` + `ThemeEditor` (smallest surface, proves the write path end-to-end)
3. `SaveTheDateEditor`, `RSVPGalleryEditor`, `TravelEditor`, `RegistryEditor` (simple field/list editors)
4. `OurStoryEditor`, `WeddingPartyEditor` (repeatable items + image upload — more complex)
5. `ItineraryEditor`, `SettingsEditor`, `NotificationsEditor`
6. Builder shell navigation + publish/validation parity with web

---

## Phase 6 — Web Designer: Remove ZIP Generation
**Goal:** Clean up the Next.js designer now that app generation is gone.
**Estimated effort:** 1 day

### 6.1 Replace "Generate App" with "Publish"
- Remove the generate/download ZIP button and all associated UI
- Add a **Publish** button that sets `isPublished: true` on the Firestore doc
- Add a **Unpublish** option for couples who want to hide their wedding temporarily

### 6.2 Add QR Code + Sharing
- After publishing, show a QR code encoding the wedding slug
- "Share link" button that copies `https://weddingapp.com/satya-and-priya`
- Works for both web browser access and deep-linking into the mobile app

### 6.3 Live App Preview
- Add a mobile preview panel in the designer
- Shows what guests will actually see in real time as the couple configures

---

## Phase 7 — Backend: Deprecate App Generator
**Goal:** Decommission the Express app-generator service.
**Estimated effort:** 0.5 days

### 7.1 Keep What's Useful
- `/api/wedding/:code` endpoint — keep this, it's used by the public web site
- Push notifications: OneSignal `/send-blast` replaced by Firebase Cloud Messaging (`backend/routes/push.js`)
- Remove `/api/generate-app` entirely

### 7.2 Clean Up Infrastructure
- Remove `app-generator` from CI/CD pipelines in `buildspec-backend.yaml`
- Archive or delete the `flutterapp` template directory (it's no longer cloned)

---

## Phase 8 — Flutter Web Build
**Goal:** The same Flutter codebase serves both the mobile app and a web browser experience.
**Estimated effort:** 1–2 days

### 8.1 Flutter Web Support
- Flutter already has web support scaffolded (`web/` directory exists)
- Ensure all screens are responsive for desktop/tablet browser
- Handle web-specific navigation (URL routing with `go_router`)
- Deploy Flutter web build to a CDN/Vercel alongside the Next.js designer

### 8.2 Routing Strategy
```
weddingapp.com/                    → Designer (Next.js)
weddingapp.com/view/[slug]         → Flutter Web (guest view)
weddingapp.com/view/[slug]/admin   → Flutter Web (couple/admin view)
```

---

## Recommended Execution Order

| # | Phase | Status | Why this order |
|---|---|---|---|
| **1** | Phase 1 — Data Layer | ✅ Done | Everything else depends on this |
| **2** | Phase 2 — Guest Entry Screen | ✅ Done | Gets the multi-tenant shell working |
| **3** | Phase 3 — Dynamic Theming | ✅ Done | Quick win, makes it feel alive |
| **4** | Phase 4 — Rebuild Screens (guest viewer) | ✅ Done | The bulk of the read-only Flutter work |
| **5** | **Phase 2R — Couple Login** | 🔲 Not started | Unlocks the owner path; small and unblocks 5R |
| **6** | **Phase 5R — Full In-App Builder** | 🔲 Not started | The actual "mobile = webapp" goal; largest remaining chunk |
| **7** | Phase 6 — Web Designer Cleanup (publish/QR/unpublish) | 🔲 Not started | Can run in parallel with 2R/5R |
| **8** | Phase 5.3 — Push Notifications | 🔲 Not started | Builds on a working, logged-in app |
| **9** | Phase 8 — Flutter Web | 🔲 Barely started (scaffold only) | Polish phase |
| **10** | Phase 7 — Deprecate Backend | 🟡 Partially done | Do last once Flutter app is live; old app-generator + dead Spring Boot service still need deleting |

---

## Key Design Decisions

**Why Firestore (not a custom REST API)?**
The web designer already writes to Firestore. The Flutter app reading from the same Firestore collection means zero extra backend work for the core data flow.

**Why Provider (not Bloc/Riverpod)?**
The app is relatively simple in terms of state — one loaded config, a few async fetches. Provider keeps it lightweight. Can migrate to Riverpod later if complexity grows.

**Why keep Google Sheets for RSVP (for now)?**
The existing RSVP infrastructure works and couples are already using it. This can be migrated to Firestore in a future iteration — it's not blocking the multi-tenant refactor.

**Why Flutter Web instead of a separate web app?**
You already have the Flutter screens built (or being rebuilt). Maintaining one codebase for both mobile and web is significantly less work than building and syncing two separate apps.

---

## What We're NOT Changing (Yet)

- The Next.js designer UI — it's already solid
- The Firestore schema — it already matches what we need
- Google Drive photo integration — still works fine dynamically
- Google Sheets RSVP — still works fine dynamically
- Firebase Auth for couple accounts — already set up on the web side

---

## Files That Will Change Most

**Flutter (high impact — major rewrites):**
- `lib/main.dart` — new entry screen, Firebase init, Provider setup
- `lib/common/layout/layout.dart` — dynamic navigation
- `lib/itinerary.dart`, `our_family.dart`, `wedding_party.dart`, `registry.dart`, `settings.dart` — all become data-driven

**Flutter (new files to create):**
- `lib/services/wedding_data_service.dart` ✅ exists
- `lib/models/wedding_config.dart` (and related models) ✅ exists
- `lib/providers/wedding_config_provider.dart` ✅ exists
- `lib/screens/entry_screen.dart` — currently inline in `main.dart`, not split out
- `lib/theme/wedding_theme.dart` ✅ exists

**Flutter (new files for Phase 2R + 5R — none of these exist yet):**
- `lib/screens/login_screen.dart` — Firebase Auth email/password (+ Google) sign-in
- `lib/services/wedding_config_writer.dart` — Firestore writes/merges to `weddingApps/{uid}`
- `lib/services/image_upload_service.dart` — Firebase Storage uploads for photos
- `lib/utils/form_validation.dart` — port of `FormValidation.tsx`'s required-field checks
- `lib/screens/builder/` — one editor screen per web step: `core_info_editor.dart`, `theme_editor.dart`, `save_the_date_editor.dart`, `rsvp_gallery_editor.dart`, `our_story_editor.dart`, `travel_editor.dart`, `wedding_party_editor.dart`, `itinerary_editor.dart`, `registry_editor.dart`, `settings_editor.dart`, `notifications_editor.dart`
- `lib/screens/builder/builder_shell.dart` — navigation shell replacing `WeddingHomePage` for the wedding owner

**Next.js (low impact — targeted changes):**
- Remove generate/download ZIP flow
- Add publish button + QR code component

**Backend (deprecation):**
- `app-generator/` — archive/remove
