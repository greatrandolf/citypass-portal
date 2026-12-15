# UI test report: inspector-reports-log (portal)

- **Date:** 2026-12-08 (tested 09:00–09:20 Manila)
- **Tester:** UI QA agent, cycle 1
- **Scope:** the portal Inspection Reports list and detail, in a web browser, against the Firebase emulators. Plus direct calls to the new callables. No simulator (the portal is tested web-first). The Verifier ACs (AC19–AC23) are not browser-testable; they are covered only by the developer's Jest tests.

## Environment

| Item | Value |
|---|---|
| Portal | Expo web dev server `http://localhost:8091` (already running; not restarted), `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` |
| Backend | Firebase emulators (project `citypass-29c3b`): Firestore 8080, Auth 9099, Functions 5001, Storage 9199 (already running; not restarted) |
| Callables loaded | **Yes.** `listScanReports`, `getScanReport`, `getScanReportPhoto` and `updateScanReport` all answered `UNAUTHENTICATED` to an anonymous call. An unknown function name gets "does not exist", so they are really loaded. `functions/lib/scans/*.js` are dated 09:00. |
| Browser | Chromium headless shell (Playwright `playwright-core` 1.65), 1440×900 and 375×812 (`isMobile`, touch), light, plus dark spot checks |
| Accounts (emulator only) | Created by `scratchpad/irl/seed.mjs`: `qa-irl-officer` (officer), `qa-irl-super` (all roles + superAdmin), `qa-irl-admininsp` (admin+inspector), `qa-irl-sweeper` (streetSweeper), `qa-irl-ana` and `qa-irl-ben` (inspectors who filed the reports). Passwords are random and kept in `scratchpad/irl/creds.json`; they were never printed. **`scratchpad/shots-pw.txt` did not exist**, so I could not use `qa-admin@example.test`; I used `qa-irl-super` as the Super Admin. |

### Test data (emulator only; the scripts refuse non-127.0.0.1/localhost hosts)

| Key | Scan time (Manila) | Result | What it covers |
|---|---|---|---|
| R0 | Dec 8 09:05 | tampered | **Real flow:** `verifyPass` with a fake token as the inspector, then `recordScanAction` with a photo, a note padded with spaces, and a location |
| A | Dec 8 09:00 | tampered | printed ID only, landscape JPEG with EXIF, note, location ±12 m |
| B | Dec 8 00:01 | not-registered | unknown tokenId, 500-character note, no photo |
| C | Dec 7 23:59 | id-mismatch | existing vendor, 5 field checks, portrait JPEG, location with no accuracy, moved to *Under investigation* |
| D | Dec 7 12:00 | mismatch | **legacy** (no investigation, note, location or photo; manual method) |
| H | Dec 7 10:00 | id-mismatch | `reportPhotoPath` points to a missing object (photo error state) |
| G | Dec 6 08:00 | tampered | reporter uid has no `officers` doc |
| F | Dec 5 15:30 | not-registered | no IDs ("Fake QR code"), HTML-like note |
| K1 / K2 | Dec 2 23:59:30 / Dec 3 00:00:30 | tampered / mismatch | Manila midnight boundary |
| E | Dec 1 10:00 | revoked | photo, *Resolved* with history |
| I | Nov 15 14:00 | not-registered | only inside "Last 30 days" |
| J1 / J2 | Dec 7 11:00 / 11:05 | valid+inspected / tampered unreported | must **not** be listed |
| Bulk | Oct 1–31 | mixed | 501 reports to trigger truncation |

Photos are synthetic SVG-rendered JPEGs ("SYNTHETIC TEST CARD"); none show real people.

### Commands and scripts (all under `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/irl/`)

- `node seed.mjs users`, `node seed.mjs`, `node seed-bulk.mjs`: users, reports and bulk data.
- `node api.mjs`: direct callable checks (roles, ranges, photo sizes and metadata, private keys).
- `p1.mjs` … `p15.mjs`: Playwright runs (states, list, filters, custom range, truncation, detail, investigation, roles, 375 px, dark, privacy, keyboard, 60 s refresh). They use `lib.mjs` for login, screenshots, the overflow probe and the 44 px probe.
- Network capture: every non-portal request is logged. Responses with status ≥ 400 are logged too.

