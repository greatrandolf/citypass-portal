# UI test report: ci-location-live-view (incl. Addendum B)

Run date: 2026-12-15 (QA cycle re-run; every result below comes from checks run in this cycle).

## Environment
- Host: macOS (Darwin 25.5.0).
- Browser: headless Chromium via Playwright 1.62.1. Web only; no iOS/Android device was used.
- Portal: Expo SDK 58 web dev server started by QA on port 8097 (`EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 CI=1 npx expo start --web --port 8097`), stopped afterwards.
- Backend: the already-running dev emulators (project `citypass-29c3b`, Auth 9099, Firestore 8080, Functions 5001, Storage 9199, all on 127.0.0.1). The real address lookup is off in this emulator. Network capture during every portal run shows only `localhost:8097`, `127.0.0.1:{9099,5001,8080,9199}`, and the OpenStreetMap tile host used by the Leaflet map.
- Data: synthetic only. QA staff account `qa-ci-staff@citypass.test` (Super Admin + ciLocation; password kept in the scratchpad, never printed). Association `QACI`. Vendors issued this run:
  - `CEB-VND-2026-3860` QA LV Vendor Echo Kilo (verified on site, with photo)
  - `CEB-VND-2026-3861` Foxtrot Kilo (no pin)
  - `CEB-VND-2026-3862` Hotel Kilo (unverified at the start; used for B9)
  - `CEB-VND-2026-3863` India Kilo
  - `CEB-VND-2026-3864` Juliet Kilo
  - `CEB-VND-2026-3865` QA LV Vendor Golf HRPHA (created through Add Vendor in the UI)
- Synthetic CI saves: `qa-scripts/run-2026-12-15/seed-lv3.mjs move …` calls `setVerifiedLocation` on the emulator as the QA inspector. It sends a generated storefront JPEG.
- Scripts used this run: `qa-scripts/run-2026-12-15/`. They are adapted from `pw-common.cjs`, `pw-ac24-badge.cjs`, `pw-ac38-add.cjs` and `seed-lv.mjs`; names now get a letters-only suffix to avoid the duplicate-name rule.

## Quality gates run this cycle (AC44 / B8)
| Suite | Command | Result |
|---|---|---|
| Portal jest | `npx jest --ci` | 130 suites, **1504 passed**, 0 failed |
| Portal tsc | `npx tsc --noEmit` | exit 0, no output |
| Portal lint | `npx expo lint` | exit 0, 0 warnings, 0 errors |
| App jest (`citypass/`) | `npx jest --ci` | 78 suites, **1093 passed**, 0 failed |
| App tsc / lint | `npx tsc --noEmit`, `npx expo lint` | exit 0 / exit 0, 0 warnings |
| Backend unit | `npm test` | 40 files, **828 passed** |
| Backend lint | `npm run lint` | exit 0 |
| Backend build + emulator | `npm run test:emulator` (runs `npm run build`) | 48 files, **1114 passed** (demo-citypass, ports 15001/18080/19099…, with `CITYPASS_REVERSE_GEOCODE=fake`) |

## Results
Legend:
- **PASS**: run and seen in this cycle.
- **SUITE**: a [U]/[C]/[E] criterion whose named test files exist and whose suite passed this cycle. QA did not re-audit each assertion; that belongs to acceptance review.
- **NOT TESTED**: outside QA reach.

