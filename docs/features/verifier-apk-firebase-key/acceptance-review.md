# Acceptance review: verifier-apk-firebase-key

## Cycle 1 (2026-12-10): PASS

| AC | Status | Evidence |
|---|---|---|
| AC1 full config per profile, own project, emulators off | MET | preview/production keys match the prod portal key; staging matches the staging key; all emulators=0; test covers every profile |
| AC2 1.3.1 opens without a crash | MET | emulator: versionName 1.3.1 running; no FATAL EXCEPTION or "Firebase is not configured"; Sign in screen |
| AC3 no local-only setting reaches the build | MET | .easignore excludes .env and .env*.local; no profile sets the emulator host |
| AC4 gates | MET | jest 924/924, tsc, lint |

Defects: (1) low: unused eslint-disable comment in the new test caused a lint warning; removed after the review. (2) info: eas.json/app.json also carry earlier uncommitted work (staging profile, permission text); commit separately.
