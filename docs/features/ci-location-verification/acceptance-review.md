PASS

# Acceptance review: CI Location (ci-location-verification), after fix cycle 1

Reviewer: Acceptance Criteria Reviewer (read-only). Date: 2026-12-15. Cycle: re-review after fix cycle 1. I ran every check below myself in this cycle, one heavy suite at a time. I did not stop the running emulators or Metro.

Verdict: **PASS**. The cycle 0 major defect (a flaky `npm run test:emulator`) is fixed: two full emulator runs in a row both exited 0 with no unhandled rejection. Minor defects 3–6 are fixed and covered by new tests. Defect 2 was accepted by the main session as a design decision and is recorded below, not failed. AC44–AC46 (manual Android) stay **PENDING**, as instructed. Under the same convention as cycle 0, the `expo-doctor` half of AC43 was not run because it calls the network (see AC43).

## Checks (this cycle)

| Project | Command | Result |
|---|---|---|
| citypass/ | `npx tsc --noEmit` | exit 0 |
| citypass/ | `npx expo lint` | exit 0 |
| citypass/ | `npx jest --ci` | exit 0: 77/77 suites, **1027/1027** tests (1016 in cycle 0, plus 11 new) |
| citypass-portal/ | `npx tsc --noEmit` | exit 0 |
| citypass-portal/ | `npx expo lint` | exit 0 |
| citypass-portal/ | `npx jest --ci` | exit 0: 121/121 suites, 1393/1393 tests (first run, run alone) |
| citypass-backend/functions | `npm run lint` | exit 0 |
| citypass-backend/functions | `npm run build` | exit 0 |
| citypass-backend/functions | `npm test` | exit 0: 34 files, 745/745 |
| citypass-backend/functions | `npm run test:emulator` | Run 1: **exit 0**, 42 files, 1003/1003, no "Unhandled" in the output. Run 2: **exit 0**, 42 files, 1003/1003, no unhandled rejection |

## Verification of cycle 0 defects

| # | Cycle 0 defect | Status | Evidence |
|---|---|---|---|
| 1 | [major] Eager promises in the emulator test loop | **FIXED** | `citypass-backend/functions/test/emulator/ci-location.test.ts:204` now loops over thunks: `for (const run of [() => inspector.call(...), () => save(...)])` and awaits `failure(run())`, so each call starts only after the previous one is handled. No other eager arrays of promises remain in the file (lines 130 and 252 build each call inside the loop body). Two clean emulator runs |
| 2 | [minor, design] `byUid`/`photoPath` on the vendor doc are readable by officers at the wire level | **ACCEPTED** (main session design decision) | Unchanged: `set-verified-location.ts:130-131`, `firestore.rules:62-65`. Not counted against the verdict |
| 3 | [minor] "Move pin" sent a stale fix | **FIXED** | `CiLocationScreen.tsx:198-202` keeps `fixRef` up to date. `moveNow` (`:214-218`) re-runs `canSave` against the latest fix, the current photo and `Date.now()`, and sends nothing if it fails; the reason shows under the button (`:306-310`). Tests: "Move pin sends the latest fix…", "…became too inaccurate sends nothing…", "…after the fix went stale (> 30 s) sends nothing…" |
| 4 | [minor] A lookup network failure had no retry | **FIXED** | `use-ci-location.ts:26,98-101`: `network`/`server` → `lookup-failed` with the token. `CiLocationScreen.tsx:258-263` shows "Try again" (`ci-lookup-retry`), which calls `lookup(flow.token)`; "Scan another vendor" is still offered (`:315`). A server error shows "Could not look up the vendor. Try again." (`CI_LOOKUP_FAILED`, `use-ci-location.ts:34`). Refusals (AC9) still go to `refused`. Test `it.each` network/server "offers Try again, which repeats the same QR without a re-scan" |
| 5 | [minor] A late photo after "Scan another vendor" | **FIXED** | `CiLocationScreen.tsx:316` disables the button while `taking`. `captureRun` (`:94`) is bumped by `scanAnother` (`:152`) and on unmount (`:114`); `onCapture` deletes a URI that arrives for an old run (`:168-171`). Tests: "Scan another vendor is disabled while the storefront photo is being taken", "a photo that arrives after the flow is gone is deleted, not kept" |
| 6 | [minor] Every server error showed "No connection…" | **FIXED** (requested by the main session) | New `server` code, "Could not save the location. Try again." (`services/ci-location.ts:42,55`). `toCiLocationError` (`ci-location.firebase.ts:41-62`) maps to `network` only when there was no response: a non-Firebase error, `deadline-exceeded`, `auth/network-request-failed`, or `internal` with a message ending in `[0]`. I confirmed the `[0]` rule against the installed SDK: `@firebase/functions` 0.14.0 turns a failed `fetch` into `{status: 0}`, then `_errorForResponse(0)` → `FunctionsError('internal', 'internal [0]')`, and `FirebaseError` keeps the message unchanged. The service tests use the real `firebase/functions` SDK with a stubbed `fetch` (localhost port 9, nothing leaves the machine): offline → `network`, and 503 UNAVAILABLE, 500 INTERNAL and 429 → `server` |

