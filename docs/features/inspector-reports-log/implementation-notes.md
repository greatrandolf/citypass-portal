# Implementation notes: inspector-reports-log

- **Date:** 2026-12-08
- **Plan:** `feature-plan.md` (AC1–AC24). Every open question uses the plan's default:
  - Every officer can view and investigate.
  - Nothing is deleted automatically.
  - A queued photo is kept for at most 24 h, in the app cache only.
  - The app asks for location once, on the first report.
  - The detail shows coordinates plus "Open in Google Maps".
  - The Verifier has no "My recent reports" list.
  - The log shows problems only.
- **Dependencies:** none added in any project. No `ios/` or `android/` edits. Nothing was committed or deployed.

## Backend (`citypass-backend/`)

| AC | Change |
|----|--------|
| AC1 | `recordScanAction` accepts the optional `reportNote` (trimmed, at most 500 characters, blank dropped) and `reportLocation` (`lat`/`lng` rounded to 5 decimals, optional `accuracyM` 0–5000 rounded to 0.1). Both are allowed only with `reported`. A report writes `investigation: { status: 'new', updatedAt, updatedBy }`, and the response adds `note: true` / `location: true` when they are stored. The old request shape is unchanged (D11). |
| AC2 | `listScanReports({ from, to })`: officer only. Uses Manila-day bounds, at most 31 days, `action == 'reported'` ordered by `at desc`, a cap of 500 with `truncated`, and reporter and vendor joins through `getAll`. New composite index `scans (action ASC, at DESC)`. |
| AC3 | `getScanReport({ scanId })`: the detail, with the notes newest first (at most 100). Non-reports and unknown IDs return the same `not-found` message. |
| AC4 | `getScanReportPhoto({ scanId, variant })`: reads the object with the Admin SDK, then `sharp` with `autoOrient`, an `inside` resize (240 / 1600 px) and JPEG output with metadata stripped, and returns a `data:` URI. A `full` view logs `"scan report photo viewed"` with `{ scanId, uid }` only. Read or decode failures return `unavailable`. |
| AC5 | `updateScanReport({ scanId, status?, note? })`: allowed transitions are new→investigating\|resolved, investigating→resolved and resolved→investigating. Resolving needs a note. A note-only entry is allowed. One transaction appends to `scans/{id}/investigationNotes` and updates `investigation` only when the status changes. |
| AC6 | Legacy reports (no `investigation`, note, location or photo) list and open as **New**. |
| AC7 | All four callables use `requireStaff(['officer'])`. Inspector, admin-only, sweeper, inactive and anonymous callers are refused. |
| AC8 | `firestore.rules`: an explicit deny for `investigationNotes`. Rules test added. `storage.rules` is unchanged. |

New files:
- `functions/src/scans/report-input.ts` (pure parsers and the transition planner)
- `report-store.ts`
- `list-scan-reports.ts`
- `get-scan-report.ts`
- `get-scan-report-photo.ts`
- `update-scan-report.ts`

Changed files:
- `functions/src/lib/config.ts` and `types.ts`
- `record-scan-action.ts`
- `index.ts`
- `firestore.rules` and `firestore.indexes.json`
- `README.md`: data model, indexes, authorization, the callables table, and a "Report photos: access and retention" section. The 180-day proposal there is pending the DPO.

## Portal (`citypass-portal/`)

| AC | Change |
|----|--------|
| AC9 | New sidebar item "Inspection Reports" under Vendor Management, shown to officers only. `isPassView` no longer matches `/vendors/reports…`. The section title comes from `chromeFor`. |
| AC10–AC11 | `/vendors/reports` (`ReportsScreen`) is a `SectionList` grouped Today / Yesterday / "Tue, Dec 1, 2026" (Manila), newest first. Each row shows the time, the result with its icon, the vendor line, the reporter, the note preview, a thumbnail or "No photo", and the investigation badge, with a full accessible label. Thumbnails load only for reports with a photo (`staleTime: Infinity`, `gcTime` 5 min). |
| AC12 | Static `vendors/reports` routes take precedence over `vendors/[id]`. Covered by a native routing test and a web router test (`reports-routing-web.router.test.tsx`). |
| AC13 | Range presets (Today, Last 7 days, Last 30 days, Custom) refetch from the server. A custom range over 31 days or reversed shows an inline error and sends no request. "Reported by", "Result" and "Investigation" filter on the client, and "Clear filters" resets them. |
| AC14 | Loading (`aria-busy`), empty range, empty filters, error with Retry, and the truncated banner. The list refreshes every 60 s. |
| AC15 | `/vendors/reports/[scanId]` (`ReportDetailScreen`) shows the full photo with retry on failure, the result, the scanned and reported times (Manila), the checked and printed IDs, the method, the field checks, the vendor (with "Open vendor pass"), the reporter, the note, and the location with "Open in Google Maps". Unknown or malformed IDs show "no longer available" (a malformed ID sends no request). |
| AC16 | `InvestigationPanel` offers only the allowed transitions. Resolve is disabled until a note is typed. The note has a 1000-character counter. A double click sends one request (in-flight ref guard). Errors keep the typed note. `NoteHistory` shows the entries newest first. |
| AC17 | Two columns at 1280 px. One column at 375 px in the order photo, summary, investigation, history. Filters collapse behind "Filters (n)" at 375 px. Targets are at least 44 px. Light and dark themes. |
| AC18 | Photos are only ever `data:` URIs from the callable and are never written to localStorage or sessionStorage (grep test `report-photo-privacy.test.ts`). "Download photo" on web uses a `<a download>` helper (`save-data-uri`). |

