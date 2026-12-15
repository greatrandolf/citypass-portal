NOT READY

# Release review: CI Location (ci-location-verification)

Reviewer: Final Release Reviewer (read-only). Date: 2026-12-15. Cycle: after fix cycle 1 (1 of 3 used).
I ran every check below myself in this cycle, one heavy suite at a time. I did not stop the running emulators or Metro, and I did not deploy.

**Verdict: NOT READY.** The only blocker is the manual Android check (AC44–AC46), which is still pending because the phone is unplugged. Every automated gate passes: tests, typecheck, lint, build, the emulator suite, defect status and diff hygiene. No code change is needed. When AC44–AC46 pass on the device and are recorded, the feature can be marked RELEASE READY without another code review, unless the device check finds a defect.

**Would I release with AC44–AC46 pending? No.** Those three criteria are the only coverage of the native camera and GPS paths: a real `takePictureAsync` on Android, real GPS accuracy against the ±50 m gate, airplane-mode save and retry, and two `CameraView`s across the Scanner and CI Location tabs. Jest replaces all of these with fakes. The plan lists them as acceptance criteria, and this gate needs every criterion MET. The code can sit on a branch in the meantime. It should not merge to `main` or go out in a build until the device pass is done.

## Checks

| # | Check | Result | Evidence (command, exit status) |
|---|---|---|---|
| 1a | Inspector app tests | PASS | `citypass/`: `npx jest --ci`, exit 0. 77/77 suites, 1027/1027 tests |
| 1b | Portal tests | PASS | `citypass-portal/`: `npx jest --ci`, exit 0. 121/121 suites, 1393/1393 tests (first run, run alone) |
| 1c | Backend unit tests | PASS | `citypass-backend/functions/`: `npm test`, exit 0. 34 files, 745/745 |
| 1d | Backend emulator and regression suite | PASS | `citypass-backend/functions/`: `npm run test:emulator`, exit 0. 42 files, 1003/1003, "Script exited successfully (code 0)", no "Unhandled" in the output |
| 1e | Backend build | PASS | `npm run build`, exit 0 |
| 2 | Typecheck | PASS | `citypass/` `npx tsc --noEmit` exit 0; `citypass-portal/` `npx tsc --noEmit` exit 0; backend `npm run lint` (`tsc --noEmit` + `tsc -p tsconfig.dev.json`) exit 0 |
| 3 | Lint | PASS | `citypass/` `npx expo lint` exit 0; `citypass-portal/` `npx expo lint` exit 0, no warnings |
| 4 | Review verdict | PASS | `acceptance-review.md`: PASS after fix cycle 1, re-reviewed after the fixes |
| 5 | No open critical or major bugs | PASS | `ui-test-report.md`: no defects. `acceptance-review.md`: the cycle 0 major (flaky emulator test) is FIXED, and my emulator run is clean too. What remains is one accepted design item, one nit and one device-only observation (see below) |
| 6 | Fixes have regression tests | PASS | There is no separate `fix-report.md`. Fix cycle 1 is recorded in `acceptance-review.md`: defects 1 and 3–6 are FIXED, each with named tests, and the app test count went from 1016 to 1027 |
| 7 | All ACs MET | **FAIL (pending)** | AC1–AC43 MET (see below). AC44–AC46 PENDING (manual Android) |
| 8 | Clean diff | PASS | See "Diff hygiene" |
| 9 | Feature doc | PASS | The plan's only required doc is `docs/features/ci-location-verification/feature-plan.md`, and it exists. QA scripts and screenshots are in the same folder |
| — | `npx expo-doctor` (`citypass/`) | Exit 1, pre-existing | 19/20 checks pass. The one failure is SDK 58 version drift (for example `expo` 58.0.26 vs ~58.1.3, `expo-camera` 58.0.14 vs ~58.0.15, `react-native` 0.88.1 vs 0.88.2). None of it comes from this feature: the `citypass/package.json` diff adds only `scripts`, and `package-lock.json` is unchanged. So doctor reports nothing new for AC43 |