| Criterion | Result | Evidence |
|---|---|---|
| AC1–AC5 [U] | SUITE | backend `npm test` 828/828 (`update-vendor.test.ts`, `validation.test.ts`, `business-location.test.ts`) |
| AC6–AC12 [E] | SUITE | `npm run test:emulator` 1114/1114 (`ci-location.test.ts`, `callables.test.ts`, `rules.test.ts`) |
| AC13–AC37 [U]/[C] | SUITE | portal jest 1504/1504 (`VendorLocationDialog`, `StorePhotoView`, `VendorEditPanel.location-lock`, `LocationSourceBadge`, `use-vendor-live-location` and others) |
| **AC24 [W]** badge alignment | **PASS** | At 1280 px the badge and the button are on one row with a centre difference of **0.00 px** (both cy=490). Row `flex-wrap`, no overflow (`scrollWidth 1280 = clientWidth`). At 360 px the button wraps under the badge, **left-aligned (dx 0.0 px)**, with no horizontal overflow (360 = 360) in light and dark. Screenshots: `screenshots/ac24-badge-1280-light.png`, `ac24-badge-360-light.png`, `ac24-badge-360-dark.png`. The 360 shots use a 1100 px tall window; see BUG-2 for 780 px. |
| **AC38 [W]** Add Vendor | **PASS** | The address field is an editable `INPUT` (readOnly=false). There are 0 map buttons in the dialog and 0 "Pick location / Use this location / Remove pin" texts. The typed value is kept. The `issueVendor` request body has **no `businessLocation` key**. CEB-VND-2026-3865 was issued; its editor shows "No location yet · set with CI Location" and "Pending CI", and the address is read-only. Screenshots: `ac38-add-vendor-typed-address.png`, `ac38-after-issue.png`, `ac38-editor-no-location.png`. |
| **AC39 [W]** row editor + dialog size/layout | **PASS** | Address `readOnly=true`; typing "XYZ" leaves "QA Live Street 1". Helper "Pinned · 10.296178, 123.903850". The pin icon (`aria-label="View business location"`) opens the dialog. At 1440 the dialog card is **1100 px** wide, with map 517×520 and photo 517×520 side by side in one row. At 700 the panes **stack** (photo top 646 ≥ map bottom 630). Screenshots: `ac39-editor-address-locked.png`, `ac39-dialog-1440.png`, `ac39-dialog-700-stacked.png`, `ac39-dialog-700-stacked-photo.png`. |
| AC39: Leaflet resizes | **PASS** | Measured the `.leaflet-container` size, how far the marker sits from the centre, and whether loaded tiles cover the container. 1440: 515×518, offset (0.5, 1), 9/9 tiles. 1000: 441×518, (0.5, 1), tiles cover. Resized to 860 while open: the panes stack, the container grows to **760×518**, the marker stays centred (0, 1), and 12/12 tiles cover it (no grey area). 700: 600×518, (0, 1), covered. Screenshot: `ac39-dialog-resized-860.png`. The marker is `leaflet-marker-icon`, title "Business location", **not draggable**. |
| **AC40 [W]** live update while open | **PASS** | With the dialog open on Echo, a synthetic CI save moved the pin about 300 m (10.2961784 → 10.2988784) with a new photo. The coordinates changed to "10.298878, 123.903850" **0.38 s** after the callable returned, with no reload. The verification time went from 2:08 PM to 2:14 PM, the maps link changed, and the announcer read "Location updated". `getVendorLocationPhoto` ran **once**, and the photo changed from "QA STORE ONE" to "QA STORE MOVED". The map re-centred on the new pin (offset 0.5, 1). Screenshots: `ac39-dialog-1440.png` (before), `ac40-dialog-live-updated.png` (after). |
| **AC41 [W]** listener closes | **PASS** | On Escape, the Firestore `Listen/channel` POST carried `{"removeTarget":1010}`, so the document target was removed. A second CI save after closing caused **0** `getVendorLocationPhoto` calls and no dialog render (dialog count 0). |
| **AC42 [W]** Store photo button + print | **PASS** | `id-card-location` ("Store photo", enabled) sits at the same y as `id-card-print` (cy 120), 8 px to its right. It opened `preview-location-dialog` for the same vendor with live data (map tiles covering, marker centred). Print still works: `window.print` was called once. Screenshots: `ac42-store-photo-dialog.png`, `ac42-preview-actions.png`. |
| **AC43 [W]** save keeps verification, no nominatim | **PASS** | Business Type was edited and saved; the toast read "Successfully Saved". The `updateVendor` patch keys do **not** include `businessAddress` or `businessLocation`. After the save, the server doc still has `method: on-site` and `hasPhoto: true`, and the badge reads "Verified on site". **Nominatim requests: 0** across the whole run of 147 requests. Screenshot: `ac43-after-save-verified.png`. |
| AC44 | PASS | See the quality gates table. Portal and backend are all green. |
| AC45, AC46 (diff scope, no new deps or rules) | NOT TESTED | The feature is uncommitted and its directories are untracked, so no `git diff` scope check is possible from QA. Left for release review. |
| B1–B3 [C] | SUITE | `VendorEditPanel.live.test.tsx`, `use-vendor-live-location.test.tsx` (portal jest green) |
| B4–B7 [U/E] | SUITE | backend unit and emulator suites green (`set-verified-location.test.ts`, `ci-location.test.ts` with the fake geocoder) |
| B8 [Q] | PASS | See the quality gates table. The emulator suite runs with `CITYPASS_REVERSE_GEOCODE=fake`. |
| **B9 [W]** editor live until verified | **PASS** | The editor was open on unverified Hotel (`CEB-VND-2026-3862`) with an **unsaved Contact Number edit** (09171234567). A synthetic CI save flipped the editor live in **0.37 s**, with no reload. The helper went from "No location yet · set with CI Location" to "Pinned · 10.297500, 123.901200". The "Pending CI" badge became "Verified on site" with "View store photo". The queue "Pending CI" marker disappeared, and the preview chip changed from Pending CI to Active. The unsaved contact edit **was kept**. The address stayed "QA Live Street 5", which is expected with the lookup off; the server doc has `addressSource: "kept"`. After verification the editor sent a `removeTarget`, so it stopped listening as specified. Nominatim: 0. Screenshots: `b9-editor-before-ci-save.png`, `b9-editor-after-ci-save.png`. |