## Results by acceptance criterion

| AC | Result | Evidence and notes |
|---|---|---|
| AC1 report fields | **PASS (happy path) / NOT TESTED (rejections)** | Real flow R0: the response had `note: true, location: true`. The list shows the note trimmed ("Real-flow report via verifyPass"). The report shows as New. The `invalid-argument` cases (note > 500, lat 91, accuracy -1, note with `inspected`) were not run here; they are covered by backend tests. |
| AC2 list access | **PASS (partial)** | `api.mjs`: officer and Super Admin get OK on all 4 callables. admin+inspector, streetSweeper-only and inspector-only get `PERMISSION_DENIED`. Anonymous gets `UNAUTHENTICATED`. A pure admin-only account and a deactivated officer were not tested. |
| AC3 list content and order | **PASS** | Dec 1–8 list: 11 reports, newest first. Dec 8 00:01 comes before Dec 7 23:59. The inspected and unreported scans are absent. Reporter names come from `officers`. `vendorName` is set only when the vendor exists. Legacy D and G show `new`. |
| AC4 list limits | **PASS** | Nov 1–Dec 8, Nov 6–Dec 7 (32 days), reversed dates and `2026-12-1` give `INVALID_ARGUMENT`. Nov 7–Dec 7 (31 days) is OK. Oct 1–31 with 501 docs returns 500 rows plus the banner (`p5-truncated-1440.png`). |
| AC5 no private data | **PASS** | The serialized list response and the C detail response contain none of `birthDate`, `businessAddress`, `residentialAddress`, `contactNumber`, `emergencyContact`, `qrToken`, `reportPhotoPath` or `scan-reports`. |
| AC6 detail and legacy | **PASS** | D (legacy): "No photo was sent with this report.", "No note", "Location: Not recorded", status New, "No investigation notes yet." (`p7-detail-D-legacy-1440.png`). Unknown, inspected and unreported scan IDs show "This report is no longer available." |
| AC7 photo access | **PASS (browser part)** | thumb 240×150, full 1600×1000, portrait full 900×1600. No EXIF, XMP or ICC data, and the EXIF marker string is gone. A report without a photo returns `{photo:null}`. A missing object gives `UNAVAILABLE`. Non-officers are denied. The audit log line was **NOT TESTED** (no emulator log was available to me). |
| AC8 investigation transitions | **PASS (UI paths)** | Through the UI on A: New→Under investigation (with a note), Under investigation→Resolved (note required), a note-only entry, and Resolved→Under investigation (Reopen). Each appears in History newest first with from→to and the author (`p8-history-1440.png`). New→Resolved directly and the API-level rejections were not run in the browser. |
| AC9 navigation and visibility | **PASS** | Officer and Super Admin see "Inspection Reports" under Vendor Workflows (sidebar 1440, nav sheet 375: `p10-navsheet-375.png`). Selecting it opens `/vendors/reports`, with breadcrumb "Office of the City Market Administrator / Inspection Reports" and tab title "Inspection Reports — CityPass Cebu". admin+inspector, sweeper-only and inspector-only do not see the item. Direct visits to `/vendors/reports` and `/vendors/reports/<id>` redirect them (admin+inspector → `/home`, sweeper → `/home`, inspector → `/home`) and send **0** report callables. Logged out → `/login`. The Street Sweepers and CCTO modules stay hidden for the Super Admin. |
| AC10 grouping | **PASS** | Headers in order: Today, Yesterday, Sun, Dec 6, 2026, Sat, Dec 5, 2026, Thu, Dec 3, 2026, Wed, Dec 2, 2026 (7 days). Last 30 days adds Tue, Dec 1, 2026 and Sun, Nov 15, 2026. Within each group, rows are newest first. The midnight boundary is correct: 23:59:30 is under Dec 2 and 00:00:30 under Dec 3; 00:01 is under Today and 23:59 under Yesterday. |
| AC11 row content | **PASS with one defect (BUG-1)** | Each row has the time, the result label with an icon, the vendor line ("Unknown vendor · CEB-VND-2026-0003", "Fake QR code", or the vendor name), "Reported by …" ("Unknown inspector" when unknown), the note preview, a thumbnail or "No photo", and the status Badge. The accessible label is, for example, "Fake ID Card, ABAD, MARCIA CZARINA LABAJO, 11:59 PM, reported by Ana Inspector (QA), Under investigation". A mouse click opens `/vendors/reports/<scanId>`. **Keyboard Enter or Space on a focused row does nothing (BUG-1).** The HTML-like note renders as plain text. |
| AC12 routing | **PASS** | `/vendors/reports` renders the Reports screen. "Profile & QR Pass View" is not `aria-current` there; only Vendor Management and Inspection Reports are. `/vendors/CEB-VND-2026-0001` still renders the pass view, with "Profile & QR Pass View" current. |
| AC13 filters | **PASS** | The default request is `{from:"2026-12-02",to:"2026-12-08"}`. Today sends `12-08..12-08`, Last 30 days `11-09..12-08`. Custom: Oct 1–Dec 8 shows "Choose at most 31 days."; reversed dates show "The start date must be on or before the end date."; a future end shows "The end date can't be in the future."; an empty date shows "Enter both dates." None of these sends a request. Nov 8–Dec 8 is accepted. Reported by, Result and Investigation filter with **0** new requests. The count reads "1 report · 0 new (of 10)". "Clear filters" restores 10 rows. |
| AC14 states | **PASS** | Loading: skeleton rows with `aria-busy` (`p1-loading-1440.png`). Empty: "No reports in this period." (`p1-empty-range-1440.png`). No filter match: message plus "Clear filters" (`p4-no-match-1440.png`). Error (503 injected): an alert Banner with Retry, and Retry refetches (+1 call) and recovers (`p1-error-1440.png`). Truncated: Banner shown (`p5-truncated-1440.png`). The list refetches once every 60 s (1 call in 66 s idle), and thumbnails are not fetched again. |
| AC15 detail | **PASS** | C: full photo with role img and label "Captured photo of the ID card. Result: Fake ID Card"; both times in Manila; checked and printed IDs; method; field checks as text ("Vendor ID: Does not match" … "Type of business: Could not be read"); vendor summary with "Open vendor pass" (goes to `/vendors/CEB-VND-2026-0001`); reporter; note; coordinates, with "± 12 m" on A. "Open in Google Maps" opens a new tab (`google.com/maps/search/?api=1&query=10.30000,123.90000`) and the portal stays put. "Download for case file" saves `report-<scanId>.jpg`. H shows "The photo could not be loaded." and Retry sends a new photo call. A malformed ID sends no callable. |
| AC16 investigation UI | **PASS** | Resolve is disabled with the note empty or spaces only, with the helper "Add a note to resolve this report.". Reopen shows only on Resolved. With a 503 injected, an alert Banner "Could not reach the server…" appears and the typed note is kept (`p8-save-error-1440.png`). A double-click on Save sends **1** `updateScanReport`. On success the Badge, the "Marked …" Banner and History all update, and the list row label changes to "Under investigation" after "All reports". The note stops at 1000 characters (1000/1000). |
| AC17 responsive and a11y | **PASS with defects (BUG-1, BUG-2)** | 375: no horizontal scroll on the list, the open filters, custom dates or the detail (`scrollWidth == 375`). The filters collapse behind "Filters" / "Filters (1)". No interactive element under 44×44 at 375 or 1440. The detail is one column at 375 (photo 210 → summary 698 → investigation 1691 → history 2021) and two columns at 1440. Dark renders correctly (`p11-*`). Tab order follows the visual order: sidebar → account → range → Refresh → three filters → rows. Keyboard activation of rows and links is broken (BUG-1). The table header is clipped (BUG-2). |
| AC18 photo privacy | **PASS (browser part)** | The browser makes no request to Storage for `scan-reports`; the only 9199 requests are the existing `vendor-photos`. No `scan-reports` or `firebasestorage` string in the DOM. The photos are `data:image/jpeg` URIs from the callable. localStorage and sessionStorage hold only the Firebase auth user (no data URIs), and IndexedDB has only `firebase-heartbeat-database`. `gcTime` and the grep test are code-level checks and were not re-run here. |
| AC19–AC23 Verifier | **NOT TESTED** | There is no Verifier UI in this browser run. Covered by Verifier Jest tests only. The real-flow R0 only proves the server side of the report call. |
| AC24 gates | **NOT TESTED** | Not run by QA; see the developer's gate table. |

