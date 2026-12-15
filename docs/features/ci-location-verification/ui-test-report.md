# UI test report: CI Location (ci-location-verification)

Date: 2026-12-15. Tester: UI / QA automation agent. Cycle: first QA pass on the uncommitted implementation
in `citypass/`, `citypass-backend/functions/` and `citypass-portal/`.

**Overall: no defect found in the CI Location feature.** Every AC in scope passed. The Android phone
checks (AC44–AC46) and `expo-doctor` were not run (see NOT TESTED).

## Environment

| Item | Value |
|---|---|
| Host | macOS (Darwin 25.5), Node v26.4.0 |
| Expo | SDK 58 (`expo ~58.0.26`) in `citypass/` and `citypass-portal/` |
| Browser | Playwright 1.62.1 headless Chromium (from the local npx cache, no download). Expo **web** dev servers were started by me on **:8095** (portal) and **:8096** (inspector app), then stopped. |
| Backend | The already-running local Firebase emulators (Auth 9099, Firestore 8080, Storage 9199, Functions 5001). `npm run test:emulator` used its own `demo-citypass` emulators on the offset ports (15001/18080/19099/19199). No real Firebase project was contacted. |
| Not touched | Metro on :8081, the portal server on :8091, the running emulators, and the connected Android phone. |
| Simulator | Not used. iOS is not a target for this feature, and the web checks ran in Playwright. |

### Synthetic data seeded (local emulators only)
- QA staff account `qa-ci-staff@citypass.test` ("QA Inspector", roles officer + inspector + admin + superAdmin). It was created through the Auth emulator REST API, with a random password stored only in the scratchpad.
- Association `QACI` ("QA CI TEST ASSOCIATION").
- Vendors issued through `issueVendor` on the emulator:
  - `CEB-VND-2026-3853` QA CI Vendor Alpha: no pin.
  - `CEB-VND-2026-3854` QA CI Vendor Bravo: portal pin `10.293400,123.901200`.
  - `CEB-VND-2026-3855` QA CI Vendor Charlie: portal pin `10.300000,123.900000`, then **`setVerifiedLocation`** with `10.2961784,123.9038501`, ±12.4 m, a synthetic storefront JPEG and `expectedLocation` = the old pin. The callable returned `source:"on-site"`, `movedM: 598`, `previousLocation {10.3,123.9}`.
  - `CEB-VND-2026-3856` QA CI Vendor Delta: verified on site (±8 m), then its pin was **removed in the portal** (AC40 walk-through).
- These docs persist in the dev emulator, and are written to `.emulator-data` when it exits. Delete them there if they are not wanted.
- Scripts (re-runnable): `docs/features/ci-location-verification/qa-scripts/seed-ci.mjs`, `pw-app.cjs`, `pw-portal.cjs`.

## Test runs (counts)

