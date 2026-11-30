# AtmoAI Android starter

Native Java application registered in the existing Firebase project `atmo-ai`:

- Package/application ID: `com.helloagit.atmoai` (explicitly approved by owner).
- Firebase app ID: `1:801145508086:android:3cd4f91a97a416892e5cd7`.
- Config: `app/google-services.json`, downloaded using the Firebase CLI.
- Google services plugin 4.6.0 and Firebase BoM 35.2.0 were resolved from official
  Google Maven metadata on 2026-11-30. AGP 9.4.0 uses Gradle 9.6.0.

Open this directory in a compatible Android Studio version. Install Android SDK
36 and use JDK 17+ (JDK 21 is also suitable). Sync Gradle and run the `app` module
on an Android 7.0/API 24+ emulator or device. Firebase Auth 25 requires API 24.
Alternatively:

```sh
./gradlew :app:assembleDebug :app:lintDebug
```

Windows: `gradlew.bat :app:assembleDebug :app:lintDebug`.
The debug APK is `app/build/outputs/apk/debug/app-debug.apk` after a successful build.
No release signing key is included. This project is not published on Google Play.

The starter implements native email/password registration, login, password reset,
logout, private Firestore history, and explicit manual-note saving/deletion.
It uses the same bounded summary schema/rules as the web app. Missing optional
numeric fields remain null. Manual notes are labelled; they are not scientific
measurements. Photos and GPS are not collected. Firestore uses an in-memory cache;
Firebase Auth persists sign-in until logout. Device backups are disabled.

Native photo analysis and hybrid AI inference are not implemented. The web-studio
button opens the deployed Hosting app in the external browser. Registering an
Android app does not turn Firebase Hosting into an APK distribution service.
Email/password does not require a SHA certificate fingerprint; add SHA-256/Play
Integrity setup when adding Android App Check. No App Check debug tokens are
embedded. Test native account/history flows on a device before broad release.