## Bugs

### BUG-1: Report rows (and other new role="link" controls) cannot be activated from the keyboard. Severity: Medium (accessibility)

- **Steps:**
  1. Sign in as an officer at 1440 px and open `/vendors/reports`.
  2. Press Tab until a report row has focus (the focus ring is visible).
  3. Press Enter, then Space.
- **Expected:** the report detail opens, as with a click (AC11 "Activating the row navigates"; plan step 8 "Rows are links … keyboard-focusable").
- **Actual:** nothing happens. The URL stays `/vendors/reports`. The keydown event reaches the row (`Enter`, not prevented), but `onPress` does not run. The same happens for "All reports" (`report-back`) and "Open vendor pass" (`report-open-pass`) on the detail. All of them are `div role="link"` Pressables without `href`. The existing sidebar items have the same problem (Enter on the focused "Inspection Reports" item does not navigate), so this looks like a shared Pressable/`role="link"` pattern on web. The new screens add more controls that keyboard users cannot use.
- **Evidence:** `p12-row-focused-1440.png` (focused row). Script output from `p12.mjs` / `p13.mjs`: "after Enter /vendors/reports", "after Space /vendors/reports", "back link Enter -> /vendors/reports/Q98M…", "openpass Enter -> /vendors/reports/Q98M…".
- **Hint (not a fix):** render real anchors (`Link`/`href`) or handle Enter on web for these Pressables.