## Criteria

| ID | Status | Evidence |
|---|---|---|
| AC1 | MET | `citypass/src/navigations/ScannerNavigator/ScannerTabs.tsx:40-43`; ScannerTabs.test.tsx (passes this cycle) |
| AC2 | MET | Viewfinder `mode` defaults to `'qr'`; Viewfinder.photo-mode.test.tsx and the full app suite are green |
| AC3 | MET | `CiLocationScreen.tsx:55,66-73`; test "gating (AC3)" |
| AC4 | MET | `CiLocationScreen.web.tsx`; CiLocationScreen.web.test.tsx; ui-test-report [W] |
| AC5 | MET | `CiLocationScreen.tsx:135-149` (`isCityPassShaped`, no call); test AC5 |
| AC6 | MET | `saveButtonLabel`; test AC6 |
| AC7 | MET | `CiVendorPanel`; test AC7/AC14 |
| AC8 | MET | `verificationText`; test AC8 |
| AC9 | MET | `use-ci-location.ts:102` (`refused` for deactivated, superseded and not-found), `CiLocationScreen.tsx:254-256,315`; `it.each` AC9 still passes after the `lookup-failed` split |
| AC10 | MET | `CiLocationScreen.tsx:122-131`; tests AC10 (both) |
| AC11 | MET | test AC11 |
| AC12 | MET | `canSave` (utils); utils test "canSave (AC12)" including 50.0 m |
| AC13 | MET | `PositionPanel`; `it.each` AC13 |
| AC14 | MET | `mapsUrl` `toFixed(6)`; tests for the pin and the captured fix |
| AC15 | MET | test AC15 |
| AC16 | MET | `CiLocationScreen.tsx:162-193`; test AC16 |
| AC17 | MET | `CiLocationScreen.tsx:220-225` (no confirmation without a pin), `use-ci-location.ts:120-132`; test AC17; service test (6 decimals, image/jpeg) |
| AC18 | MET | `CiLocationScreen.tsx:226-229` (Alert with Cancel / Move pin), `moveNow` `:214-218`; test AC18 plus the three new Move-pin tests |
| AC19 | MET | utils test AC19 |
| AC20 | MET | For a real network failure (no response, offline or timeout) the message is still "No connection. CI Location needs the internet — connect and try again.", the inputs are kept, and the retry works (screen test AC20; service SDK test "offline… → network"). Nothing after unmount (hook test). Accepted change from the main session: a server-side `unavailable` (its photo write, 503) now shows "Could not save the location. Try again." instead of the no-connection text |
| AC21 | MET | `use-ci-location.ts:141-154`; screen and hook tests AC21 |
| AC22 | MET | `use-ci-location.ts:93-96,136-139`; `it.each` AC22 |
| AC23 | MET | `inFlight` ref (`use-ci-location.ts:62,82,113`); tests AC23 |
| AC24 | MET | `requireStaff(["inspector"])` in both callables; emulator "AC24 authorization" (passes in both runs) |
| AC25 | MET | `toCiLocationDto`; emulator AC25 |
| AC26 | MET | Emulator AC26: four tests. The test at `ci-location.test.ts:200-210` is now deterministic |
| AC27 | MET | Parser and `decodeJpegBase64`; unit and emulator AC27 |
| AC28 | MET | `set-verified-location.ts`; emulator AC28 |
| AC29 | MET | `assertExpectedLocation` in the transaction, `deleteUnlinkedPhoto`; emulator AC29 |
| AC30 | MET | emulator AC30 |
| AC31 | MET | `update-vendor.ts`; unit and emulator AC31 |
| AC32 | MET | `get-vendor-location-photo.ts`; emulator AC32 |
| AC33 | MET | `storage.rules`, `firestore.rules`; rules.test.ts AC33 (in the emulator runs) |
| AC34 | MET | build, lint and `npm test` exit 0 |
| AC35 | MET | `vendor-backend.ts` `locationVerificationFromDoc`; vendors.firebase.test.ts (portal jest green). Wire-level note: see defect 2 (accepted) |
| AC36 | MET | location-source.test.ts |
| AC37 | MET | LocationSourceBadge tests; ui-test-report [W] |
| AC38 | MET | StorePhotoDialog tests; ui-test-report [W] |
| AC39 | MET | badge tests; ui-test-report [W] |
| AC40 | MET | tests AC40 (move, remove, other field); ui-test-report [W] remove path |
| AC41 | MET | tsc, lint and jest exit 0 in `citypass/` and `citypass-portal/` this cycle, each on its first run |
| AC42 | MET | `git status` shows no change under `citypass/src/app/(app)/sweepers`, `citypass/src/screens/sweepers` or `citypass-backend/functions/src/sweepers` |
| AC43 | MET (deps) / NOT RUN (expo-doctor) | The `package.json` diffs in all three projects add only `scripts` (staging/prod/deploy), with no dependency changes. `npx expo-doctor` was not run because it calls the network (same as cycle 0, which the orchestrator accepted). The orchestrator should run it or waive it before release |
| AC44 | PENDING | Manual Android check (main session) |
| AC45 | PENDING | Manual Android check (main session) |
| AC46 | PENDING | Manual Android check (main session) |

