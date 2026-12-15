# UI test report: ci-pending-status ("Pending CI" until verified on site)

Run date: 2026-12-15 (QA cycle re-run; all results from this cycle).

## Environment
- Host: macOS (Darwin 25.5.0). Headless Chromium (Playwright 1.62.1). Web only.
- Portal: Expo SDK 58 web dev server run by QA on port 8097, with `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`. QA stopped it afterwards.
- Backend: the already-running dev emulators, project `citypass-29c3b`, at 127.0.0.1. Only local hosts plus OpenStreetMap tiles were contacted.
- Data:
  - Synthetic vendors from the live-view run: `CEB-VND-2026-3860` (Echo, verified), `3861` (Foxtrot, unverified), `3862` (Hotel), `3863` (India) and `3865` (Golf HRPHA).
  - Staff account `qa-ci-staff@citypass.test`.
  - CI saves: synthetic `setVerifiedLocation` calls on the emulator (`ci-location-live-view/qa-scripts/run-2026-12-15/seed-lv3.mjs move`).
- Scripts: `qa-scripts/ps-ac32.cjs` and `qa-scripts/ps-ac33.cjs`. They reuse `ci-location-live-view/qa-scripts/run-2026-12-15/pw3.cjs`.

## Quality gates (AC35), run this cycle
| Suite | Result |
|---|---|
| Portal jest / tsc / lint | 1504/1504 passed (130 suites) / exit 0 / exit 0, 0 warnings |
| App (`citypass/`) jest / tsc / lint | 1093/1093 passed (78 suites) / exit 0 / exit 0, 0 warnings |
| Backend `npm test` / `npm run lint` | 828/828 passed / exit 0 |
| Backend `npm run test:emulator` (incl. build) | 1114/1114 passed (48 files), `CITYPASS_REVERSE_GEOCODE=fake` |

## Results
Legend:
- **PASS**: run and seen this cycle.
- **SUITE**: test files exist and the suite passed this cycle; QA did not re-audit each assertion.
- **NOT TESTED**: outside QA reach.

| Criterion | Result | Evidence |
|---|---|---|
| AC1–AC6 [U]/[E] backend | SUITE | `verify-pass-dto.test.ts`, `location-status.test.ts`, `scan-reports.test.ts`, emulator `ci-location.test.ts` / `scan-reports.test.ts` (all green) |
| AC7–AC17 [U]/[C] app | SUITE | `scan-status.test.ts`, `ScanResultScreen.test.tsx`, `ScanHistoryScreen.test.tsx`, `scans.firebase.test.ts` (app jest green) |
| AC18–AC31 [U]/[C] portal | SUITE | `vendor-display-status.test.ts`, `VendorStatusFilter.test.tsx`, `IdCardPreviewPanel.test.tsx`, `LocationSourceBadge.test.tsx`, `VendorPassScreen.test.tsx`, `ReportDetailScreen.test.tsx`, `PendingCiLive.test.tsx`, `VendorEditPanel.live.test.tsx` (portal jest green) |
| **AC32 [W]** queue, preview, filter, pass view | **PASS** | See the details below. |
| **AC33 [W]** live flip (dialog, and editor because Addendum B is in) | **PASS** | See the details below. |
| AC34 [M] Android scan with yellow box | NOT TESTED | Manual Android check; QA did not use Android devices in this run, as instructed. |
| AC35 quality gates | PASS | See the table above. |
| AC36 scope (no change to sweepers, public pass, rules, package.json and so on) | NOT TESTED | The files are untracked and uncommitted, so no `git diff` is available to QA. Left for release review. |

### AC32 details
Both runs, at 1440×900 light and at 390×844 dark, gave the same results.

- **Queue (search "QA LV Vendor"):**
  - `pending-ci-label-<id>` shows on unverified rows: 3861, 3863, 3864, 3865 and 3859.
  - It is absent on verified rows: 3860 (Echo), 3862 (Hotel, verified during B9), and 3857/3858, which are older QA vendors that are verified.
- **Preview:**
  - Foxtrot `card-status` reads **"Pending CI"** (warning style).
  - Echo `card-status` reads **"Active"** (success style).
- **Filter:**
  - The menu options are All Vendors, Active Vendors, **Pending CI Vendors**, Deactivated Vendors.
  - Choosing Pending CI lists exactly 3865, 3864, 3863, 3861 and 3859, each with the marker. Echo and Hotel are not included.
  - The header reads "Pending CI Vendors".
- **Pass view:**
  - `/vendors/CEB-VND-2026-3861` shows Status **"Pending CI"**.
  - `/vendors/CEB-VND-2026-3860` shows Status **"Active"**.
- **Layout:** no horizontal overflow at 390 (`scrollWidth` 390 = `clientWidth`).
- **Screenshots:**
  - `ac32-queue-1440-light.png`, `ac32-queue-390-dark.png`
  - `ac32-preview-foxtrot-{1440-light,390-dark}.png`, `ac32-preview-echo-{…}.png`
  - `ac32-filter-menu-{…}.png`, `ac32-filter-pending-{…}.png`
  - `ac32-pass-foxtrot-{…}.png`, `ac32-pass-echo-{…}.png`

### AC33 details
**Dialog path (India, 3863):**
- India was previewed with chip "Pending CI" and the queue marker present.
- "Store photo" was enabled and opened the dialog, which showed "No location yet. An inspector sets it with CI Location in the app."
- A synthetic CI save was then made. In **0.36 s**, with no reload:
  - the chip changed to **"Active"**;
  - the queue marker was removed;
  - the dialog showed the map, the photo and "Verified on site".
- The only network call after the save was `getVendorLocationPhoto`. There was no list refetch.
- The state remained correct after closing the dialog.
- Screenshots: `ac33-dialog-before.png`, `ac33-dialog-after.png`, `ac33-after-close-queue-preview.png`.

**Editor path (Hotel, 3862):**
- The row editor was open with an unsaved Contact Number edit.
- A CI save flipped the view in **0.37 s**:
  - `edit-location-source-pending` was replaced by "Verified on site" and "View store photo";
  - the preview chip changed from Pending CI to Active;
  - the queue marker disappeared;
  - the Contact Number edit was kept.
- Screenshots: `ac33-editor-before.png`, `ac33-editor-after.png`.

## Bugs
No defect was found in this feature's web criteria. The general portal issues seen during this run are recorded in `ci-location-live-view/ui-test-report.md`:
- BUG-1: resizing across the breakpoint closes the location dialog.
- BUG-2: sticky headers at 360×780.

## Commands
- `node ps-ac32.cjs 1440 900 light`
- `node ps-ac32.cjs 390 844 dark`
- `node ps-ac33.cjs`
- `node ../../ci-location-live-view/qa-scripts/run-2026-12-15/b9.cjs` (the editor path; it also writes this folder's `ac33-editor-*` screenshots)