### BUG-2: The wide-table column header (TIME / RESULT / VENDOR …) is clipped at the bottom. Severity: Low (cosmetic)

- **Steps:** officer, 1440 px, `/vendors/reports` with at least one report. Look just above the "Today" group header.
- **Expected:** fully legible column titles.
- **Actual:** the header text box is y 341–355, but its container ends at 351. The "Today" section header (opaque, starting at y 351) paints over the bottom 4 px of the glyphs. This happens in light and dark mode, and with the truncation banner too.
- **Evidence:** `p14-table-header-clipped-1440@2x.png`, `p3-table-header-zoom-1440.png`, `p2-list-7d-1440.png`, `p11-dark-list-1440.png`.

### BUG-3: A failed thumbnail looks like a loading placeholder. Severity: Low

- **Steps:** a report with `hasPhoto: true` whose photo cannot be loaded (H). Open the list.
- **Expected:** a clear "photo unavailable" or "No photo" state, or something distinct from loading.
- **Actual:** the thumbnail cell keeps showing a generic image icon with no text (`p3-list-scrolled-1440.png`, row 10:00 AM CABRERA). The accessible label still claims a photo, because it has no ", no photo" suffix. The detail page handles this correctly ("The photo could not be loaded." + Retry).

### BUG-4: A not-found report is requested twice. Severity: Low (minor latency and waste)

- **Steps:** open `/vendors/reports/AAAAAAAAAAAAAAAAAAAA` (or the ID of an inspected scan).
- **Expected:** one `getScanReport` call; `not-found` is final.
- **Actual:** two identical `getScanReport` calls are sent before "This report is no longer available." appears. The query retries a deterministic `not-found`. The thumbnail query for a missing object (`UNAVAILABLE`) is also retried once, which is reasonable.

## Other observations (not bugs)