## Security and error handling (delta for this cycle)

- No new secrets, `console.log`, `.only`/`.skip` or `any` in the changed files (grep of CiLocation, the hook, the services, their tests, the fake and the emulator test).
- The new SDK-error test uses a `demo-` app, `connectFunctionsEmulator('127.0.0.1', 9)` and a stubbed `fetch`, so no network traffic leaves the machine.
- Error states: the lookup now has loading (`looking-up`), refused, failed-with-retry and success states. A save has in-flight, error-with-retry (inputs kept) and success states. Raw Firebase messages are never shown.
- Auth: `not-authorized` still signs out from the lookup, the save and the location-changed reload (`use-ci-location.ts:93,136,148`).

## Defects

No open critical or major defects. The new code introduces no new defects. Remaining items:

1. **[minor, accepted design] `citypass-backend/functions/src/ci-location/set-verified-location.ts:130-131`** (cycle 0 defect 2). `locationVerification.byUid` and `photoPath` sit on `vendors/{id}`, which active officers can read through `firestore.rules:62-65`. The main session accepted this as a design decision. It is not counted against the verdict. Expected fix, if the requirement changes later: move both values to a server-only location (the `locationHistory` entry or `vendors/{id}/private/location`).
2. **[nit] `citypass/src/screens/scanner/CiLocation/CiLocationScreen.tsx:226,214-218`.** The confirmation text ("Move pin N m…") is computed from the fix at the time "Update location" was pressed, but "Move pin" sends the latest fix. If the inspector moves while the Alert is open, the pin moves a slightly different distance than shown. The fix must still pass `canSave` (≤ 50 m accuracy, ≤ 30 s old), so the difference is bounded and small. Expected fix (optional): if the latest fix is more than a few metres from the confirmed one, re-show the confirmation with the new distance instead of saving.
3. **[observation, device-only] `CiLocationScreen.tsx:162-180,316`.** Now that "Scan another vendor" is disabled while `taking`, a `takePictureAsync` promise that never settles (for example, if the tab blurs mid-capture and the native camera does not reject) would leave the button disabled until the screen remounts. This cannot be verified in Jest. Check it during the manual Android pass (AC44–AC46): blur the tab while capturing and confirm the button re-enables.

## Scope

- Fix cycle 1 changed only the files listed by the orchestrator: `test/emulator/ci-location.test.ts`, `CiLocationScreen.tsx`, `use-ci-location.ts`, `services/ci-location.ts`, `services/ci-location.firebase.ts`, and the related tests (`CiLocationScreen.test.tsx`, `ci-location.firebase.test.ts`). All of them are CI Location files from the plan.
- The cycle 0 scope notes still apply: `citypass-portal/src/services/firebase/dto.ts` is a necessary extra file. Many uncommitted changes in all three projects belong to other features. The `app.json` version bump (1.2.0 → 1.3.2) is probably from another feature; confirm before committing.