Main files:
- `src/services/reports.ts` and `reports.firebase.ts`
- `src/hooks/use-reports.ts`
- `src/utils/report-groups.ts` and `report-labels.ts`
- `src/screens/vendors/Reports/**` and `src/screens/vendors/ReportDetail/**`
- the two route files
- `SidebarNav.tsx`, `workflow-group.ts`, `PortalNavigator.tsx`
- `packages/ui/src/Icon/icons.ts`
- `jest/fakes/reports.ts` and `jest/app-routes.tsx`

## Verifier (`citypass/`)

| AC | Change |
|----|--------|
| AC19 | `ScanResult/ReportNote` is an optional multiline field, "Add a note for the investigation (optional)", with `maxLength` 500 and a "n/500 characters" counter. It is shown only for a reportable, unrecorded result that is not queued. The trimmed note is sent as `reportNote`, and a blank note is not sent. |
| AC20 | `locationService.currentFix(timeoutMs = 5000)` never throws. Permission granted: it uses `getLastKnownPositionAsync({ maxAge: 120000 })`, otherwise `getCurrentPositionAsync({ accuracy: Balanced })`, raced against the timeout. Permission undetermined: it asks once; the OS then reports `denied`, so the app never asks again. It rounds to 5 decimals and drops fixes with accuracy over 5000 m. Nothing is logged. On web, `location.web.ts` returns null. The location is read only on the Report tap. |
| AC21 | `utils/report-outbox.ts` (pure: parse, serialize, partition, 24 h expiry, texts) works over `services/report-outbox-files.ts` (`Paths.cache/report-outbox/{scanId}.json` and `.jpg`; on web an in-memory `.web.ts`). `hooks/use-report-outbox.tsx` is the provider, mounted in `ScannerStack` around the scanner `Stack`. Outcomes: accepted or `already-recorded` → deleted and marked recorded (and the kept photo consumed); network/upload → kept "Not sent yet"; photo-rejected → kept and fixable ("Send without photo"); not-found / not-owner / other refusals → deleted with a notice; not-authorized → sign out, item kept. One send per scan at a time. Resend runs on AppState `active`, only for users who `canScan`. Other users' items are purged on load. The expiry notice shows once per app start. On the result screen, a queued report shows "Not sent yet. It will be sent when you are back online." with "Send now", and the Report button is not shown. On the Results tab, `ReportOutboxBanner` shows "N reports not sent yet" with Send now, the expiry notice and rejection notices. |
| AC22 | All existing tests pass except the two the plan supersedes (see the deviations below). A report with no note, location or photo still calls `recordAction(scanId, 'reported', undefined)`, so the request is `{ scanId, action }` only (tested in the screen and the service). |
| AC23 | An upload happens only after a Report or "Send now" tap, or the foreground resend of a report that was already tapped (D10). Viewing a result reads no location and sends nothing. Queued photos live only in `cache/report-outbox/`, and they are deleted on success, on a final rejection, on "Send without photo", and on expiry. |

Service changes:
- `scans.ts`: adds `ReportLocation`, `REPORT_NOTE_MAX`, and the `RecordActionOptions` fields `photoBase64`, `note` and `location`. Adds a new `ScanService.prepareReportPhoto(uri)`.
- `scans.firebase.ts`: adds `reportExtras()`. With `photoBase64` the photo is sent as is (`action-photo` error mapping). `photoUri` still means "prepare first".
- `firebase/dto.ts`: adds `ReportLocationDto`, the request fields, and the `note` / `location` response flags.

## Decisions and deviations