| Project | Command | Result |
|---|---|---|
| `citypass/` | `npx jest --ci` | **77/77 suites, 1016/1016 tests passed** |
| `citypass/` | `npx tsc --noEmit` | exit 0, no errors |
| `citypass/` | `npx expo lint` | exit 0, no warnings |
| `citypass/` CI subset | `jest` on CiLocation, ScannerNavigator, Viewfinder, utils/hooks/services ci-location | **7 suites, 79 tests passed** (listed below) |
| `citypass-portal/` | `npx jest --ci` | 1st run (in parallel with the app's jest): 2 suites / 30 tests failed with timeouts in `street-sweepers-routing.test.tsx` (not part of this feature). **Re-run alone: 121/121 suites, 1393/1393 tests passed.** |
| `citypass-portal/` | `npx tsc --noEmit` | exit 0 |
| `citypass-portal/` | `npx expo lint` | exit 0, no warnings |
| `citypass-backend/functions` | `npm test` (vitest unit) | **34 files, 745/745 passed** |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm run test:emulator` | **42 files (unit + emulator), 1003/1003 passed** ("Script exited successfully (code 0)") |

### Key suites called out in the brief
- **CI Location screen** `src/screens/scanner/CiLocation/__tests__/CiLocationScreen.test.tsx`: **27/27 passed**. It covers AC3, AC5–AC11, AC13–AC18 and AC20–AC23. `CiLocationScreen.web.test.tsx`: 1/1 passed (AC4).
- **ScannerTabs** `src/navigations/ScannerNavigator/__tests__/ScannerTabs.test.tsx`: **1/1 passed**. The test is "shows the four tabs in order; CI Location has its testID, title and icon".
- **Portal LocationSourceBadge** `src/screens/vendors/VendorRegistration/__tests__/LocationSourceBadge.test.tsx`: **9/9 passed** (AC37–AC40).
- Also: `utils/__tests__/ci-location.test.ts` 17/17, `services/__tests__/ci-location.firebase.test.ts` 21/21, `hooks/__tests__/use-ci-location.test.tsx` 10/10, `Viewfinder.photo-mode.test.tsx` 2/2. Portal: `location-source.test.ts` 5/5, and `vendors.firebase.test.ts` 29/29 including 12 location-verification cases.
- Backend emulator `test/emulator/ci-location.test.ts`: 13 cases (AC24–AC32), all passed. `rules.test.ts` AC33 block: passed.

## Per-criterion results

Legend for the evidence column: [C]/[U] = Jest test I ran this cycle; [E] = emulator test I ran this cycle;
[W] = web browser check I ran (screenshot); [Live] = my own call against the dev emulator.

| AC | Result | Evidence |
|---|---|---|
| AC1 | PASS | [C] ScannerTabs test. [W] inspector web tab bar reads Scanner · CI Location · Results · Account (`tabs: ["Scanner","CI Location","Results","Account"]`), `data-testid="tab-ci-location"`, icon present. Screenshots `app-web-light-ci-tab.png`, `app-web-dark-phone-ci-tab.png` |
| AC2 | PASS | [C] full app suite green. Viewfinder photo-mode test "without mode: the ID frame, 'Fit the whole ID card…', QR scans reach onScan". The only edit to `ScannerScreen.test.tsx` is an appended `remove-card-auto-zoom` block from another feature. No existing test was changed for CI. |
| AC3 | PASS | [C] "an account without the inspector role sees a message; no camera, no location request" |
| AC4 | PASS | [C] web test. [W] `/ci-location` on web shows "CI Location is available in the Android app." with 0 `<video>` elements, no `getUserMedia`, `watchPosition` or `getCurrentPosition` calls (instrumented), and no console errors. Page title "CI Location — CityPass Verifier". It survives a reload / deep link. Light desktop and dark phone width. Screenshots `app-web-light-ci-tab.png`, `app-web-light-ci-tab-reload.png`, `app-web-dark-phone-ci-tab.png` |
| AC5 | PASS | [C] non-CityPass QR shows the message without a server call; no OCR or printed-ID step |
| AC6 | PASS | [C] public-link form, "No verified location yet", "Save location" |
| AC7 | PASS | [C] "Set in portal · lat, lng", Open in Maps, "Update location" |
| AC8 | PASS | [C] "Verified on site by <name> on <date> · ±<n> m", "Update location" |
| AC9 | PASS | [C] deactivated / superseded / not-found messages; Scan another vendor returns |
| AC10 | PASS | [C] the rationale Alert shows before the system request; no Alert when already granted |
| AC11 | PASS | [C] 80 m waiting and disabled; 12 m enabled once a photo exists |
| AC12 | PASS | [U] `canSave` 10 cases, 50.0 m boundary allowed |
| AC13 | PASS | [C] denied / coarse / services off |
| AC14 | PASS | [C] Maps URL with 6 decimals (vendor pin and captured fix) |
| AC15 | PASS | [C] focus loss and unmount remove every watch and unmount the camera |
| AC16 | PASS | [C] photo mode pill, take picture, Retake deletes the previous file |
| AC17 | PASS | [C] one call, `expectedLocation: null`, "Location saved", photo deleted. [Live] backend accepts the same payload shape. |
| AC18 | PASS | [C] "Move pin 420 m…", Cancel sends nothing, Move pin sends the shown pin |
| AC19 | PASS | [U] haversine within 0.5 m on 3 pairs; rounding and "less than 1 m" |
| AC20 | PASS | [C] no-connection message, inputs kept, retry works, nothing after unmount |
| AC21 | PASS | [C] location-changed reloads and shows the new pin |
| AC22 | PASS | [C] unauthenticated and permission-denied sign out |
| AC23 | PASS | [C] double tap gives one call |
| AC24 | PASS | [E] officer-only, signed-out and inactive refused; inspector and Super Admin succeed. [Live] the Super Admin QA account succeeded. |
| AC25 | PASS | [E]. [Live] `getVendorLocation` for Charlie returned `source:"portal"` before the save, with no address, contact, birth date or store photo path in the response. |
| AC26 | PASS | [E] all five statuses on both callables |
| AC27 | PASS | [U][E] input refusals; 50 m accepted |
| AC28 | PASS | [E]. [Live] save returned `on-site`, `movedM`, `previousLocation`. |
| AC29 | PASS | [E] |
| AC30 | PASS | [E] |
| AC31 | PASS | [U][E]. [Live] after the portal removed Delta's pin, Firestore shows `businessLocation: null`, `locationVerification: null`, and a new `locationHistory` entry `method:"portal"`, `previous:"10.310500,123.890500"`, `next:null`, `previousVerification {byName, at, accuracyM, photoPath}`. The earlier `on-site` entry is kept. |
| AC32 | PASS | [E] thumb ≤ 240, full ≤ 1600, null without verification, inspectors refused. [W] the full photo came back as `data:image/jpeg;base64,…` at 1200×900 (the source size, under the 1600 cap). |
| AC33 | PASS | [E] rules tests for `ci-location-photos/**` and `locationHistory` |
| AC34 | PASS | `npm run build`, `npm run lint`, `npm test` all exit 0 |
| AC35 | PASS | [U] `vendorFromDoc` mapping and the malformed → null cases; `byUid` and `photoPath` never reach `Vendor` |
| AC36 | PASS | [U] `locationSource` on-site / portal / none |
| AC37 | PASS | [C]. [W] Charlie's row editor shows under Business Address "Pinned · 10.296178, 123.903850", the badge **"Verified on site"**, the text "Verified on site by QA Inspector · 15 Dec 2026 · ±13 m" (12.4 m rounded up, Manila date), and "View store photo". Screenshots `portal-light-1440-ac37-verified-on-site.png`, `portal-dark-390-ac37-badge-element.png` |
| AC38 | PASS | [C]. [W] "View store photo" opens the "Store photo" dialog. A loading spinner shows (response delayed 2.5 s), then the photo. With `getVendorLocationPhoto` forced to 503: "The photo could not be loaded." with Retry. Retry then loads the photo. Escape closes the dialog. Screenshots `portal-*-ac38-dialog-loading.png`, `-dialog-photo.png`, `-dialog-error.png`, `-dialog-retry-ok.png` (light 1440 and dark 390) |
| AC39 | PASS | [C]. [W] Bravo's badge reads **"Set in portal"**, and Alpha (no pin) shows no badge. The **Add Vendor** dialog shows no badge under Business Address. The one `edit-location-source` element counted in that run belonged to the row editor that was still open behind the dialog, as the screenshot shows. Screenshots `portal-*-ac39-set-in-portal.png`, `-ac39-no-pin.png`, `-ac39-add-vendor.png` |
| AC40 | PASS | [C] move, remove and edit-other-field cases. [W] remove path: Delta was verified on site; View location on map → Remove pin showed "Saving will replace the location verified on site." (unsaved). After Save changes ("Successfully Saved") the badge was gone. Screenshots `portal-light-1440-ac40-map-dialog.png`, `-ac40-remove-warning.png`, `-ac40-after-save.png`. The move path on web was not driven (component test only). |
| AC41 | PASS | tsc, lint and jest are green in both apps. The portal jest needed a re-run (see Observation 1). |
| AC42 | PASS | `git status` shows no change under `citypass/src/app/(app)/sweepers`, `citypass/src/screens/sweepers` or `citypass-backend/functions/src/sweepers` |
| AC43 | PASS (deps) / NOT TESTED (expo-doctor) | The `package.json` diffs in all three projects add only `scripts` (staging/prod/deploy), with no dependency changes. I did not run `npx expo-doctor` (it calls the network). |
| AC44 | NOT TESTED | Manual Android check, done by the main session as instructed |
| AC45 | NOT TESTED | Manual Android check, done by the main session as instructed |
| AC46 | NOT TESTED | Manual Android check, done by the main session as instructed |

Native AC5–AC23 are verified by component and unit tests only. Their native camera and GPS behaviour on a real
device belongs to AC44–AC46.

## Defects

None found in the CI Location feature.

## Observations (not CI defects, low severity)

1. **Portal jest timing flake under load.** Running the portal's full jest at the same time as the app's jest
   made `src/navigations/__tests__/street-sweepers-routing.test.tsx` (top bar AC-5, document title AC-6) and one more suite time out
   (30 tests). A re-run alone passed 1393/1393. These are street-sweepers tests and do not touch CI code.
2. **Inspector web tab labels slightly clipped at phone width (390×844).** The bottom edge of "Scanner /
   CI Location / Results / Account" is cut off (`app-web-dark-phone-ci-tab.png`). The tab bar styling did not change in this
   feature (`ScannerTabs.tsx` only adds the screen), so this already existed before. Web is not a target for the inspector app.
3. **Badge word spacing.** Portal `Badge` labels render with wide gaps between words ("Verified  on  site",
   "Set  in  portal"), probably from `fontVariant: ['tabular-nums']` in the shared `Badge`. This already existed and is cosmetic.

## Commands and tool actions used

- `npx jest --ci`, `npx tsc --noEmit`, `npx expo lint` in `citypass/` and `citypass-portal/`. `--json` runs for the per-test lists.
- `npm test`, `npm run lint`, `npm run build`, `npm run test:emulator` in `citypass-backend/functions/`.
- `CI=1 npx expo start --web --port 8095` (portal) and `--port 8096` (inspector app). Both were stopped afterwards.
- `node qa-scripts/seed-ci.mjs` and `seed-ci.mjs delta`: emulator REST and callables, refusing any non-127.0.0.1 URL.
- `node qa-scripts/pw-app.cjs <out> light|dark [w h]`: sign in, open the CI Location tab, check for camera/geo calls, reload.
- `node qa-scripts/pw-portal.cjs light|dark <w> <h> view|ac40|badge`: row editors, dialog with route-injected delay and 503, Add Vendor dialog, remove-pin flow.
- Read Firestore emulator docs (owner token) to confirm Delta's `locationHistory`.
