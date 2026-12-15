# Verifier APK closes on launch (missing Firebase API key)

## Request (2026-12-10)
"please fix the crash expo build android"

## Reproduction
APK 1.3.0 (EAS build aedb1bff, profile `preview`) installed on the local Pixel_9 emulator closes about a second after launch. Logcat: `JavascriptException: Error: Firebase is not configured. Set EXPO_PUBLIC_FIREBASE_API_KEY …` thrown in `AuthProvider` (`parseFirebaseConfig`, src/services/firebase/config.ts).

## Root cause
Builds run with `EAS_NO_VCS=1`, which uploads the project folder minus `.easignore`. `.easignore` (added 2026-12-07) excludes `.env`, correctly, since that file also turns the local emulators on. Earlier APKs got EXPO_PUBLIC_FIREBASE_API_KEY from the uploaded `.env`; the `preview` and `production` profiles in `eas.json` never set it (only `staging` did). So 1.3.0 was built without the key.

## Fix
- `eas.json`: add the prod Firebase web API key (`citypass-29c3b`, the same value the prod portal ships in env/prod.env) to the `preview` and `production` profiles, matching `staging`. It is a public client identifier, compiled into every app.
- Regression test `src/services/firebase/__tests__/eas-build-profiles.test.ts`: every profile yields a complete config via `parseFirebaseConfig`, for its own project, with emulators off. Fails when the preview key is removed.
- app.json version 1.3.0 → 1.3.1 for the rebuilt APK.

## Acceptance criteria
- **AC1** Every EAS build profile carries the full Firebase config for its project with emulators off (test).
- **AC2** A new `preview` APK opens on the emulator past the first screen without a crash (logcat has no FATAL EXCEPTION for the app).
- **AC3** No local-only setting (emulator switch, `.env`) reaches the build; `.easignore` still excludes `.env`.
- **AC4** Gates: Verifier jest, tsc, lint.

## Risks
- The 1.3.0 APK must not be installed; replace it with 1.3.1.