- Console: the only errors are the intentional 503s (injected errors and the missing-photo report H) and a 404 for a `vendor-photos/CEB-VND-2026-0136/…png` object on the existing Registration screen. That 404 is not part of this feature. There were no React warnings and no page errors.
- The detail title for `mismatch` reads "QR Does Not Match Record", while the list label is "Mismatch". That is a deliberate title/label split, and both are clear.
- The Super Admin's sidebar shows no Street Sweepers or CCTO module, as expected.
- Thumbnails are requested only for reports with a photo (5 calls for 10 rows; H is retried once). They are not fetched again on the 60 s refresh.

## Not covered in the browser

- The Verifier: note field, location permission, offline outbox, foreground resend, and the privacy helper text (AC19–AC23). Covered by Jest/RNTL only.
- The `invalid-argument` cases of AC1 and AC8 at the API level, the admin-only and deactivated-officer denials (AC2), the full-view audit log (AC7), and the rules tests for `investigationNotes` and `storage.rules`.
- The gate commands (AC24), the `gcTime` value, and the code grep for `getDownloadURL`/`getBlob` (AC18).
- Physical devices or simulators (web-first by instruction).

## Verdict

**FAIL (1 Medium, 3 Low).** Every browser-testable criterion behaves as specified for mouse and touch users. Data, grouping, filters, states, detail, investigation workflow, role gating, routing and photo privacy are all correct, at 375 and 1440 px in light and dark. The verdict is FAIL only because of BUG-1: keyboard users cannot open a report from the list, or use "All reports" and "Open vendor pass", which breaks the "activating the row" part of AC11 and the web keyboard expectation of AC17. BUG-2 to BUG-4 are cosmetic or efficiency issues and do not block release on their own.

## Cleanup

No processes or emulators were started or stopped. The test data stays in the emulators only (IDs in `scratchpad/irl/ids.json` and `bulk-ids.json`; the users are `qa-irl-*`). Nothing was written to any non-local host.

## Cycle 2 re-test

- **Date:** 2026-12-08, 15:38–15:55 Manila. **Tester:** UI QA agent, cycle 2 (after fix cycle 1).
- **Environment:** the same running services, which were not restarted. Portal Expo web dev server `http://localhost:8091` (emulator mode). Firebase emulators (project `citypass-29c3b`): Firestore 8080, Auth 9099, Functions 5001, Storage 9199. Browser: Chromium headless shell through `playwright-core` 1.62.1, timezone Asia/Manila. Sizes: 1440×900 and 375×812 (mobile, touch, 2x), light and dark. No simulator, because testing is web-first.
- **Test data:** the cycle-1 scratchpad and its `qa-irl-*` accounts no longer existed (the emulators had been restarted), so the data was re-seeded from scratch.
  - **Accounts** (emulator only): `qa2-irl-{officer,super,admininsp,sweeper,ana,ben,ghost}@example.test`. They have random passwords that were never printed.
  - **Reports:** the same scenarios as cycle 1: A, B, C, D (legacy), H (missing photo object), G (reporter without an `officers` doc), F (HTML-like note), K1/K2 (Manila midnight boundary), E (resolved, with history), I (Nov 15), J1/J2 (must not be listed), plus 501 bulk October reports.
  - **Photos:** synthetic "SYNTHETIC TEST CARD" JPEGs, and the source files carry an EXIF marker.
  - **Cleanup:** all of it was deleted from the emulators after the run (`seed.mjs cleanup`: 514 scans, their photos, and the 7 accounts).
- **Scripts:** in `/private/tmp/claude-502/s/300695753205/scratchpad/c2/`. They are `seed.mjs`, `lib.mjs`, `k1.mjs` (keyboard), `r1.mjs`/`r1b.mjs` (list, filters, states), `r2.mjs` (detail and investigation), `r3.mjs` (roles and routing), `r4.mjs` (375 px and dark), `r5.mjs` (nav sheet and 60 s refresh) and `api.mjs` (callables).
  - Every script refuses non-local hosts.
  - The browser context aborts every non-local request; the only ones were the 2 Google Maps tab opens.