1. **Verifier report order (D10).** The plan's order is: prepare the JPEG, save it to the outbox, then send. The implementation sends first, directly, with `{ photoUri, note?, location? }`. It prepares the JPEG (`scanService.prepareReportPhoto`) and saves it to the outbox only when that send fails with `network` or `upload`. Reasons:
   - The existing first-send contract and its tests stay valid (AC22).
   - A photo is written to the outbox only when it is really needed (AC23).

   The trade-off is that an app killed in the middle of the first send loses that report. This is the same as before this feature, and the kept photo is swept at the next start. If the JPEG cannot be prepared for the queue, or the write fails, the screen falls back to the previous inline error with "Retry report".
2. **Superseded existing tests (AC21 vs AC22).** In `ScanResultScreen.test.tsx`:
   - The AC10 test "upload failure → Retry report" now expects "Not sent yet" with "Send now". The second send carries `photoBase64`.
   - The AC8 helper text now expects the new privacy text required by plan step 13.

   `ResultActions.test.tsx` renders without the outbox provider (the inert fallback), so its legacy "Retry report" expectations still hold unchanged.
3. **"History shows Reported · time · with photo" (AC21).** History rows have never shown the recorded state. The test opens the history entry and checks the recorded label on the result screen. `HistoryRow` is unchanged.
4. **Lost response.** When a resend gets `already-recorded`, the done label uses the device time and does not claim "with photo", because the server response is unknown.
5. **AC1 emulator tests** are in the new `test/emulator/scan-reports.test.ts`, not in `callables.test.ts`.
6. **Sidebar count badge** for new reports was not added (optional in the plan).
7. **Portal detail photo retry** uses the query's default retry policy. No per-query `retry` override is used, so test mode stays `retry: false`.
8. **Not run:** `npx expo export -p web` (it would overwrite `dist/`) and `npx expo install --check`. Neither is in the orchestrator's gate list.
9. **iOS location purpose string.** `citypass/app.json` `locationWhenInUsePermission` still says "...to verify street-sweeping check-ins." Android has no purpose string, and the Android permissions already cover this use. If iOS ships, the wording should mention reports. That change needs a new build, so it is left as a follow-up and was not edited.
10. **Docs:** added a Related pointer in `citypass/docs/features/scan-report-photo/feature-plan.md`. It notes the D3 exception (Q3).

## Tests added

- **Backend:**
  - `test/unit/scan-reports.test.ts` (new) and an AC1 block in `test/unit/scanner.test.ts`.
  - `test/emulator/scan-reports.test.ts` (new, AC1–AC8) and the `investigationNotes` case in `test/emulator/rules.test.ts`.
- **Portal:**
  - `report-groups.test.ts`, `report-labels.test.ts`, `reports.firebase.test.ts`, `report-photo-privacy.test.ts`.
  - `use-reports.test.tsx`.
  - `ReportsScreen.test.tsx`, `ReportDetailScreen.test.tsx`.
  - `navigations/__tests__/reports-routing.test.tsx`, `reports-routing-web.router.test.tsx`.
  - New cases in `document-title.test.tsx` and `workflow-group.test.ts`.
- **Verifier:**
  - `src/utils/__tests__/report-outbox.test.ts`.
  - `src/hooks/__tests__/use-report-outbox.test.tsx` and `use-report-outbox-restart.test.tsx`.
  - `src/services/__tests__/location-report-fix.test.ts`, plus new cases in `scans.firebase.test.ts`.
  - `src/screens/scanner/ScanResult/__tests__/report-note-queue.test.tsx`.
  - New cases in `ResultActions.test.tsx` and `ScanHistoryScreen.test.tsx`.
  - Test helpers: `jest/report-outbox-probe.tsx` and `jest/fakes/report-outbox-files.ts`, plus additions to the location and scans fakes and to `jest.setup.tsx`.

## Gate results (this cycle)

| Project | Command | Result |
|---------|---------|--------|
| Backend | `npm run lint` | pass |
| Backend | `npm run build` | pass |
| Backend | `npm test` | pass: 25 files, 529 tests |
| Backend | `npm run test:emulator` | pass: 31 files, 757 tests (isolated ports, `demo-citypass`) |
| Portal | `npx jest --ci --selectProjects native` | pass: 97 suites, 1157 tests |
| Portal | `npx jest --ci --selectProjects web-router` | pass: 7 suites, 15 tests |
| Portal | `npx tsc --noEmit` | pass |
| Portal | `npx expo lint` | pass |
| Verifier | `npx jest --ci` | pass: 68 suites, 894 tests |
| Verifier | `npx tsc --noEmit` | pass |
| Verifier | `npx expo lint` | pass |

The native portal Jest run prints a "worker failed to exit gracefully" warning. It was already there before this feature: it also appears with the new tests excluded.
