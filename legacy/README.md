# Legacy code

Left over from when WedDesigner built a separate mobile app for each couple.
Nothing here is used by the website, the backend or the mobile app. It is
kept until the planned cleanup, then can be deleted.

| Folder | What it was | Used to live at |
| --- | --- | --- |
| `backend-app-generator/` | The backend's "generate app" route, its Flutter template copy and generated output | `app-generator/routes/generateApp.js`, `app-generator/utils/flutterGenerator.js`, `app-generator/templates/`, `app-generator/generated_apps/` |
| `flutter-app-builder-service/` | A Java (Spring Boot, Gradle) service that copied the Flutter template per couple | `flutterapp/` (the live Flutter app inside it moved to `mobile/`) |
| `old.tsx` | An old page component | `old.tsx` |