- **Screenshots:** `screenshots/cycle2-*.png` (45 files).

### Cycle-1 bugs and review defects (portal / browser-testable)

| Item | Result | Evidence (this cycle) |
|---|---|---|
| **BUG-1 / defect 1: keyboard activation** | **FIXED** | See the detailed checks below the table. |
| **BUG-2 / defect 9: table header clipped** | **FIXED** | 1440: header text box y 341–355, container bottom 355, first "Today" group top 355, `margin-bottom: 0px`. No overlap. `cycle2-r-header-1440.png`. |
| **BUG-3 / defect 8: failed thumbnail looked like a placeholder** | **FIXED** | See the detailed checks below the table. |
| **BUG-4 / defect 6: not-found fetched twice** | **FIXED** | Exactly **1** `getScanReport` for each of: an unknown ID, J1 (inspected) and J2 (unreported). Each shows "This report is no longer available." A malformed ID (`bad id!`) sends no report callable. `cycle2-r-not-found-1440.png`. |
| Defects 2–5, 7 (Verifier outbox, expiry, sign-out race, orphan sweep, location rationale) | **NOT TESTED** | Verifier-only; there is no Verifier UI in a browser run. Covered only by the developer's Jest tests. |

**BUG-1 / defect 1 checks.** Each control is now a real `<a href>`.
- **Report row:** `A href="/vendors/reports/<id>" role=link`, reached by Tab (10th stop). Enter opens the detail client-side: the in-page marker survived, so there was no full reload. `cycle2-k-row-focused-1440.png`, `cycle2-k-row-enter-detail-1440.png`.
- **"All reports":** `A href="/vendors/reports"`. Enter goes back to the list.
- **"Open vendor pass":** `A href="/vendors/CEB-VND-2026-0137"`. Enter opens the pass view. `cycle2-k-openpass-focused-1440.png`, `cycle2-k-openpass-enter-1440.png`.
- **"Inspection Reports" sidebar item:** `A href="/vendors/reports"`. Enter from `/home` opens the list. `cycle2-k-sidebar-focused-1440.png`, `cycle2-k-sidebar-enter-1440.png`.
- **Nav sheet item at 375:** Enter opens the list and closes the sheet. `cycle2-k-navsheet-enter-375.png`.
- **"Open in Google Maps":** `A href="https://www.google.com/maps/search/?api=1&query=10.29411,123.90225" target=_blank rel="noopener noreferrer"`.
  - Enter and mouse click each open exactly one new tab, and the portal stays on the report.
  - In the new tab, `window.opener === null`.
  - The tab's load was blocked by the QA sandbox, which is expected.
- **Dark mode, 1440:** Enter on a row also works.
- **Mouse and history:** a mouse click on a row navigates client-side, and browser Back returns to the list. Cmd/Ctrl-click opens the report in a new tab and leaves the portal unchanged.
- **Space** on a focused row does not navigate. This is normal browser behaviour for links (Enter activates a link, Space scrolls), so it is not counted as a bug.

**BUG-3 / defect 8 checks.**
- **H row (missing photo object):** the thumbnail reads "Photo unavailable", rendered as "Photo / unavail- / able". It fits: scrollWidth 54 = clientWidth 54 at 1440 and at 375 (light and dark).
- **H row label:** the row's `aria-label` ends with ", photo unavailable".
- **Other rows:** "No photo" rows still read "No photo" and end with ", no photo". Rows with a photo show the image.
- Evidence: `cycle2-r-thumb-unavailable-1440.png`, `cycle2-r-thumb-unavailable-375-{light,dark}.png`.

### Regression by acceptance criterion