## Bugs and observations
### BUG-1: Resizing the window across the desktop/compact breakpoint closes the open location dialog
- Severity: minor
- Steps: at 1440 px, open the row editor for a vendor and click the pin icon so the dialog opens. Resize the window to 1000 px (below the sidebar breakpoint).
- Expected: the dialog stays open and re-lays out (it does this correctly between 1000 and 860 px).
- Actual: the dialog disappears. The editor and its unsaved edits stay. The queue search box is cleared. No listener leaks: the dialog's target is removed and the editor's own listener re-subscribes.
- Screenshots: `screenshots/bug-resize-1200-dialog-open.png`, `screenshots/bug-resize-1000-dialog-gone.png`.

### BUG-2 (likely pre-existing, outside this feature): at 360×780 the sticky queue headers cover almost the whole editor
- Severity: major for small phones and narrow windows; not caused by this feature's diff as far as QA can tell.
- Steps: 360×780 window, open the row editor, scroll to the location badge.
- Actual:
  - The fixed page header is 250 px.
  - Inside the 530 px `registration-scroll`, `queue-sticky-header` (338 px) and the sticky `queue-row-<id>` (157 px) leave only about 35 px for editor content.
  - The badge row is hidden behind the sticky row (`elementFromPoint` hit the overlay).
- Screenshot: `screenshots/bug-sticky-headers-360x780.png`.

### Observation (by design, noted for reviewers)
Once a vendor is verified, the row editor no longer listens (Addendum B). A CI save made while the editor is open but the dialog is closed therefore leaves the editor helper showing the previous pin. For example, after the second save, the helper still read 10.298878 while the server had 10.296178. Opening the dialog or Store photo shows the fresh value.

## Commands and tool actions
- Suites: as in the table, run one at a time.
- Seed:
  - `QA_SUFFIX=Kilo node seed-lv3.mjs seed`
  - `node seed-lv3.mjs issue "QA LV Vendor {Hotel,India,Juliet}"`
- Web runs, all with `node`:
  - `ac24.cjs 1280 900 light`
  - `ac24n.cjs 360 {light,dark} 1100`
  - `ac38.cjs`
  - `lv-main.cjs`
  - `lv-part2.cjs`
  - `resize.cjs`
  - `resize2.cjs`
  - `b9.cjs`
  - `ac38shot.cjs`
- QA stopped its own dev server on 8097. Emulators, Metro 8081/8091 and Android devices were not touched.