## Acceptance criteria

| ID | Status | Basis |
|---|---|---|
| AC1–AC23 (inspector app) | MET | The suites that cover them (`CiLocationScreen*.test.tsx`, `use-ci-location.test.tsx`, `ci-location.firebase.test.ts`, `utils/ci-location.test.ts`, `Viewfinder.photo-mode.test.tsx`, `ScannerTabs.test.tsx`) are green in my 1027/1027 run. Web checks recorded in `ui-test-report.md` |
| AC24–AC33 (backend) | MET | `test/emulator/ci-location.test.ts` and `rules.test.ts` are green in my 1003/1003 emulator run |
| AC34 | MET | Backend build, lint and `npm test` exit 0 |
| AC35–AC40 (portal) | MET | `vendors.firebase.test.ts`, `location-source.test.ts` and `LocationSourceBadge.test.tsx` are green in my 1393/1393 run. Web checks recorded in `ui-test-report.md` |
| AC41 | MET | tsc, lint and jest exit 0 in `citypass/` and `citypass-portal/` |
| AC42 | MET | `git status` shows no change under `citypass/src/app/(app)/sweepers`, `citypass/src/screens/sweepers` or `citypass-backend/functions/src/sweepers` |
| AC43 | MET | No dependency changes in any of the three `package.json` files (only `scripts`). expo-doctor reports only the old version drift |
| AC44 | **PENDING** | Manual Android: save outdoors, portal shows "Verified on site", Scanner off-site check |
| AC45 | **PENDING** | Manual Android: indoor accuracy gate, airplane-mode save and retry |
| AC46 | **PENDING** | Manual Android: Update/Move pin confirmation, no double camera when switching tabs |

## Diff hygiene (this feature's files only)

- I grepped the new CI Location files in all three projects for `console.*`, `debugger`, `.only` / `.skip` / `fit` / `xit`, TODO/FIXME, secret patterns and commented-out code: nothing found. Across the whole uncommitted diff of all three repos, no added line contains `console.log`/`debug`, `debugger`, `.only(`/`.skip(` or TODO/FIXME.
- Changes to shared files that belong to this feature are in scope: the 4th `Tabs.Screen` in `ScannerTabs.tsx`, three icons in `icons.ts` (with a CI Location comment), a header comment in `use-location-fix.ts`, and the camera and location permission texts in `app.json`.
- Street sweepers: no change in the paths AC42 names. Six files under `citypass-portal/src/screens/sweepers` have changes, but those come from other features (the module toggle mock in tests and the `business-location-map` Leaflet export). None of them contains CI Location code.
- No stray files from this feature. The QA scripts and screenshots are in the feature folder, as intended.

## Unresolved issues (none block release)

1. [minor, accepted design] `citypass-backend/functions/src/vendors/set-verified-location.ts`: `locationVerification.byUid` and `photoPath` are stored on `vendors/{id}`, which active officers can read (`firestore.rules`). The main session accepted this.
2. [nit] `citypass/src/screens/scanner/CiLocation/CiLocationScreen.tsx`: the "Move pin N m" text in the confirmation uses the fix from when the dialog opened, but the save sends the latest fix. The gap is small because `canSave` still requires ≤ 50 m accuracy and a fix ≤ 30 s old.
3. [observation, device-only] If `takePictureAsync` never settles (for example, the tab loses focus mid-capture), "Scan another vendor" stays disabled. Check this during AC46.
4. [commit hygiene] `citypass/app.json` also bumps the version from 1.2.0 to 1.3.2 and adds inspection-report wording to the location permission. Both come from other features. When committing, split the hunks so this feature's commit has only the CI permission text. `eas.json`, the `package.json` scripts and the portal sweepers edits also belong to other features.

## Blocking items

- AC44, AC45, AC46: run the manual Android check on a dev build with `adb reverse` to the local emulators, and record the results in this folder. Include the blur-while-capturing check (item 3). Fix in: main session (manual device check). If it finds a defect: bug-fix-specialist, then re-test and re-review (fix cycles 2–3 are still available).