| AC | Result | Evidence and notes (this cycle) |
|---|---|---|
| AC1 report fields | NOT TESTED | Not re-run. This cycle changed no backend code, and the Verifier is not in a browser. The data was seeded directly. |
| AC2 list access | **PASS (partial)** | `api.mjs`, all 4 callables: officer OK; admin+inspector, streetSweeper-only and inspector-only `PERMISSION_DENIED`; anonymous `UNAUTHENTICATED`. Not run: a pure admin-only account and a deactivated officer. |
| AC3 list content and order | **PASS** | 7 days: rows A, B, C, D, H, G, F, K2, K1 (newest first; Dec 8 00:01 before Dec 7 23:59). J1 and J2 are absent. Reporter names come from `officers`, and G shows "Unknown inspector". |
| AC4 list limits | **PASS** | Nov 1–Dec 8, reversed dates and `2026-12-1` give `INVALID_ARGUMENT`. Nov 7–Dec 7 (31 days) is OK. October (501 docs) returns 500 rows with `truncated: true`, and the UI shows the truncation banner (`cycle2-r-truncated-1440.png`). |
| AC5 no private data | **PASS** | The serialized list (Dec 1–8) and the C detail contain none of the private keys, `reportPhotoPath` or `scan-reports`. |
| AC6 detail and legacy | **PASS** | D (legacy) shows "No photo was sent with this report.", "No note", "Not recorded", New, and "No investigation notes yet." (`cycle2-r-detail-D-legacy-1440.png`). Not-found: see BUG-4. |
| AC7 photo access | **PASS (browser and API part)** | Thumb 240×150 and full 1600×1000 (landscape), full 900×1600 (portrait). There is no EXIF, no XMP and no marker string in the output, although the source object does contain the EXIF marker. B returns `{photo:null}`. Non-officers are denied. The audit log line is NOT TESTED (no emulator log was available). |
| AC8 investigation transitions | **PASS (UI paths)** | On A through the UI: New→Under investigation (with a note), Under investigation→Resolved (note required), a note-only entry, then Resolved→Under investigation (Reopen). History lists all 4, newest first, with from→to and the author (`cycle2-r-history-1440.png`). The API-level rejections were not run. |
| AC9 navigation and visibility | **PASS** | Officer and Super Admin see the item (sidebar 1440, nav sheet 375 light and dark: `cycle2-r-navsheet-375-*.png`). Super Admin: no Street Sweepers or CCTO module. admin+inspector, sweeper-only and inspector-only: no item, and direct visits to `/vendors/reports` and `/vendors/reports/<id>` redirect to `/home` with **0** report callables. Logged out, both redirect to `/login`. Tab title: "Inspection Reports — CityPass Cebu". |
| AC10 grouping | **PASS** | 7 days: Today, Yesterday, Sun, Dec 6, 2026, Sat, Dec 5, 2026, Thu, Dec 3, 2026, Wed, Dec 2, 2026. 30 days adds Tue, Dec 1, 2026 and Sun, Nov 15, 2026. The midnight boundary is right: K1 (23:59:30) is under Dec 2 and K2 (00:00:30) under Dec 3. |
| AC11 row content | **PASS** | Each row has the time, the result label with an icon, the vendor line, "Reported by …", the note preview, the thumbnail / "No photo" / "Photo unavailable", and the Badge. An example label: "Fake ID Card, ABAD, MARCIA CZARINA LABAJO, 11:59 PM, reported by Ana Inspector (QA2), Under investigation". Activation works by mouse, touch and **keyboard Enter** (BUG-1 fixed). |
| AC12 routing | **PASS** | On `/vendors/reports`, `aria-current=page` is on Vendor Management and Inspection Reports only, not on "Profile & QR Pass View". `/vendors/CEB-VND-2026-0137` renders the pass view with "Profile & QR Pass View" current (`cycle2-r-pass-view-1440.png`). |
| AC13 filters | **PASS** | Requests: default `{from:"2026-12-02",to:"2026-12-08"}`, Today `12-08..12-08`, 30 days `11-09..12-08`. Custom shows "Choose at most 31 days.", "The start date must be on or before the end date.", "The end date can't be in the future." and "Enter both dates.", and sends **0** requests for these. Reported by Ben → 5 rows ("5 reports · 4 new (of 11)"), + Revoked → 1, + Resolved → 1, with **0** extra requests. "Clear filters" restores 11 rows. |
| AC14 states | **PASS** | Loading: skeleton with `aria-busy=true` (`cycle2-r-loading-1440.png`). Empty range Sep 1–30: "No reports in this period." No filter match: message plus "Clear filters" (`cycle2-r-no-match-1440.png`). Error (503 injected): a `role=alert` banner with Retry; Retry sends +1 request and recovers (`cycle2-r-error-1440.png`). Truncated banner: see AC4. Auto-refresh: exactly 1 `listScanReports` in 66 s idle, and no thumbnail refetch. |
| AC15 detail | **PASS** | A: full photo `role=img` with label "Captured photo of the ID card. Result: Fake ID", Manila timestamps, checked and printed IDs, method, note, and "10.30000, 123.90000 (± 12 m)". C: the field checks as text, the vendor summary with "Open vendor pass", and a location without accuracy. B: "No photo was sent with this report." H: "The photo could not be loaded." with Retry (Retry sent a new photo call; the `unavailable` error is retried once). "Download for case file" saves `report-<scanId>.jpg`. Two columns at 1440 (`cycle2-r-detail-A-1440.png`, `cycle2-r-detail-C-1440.png`). |
| AC16 investigation UI | **PASS** | Resolve is disabled when the note is empty or only spaces, with the helper "Add a note to resolve this report.". Reopen shows only on Resolved (E and A), and Resolve is then absent. Save error (503): the alert banner "Could not reach the server…" appears and the typed note is kept (`cycle2-r-save-error-1440.png`). A double-click on Save sends **1** `updateScanReport`. After saving, the Badge, the "Marked under investigation." banner and History all update, and the list label shows "Under investigation" after "All reports". |
| AC17 responsive and a11y | **PASS** | At 375, light and dark, there is no horizontal scroll (`scrollWidth 375`) on the list, the open filters, custom dates or the detail. Filters collapse behind "Filters", which becomes "Filters (1)" once one is set. Nothing interactive is under 44×44 at 375 or 1440. The detail is one column at 375 (photo 210 < summary 698 < investigation 1691 < history 2021) and two columns at 1440. Dark renders correctly (`cycle2-r-list-1440-dark.png`, `cycle2-r-detail-C-1440-dark.png`, `cycle2-r-list-375-dark.png`, `cycle2-r-detail-C-375-dark.png`). Tab order follows the visual order: account → range ×4 → Refresh → three filters → rows in order. Keyboard activation works (BUG-1 fixed). The header is no longer clipped (BUG-2 fixed). |
| AC18 photo privacy | **PASS (browser part)** | The browser made 0 Storage requests during the detail and photo flows, there is no `scan-reports` string in the DOM, and photos are `data:image/jpeg` URIs. localStorage holds only the Firebase auth user. There are no data URIs in localStorage or sessionStorage. The `gcTime` and grep checks are code-level and were not re-run. |
| AC19–AC23 Verifier | NOT TESTED | No Verifier UI in a browser run; covered by Jest only. |
| AC24 gates | NOT TESTED | Not run by QA. See `fix-report.md` and the acceptance review. |

### New bugs

None that block release. There were 0 page errors in every run.

Two observations, not counted as bugs:
- **(cosmetic, pre-existing)** The "Under investigation" and "Active pass" Badges render with a visibly wider gap between the words (for example `cycle2-r-list-375-dark.png`).
- **(test-data artefact)** The account avatar shows "O(" for the QA name "Olive Officer (QA2)", because the initials come from the parenthesised word. This is outside this feature.

### Cycle 2 verdict

**PASS** for every browser-testable portal criterion.
- All four cycle-1 UI bugs (BUG-1 to BUG-4, which are review defects 1, 9, 8 and 6) are fixed and were verified in the running app.
- There were no regressions in AC2–AC18 at 375 and 1440 px, in light and dark.
- Still NOT TESTED in the browser:
  - the Verifier criteria AC19–AC23 and review defects 2, 3, 4, 5 and 7
  - the AC1 and AC8 API rejection cases
  - the admin-only and deactivated-officer denials (AC2)
  - the AC7 audit log
  - AC24
