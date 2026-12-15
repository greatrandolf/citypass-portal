# UI test report: verifier-apk-firebase-key

## 2026-12-10, local Pixel_9 Android emulator

| APK | Result |
|---|---|
| 1.3.0 (EAS aedb1bff, preview) | Closes ~1 s after launch. Logcat: FATAL EXCEPTION, `Firebase is not configured. Set EXPO_PUBLIC_FIREBASE_API_KEY` in AuthProvider. |
| 1.3.1 (EAS 3e0ae91e, preview) | versionName 1.3.1. Opens to the Sign in screen and is still running after 20 s; no FATAL EXCEPTION or "Firebase is not configured" in logcat (screenshots/apk-1.3.1-launch.png). |

Not tested: signing in and scanning (needs a real inspector account and a printed card on a phone).

Result: PASS (launch).
