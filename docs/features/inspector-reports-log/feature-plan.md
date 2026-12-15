# Feature plan: Inspector reports log (portal) with captured photo for investigation

- **Date:** 2026-12-08
- **Request (verbatim):** "Please create a screen workflow for the logs reported section list by date, and recent from the inspector. Please include the upload captured photo for investigation."
- **Projects touched:** backend `citypass-backend/` (callables, rules, indexes), portal `citypass-portal/` (new screens), Verifier `citypass/` (report note, location, offline outbox).
- **Builds on:** `citypass/docs/features/scan-report-photo/feature-plan.md` (with Amendment A1), `printed-id-match`, `sweeper-mobile-check-in` (outbox pattern), `user-accounts-role-access` (roles, hidden modules).
- **Testing:** web-first for the portal (Jest + RNTL, web router tests, `npx expo export -p web`). Verifier through Jest/RNTL only. Backend unit tests and emulator tests. No simulator or device testing in this cycle; the user checks the Verifier later on an EAS preview build.

## Request

Officers need a "Reports" log in the portal's Vendor Management module. It lists the reports inspectors filed from the CityPass Verifier, grouped by date, newest first. Each report shows the ID-card photo the inspector captured, so the office can investigate it and track it to resolution. On the Verifier side, the report flow gets an optional note, an optional location stamp, and a "Not sent yet" queue for when the connection drops.

## What exists today (investigated, not assumed)

| Area | Status | Where |
|---|---|---|
| Scan audit log | **Exists.** Every `verifyPass` call writes `scans/{autoId}` with `tokenId`, `status`, `method`, `printedId`, `fieldChecks` (field + status only), `scannedBy`, and `at` (server time). | `citypass-backend/functions/src/vendors/verify-pass.ts`, `lib/types.ts` `ScanDoc` |
| Report action | **Exists.** `recordScanAction({ scanId, action: 'reported' })` works once per scan, only for the scanner's own scan, and only for the red statuses `not-registered`, `tampered`, `mismatch`, `revoked`, and `id-mismatch`. It sets `action`, `actionBy`, and `actionAt`. | `functions/src/scans/record-scan-action.ts` |
| Report photo capture and upload | **Exists (scan-report-photo, Amendment A1).** The Verifier keeps the last ID-card photo of a reportable check, shows "View captured photo", and sends it as base64 JPEG inside `recordScanAction` (long edge at most 1600 px, quality 0.7, at most 2 MB, magic bytes checked). The server writes it with the Admin SDK to `scan-reports/{scanId}/{requestId}.jpg` and sets `scans.reportPhotoPath`. "Retry report" and "Report without photo" fallbacks exist. | `citypass/src/screens/scanner/ScanResult/ResultActions/`, `ReportPhotoViewer/`, `src/services/firebase/report-jpeg.ts`, `src/utils/report-photo-store.ts` |
| "Fake ID" labels | **Exist** in the Verifier: `tampered` is "Fake ID" and `id-mismatch` is "Fake ID Card". | `citypass/src/utils/scan-status.ts` |
| Report note, location, investigation status | **Missing.** | n/a |
| Offline report queue | **Missing for reports.** The "Not sent yet" outbox exists only for sweeper check-ins: files on disk, a 24 h expiry, resend on foreground, and retry/fixable/final outcomes. | `citypass/src/hooks/use-check-in-outbox.tsx`, `src/utils/check-in-outbox.ts`, `src/services/check-in-outbox-files.ts` |
| Inspector's own history | Session-only and in memory, at most 50 entries, cleared on sign-out (`useScanHistory`). Not persisted. | `citypass/src/hooks/use-scan-history.tsx` |
| Firestore rules | `scans/{scanId}` allows no client access (read or write). | `citypass-backend/firestore.rules` |
| Storage rules | `scan-reports/**`: read requires the `admin` claim; no client can write. | `citypass-backend/storage.rules` |
| Portal screen listing scans or reports | **None.** No portal code touches `scans`, `report`, or `incident`. | grep of `citypass-portal/src` |
| Firestore indexes | Only `vendors(fullNameKey, associationCode)`. | `citypass-backend/firestore.indexes.json` |
| Server image tooling | `sharp` is already a dependency (used by `getPublicPass`: at most 480 px, upright, no metadata). | `functions/src/vendors/get-public-pass.ts` |
| Verifier location | `expo-location ~58.0.24` is installed and configured in `app.json`, used by the sweeper check-in only (`locationService`). `getCurrentPositionAsync` and `getLastKnownPositionAsync` exist in the installed `build/Location.d.ts`. | `citypass/src/services/location.ts` |

**Conclusion.** Photo capture and upload are done. This feature adds four things: (a) a way for officers to see the reports and photos (the gap scan-report-photo D1 left as "a later feature"), (b) an investigation status with officer notes, (c) note and location on the report, and (d) an offline queue for reports.

## Decisions (planner; the open questions below can override)

- **D1. Reportable statuses are unchanged:** exactly `not-registered`, `tampered`, `mismatch`, `revoked`, and `id-mismatch` (backend `ACTION_STATUSES.reported`). `valid` (inspected) and `expired` (renewal-flagged) are follow-ups, not reports, and are not in the log.
- **D2. Who sees the log:** holders of the **`officer`** role (Vendor Management; a Super Admin has it through role expansion). The route is in the `(vendors)` group, which is already guarded by `hasRole('officer')`. The server checks `requireStaff(['officer'])` on every new callable. Inspectors do not get the portal log. A plain `admin` without `officer` does not see it, because admins manage accounts, not cases. The Street Sweepers and CCTO modules are not touched and stay hidden (`MODULE_ENABLED`).
- **D3. Photos are never public and are never served by URL.** The portal gets a photo only through the `getScanReportPhoto` callable. The callable checks the role, reads the object with the Admin SDK, re-encodes it with `sharp` (upright, metadata stripped), and returns a `data:image/jpeg;base64,…` URI: a **thumb** (at most 240 px) or a **full** image (at most 1600 px). No `getDownloadURL` is used, because download tokens are bearer links that never expire. `storage.rules` for `scan-reports/**` stay as they are (no client writes; admin-claim read kept for the console and backups).
- **D4. Investigation workflow, minimal scope.** There are three states: **New**, **Under investigation**, and **Resolved**. Officers may add notes, with each note at most 1000 characters. Resolving requires a note. Reopening (Resolved to Under investigation) is allowed. Every change and note is an append-only entry in `scans/{scanId}/investigationNotes`, so there is an audit trail. **Not in scope:** assignment to a person, notifications, editing or deleting notes, linking a report to vendor revocation, and export. Reason: this is the smallest set that lets the office triage ("New" is the work queue), investigate, and close a case with a recorded reason. Each excluded item can be added later without changing the data model.
- **D5. List time = scan time.** The log groups and sorts by `scans.at`, the server time of the check, which is the moment of the incident. A report queued offline and sent later still files under the correct day. The detail view also shows "Reported at" (`actionAt`).
- **D6. Date grouping is in Asia/Manila:** "Today", "Yesterday", then "Mon, Dec 1, 2026", newest group first and newest item first within each group.
- **D7. Server range plus client filters.** `listScanReports({ from, to })` returns every report whose scan time is in a range of **at most 31 days**, newest first, capped at **500**, with `truncated: true` when the cap is hit. The filters "Reported by", "Result" (status), and "Investigation" (status) run on the client over that set. Report volume is small (a few per day), so this needs one composite index instead of one per filter combination.
- **D8. Verifier note:** optional, at most 500 characters, trimmed, plain text, entered on the result screen before Report.
- **D9. Verifier location:** optional and best effort. On Report, if foreground location permission is **already granted**, the app takes one fix (`getLastKnownPositionAsync` with `maxAge` 2 min, otherwise `getCurrentPositionAsync` with balanced accuracy and a 5 s timeout). It never blocks the report. If permission is undetermined, the app asks once with a short reason ("Add where this report was made"). A denial is remembered and the app does not ask again. Coordinates are rounded to 5 decimals (about 1 m) and sent with `accuracyM`. They are not written into the JPEG; the server strips metadata anyway.
- **D10. Verifier offline queue ("Not sent yet").** This follows the check-in outbox pattern but is a separate store, `report-outbox`. On Report, the app first prepares the JPEG (resized base64), then saves `{ scanId, uid, status, display label, note, location, createdAt, attempts, lastOutcome }` plus the photo file, then sends. Outcomes:
  - accepted, or `already-recorded` on a resend (the response was lost; same owner): the item is deleted.
  - network or `unavailable`: the item is kept as "Not sent yet". It is resent when the app returns to the foreground and from a "Send now" button.
  - `photo-rejected`: the item is kept, and its row offers "Send without photo".
  - `not-found` or `not-owner`: final. The item is deleted and a notice is shown.
  - `not-authorized`: the app signs out, and the items stay on disk, bound to their uid.

  Items expire after **24 h**, with a one-time notice. Items of another uid are purged on load. On sign-out the items are kept on disk but not shown (the same rule as check-ins). The photo stays on the phone only while the item is queued. This is a deliberate exception to scan-report-photo D3, needed so the report is not lost; see open question Q3.
- **D11. Backward compatibility.** `recordScanAction` keeps accepting the current request shape, so installed APKs keep working. New fields are optional. Reports written before this feature have no `investigation` field and show as **New**.

## Open questions (each has a default; implementation proceeds with the default)

1. **Q1. Who may view and investigate?** Default: every `officer` (D2). Alternative: officers who also hold `admin`. Changing this later only changes the server role check and the sidebar condition.
2. **Q2. Retention (RA 10173, Data Privacy Act).** The photo shows a vendor's card and possibly a face. Default for this feature: **no automatic deletion** of server data. The backend README documents the proposed policy: delete a report photo 180 days after its report is Resolved, and keep unresolved reports. A follow-up scheduled function implements it once the City's DPO confirms the period. Verifier-side retention is bounded by D10 (at most 24 h, deleted on success).
3. **Q3. Keeping the photo on the phone while a report is queued (D10)** relaxes scan-report-photo D3. Default: yes, at most 24 h, in the app cache only, never in the gallery, AsyncStorage, or logs. Alternative: queue reports without the photo, which loses the evidence.
4. **Q4. Location prompt.** Default: ask once on the first report (D9). Alternative: never ask, and use location only if the sweeper flow already granted it.
5. **Q5. Map link.** Default: the detail view shows the coordinates and accuracy, plus an "Open in Google Maps" link that leaves the portal only when clicked. Alternative: coordinates only.
6. **Q6. "Recent from the inspector" in the Verifier.** Default: the Verifier shows only its own queued (Not sent yet) reports and the existing session history. The portal log is the record. A persisted "My reports" list on the phone is a later feature.
7. **Q7. Valid and expired follow-ups ("inspected", "renewal-flagged") in the log?** Default: no. This log is for problems (D1). An inspection activity log can be a separate view.

## Architecture notes

- **Reuses:**
  - Backend: `callable()`, `requireStaff`, `loadOfficer`, `COLLECTIONS`, `isPlainObject`, `sharp` (as in `get-public-pass.ts`), `decodeReportPhoto`, and the `recordScanAction` transaction.
  - Portal: `PortalNavigator` (sidebar, nav sheet, TopBar breadcrumbs through `chromeFor`), `SidebarNav` `SubItem`, `workflow-group.ts`, `@packages/ui` (`Badge`, `Banner`, `Button`, `Card`, `DateField`, `Dialog`, `SegmentedControl`, `SelectField`, `TextField`, `Icon`, `IconButton`), `@packages/responsive` `useBreakpoint`, TanStack Query through `@packages/tanstack/query`, `callFunction` plus the `CallableContract` in `src/services/firebase/dto.ts`, `utils/dates.ts` (`formatManilaDateTime`), `expo-image` for data-URI images, and `ConfirmDialog`.
  - Verifier: `ResultActions`, `useReportPhoto`, `reportPhotos` store, `prepareReportJpeg`, `locationService`, the outbox pattern (`createCheckInOutbox`, `partitionOutbox`, `OutboxBanner`), and the `scan-status.ts` labels.
- **New:**
  - Backend: `functions/src/scans/{list-scan-reports.ts, get-scan-report.ts, get-scan-report-photo.ts, update-scan-report.ts, report-store.ts, report-input.ts}`.
  - Portal:
    - Routes: `src/app/(vendors)/vendors/reports/index.tsx` and `src/app/(vendors)/vendors/reports/[scanId].tsx`.
    - Screens: `src/screens/vendors/Reports/` (list) with `ReportFilters/`, `ReportGroup/`, `ReportRow/`, `ReportThumb/`, and `src/screens/vendors/ReportDetail/` with `ReportPhoto/`, `InvestigationPanel/`, `NoteHistory/`.
    - Services and utils: `src/services/reports.ts`, `src/services/reports.firebase.ts`, `src/hooks/use-reports.ts`, `src/utils/report-groups.ts`, `src/utils/report-labels.ts`.
  - Verifier: `src/utils/report-outbox.ts`, `src/services/report-outbox-files.ts` (+ `.web.ts`), `src/hooks/use-report-outbox.tsx`, `src/screens/scanner/ScanResult/ReportNote/`, `src/screens/scanner/ScanHistory/ReportOutboxBanner/`.

### Data model (Firestore, server-only)

`scans/{scanId}` gains these fields, written only by callables:

```ts
reportNote?: string;                               // ≤ 500, trimmed (D8)
reportLocation?: { lat: number; lng: number; accuracyM: number | null }; // D9
investigation?: {                                  // absent = 'new' (D11)
  status: 'new' | 'investigating' | 'resolved';
  updatedAt: Timestamp;
  updatedBy: string;                               // uid
};
```

`scans/{scanId}/investigationNotes/{autoId}` (new, append-only):

```ts
{ by: string; at: Timestamp; text: string; from: InvestigationStatus | null; to: InvestigationStatus | null }
```

Composite index: `scans (action ASC, at DESC)`.

### Callables (asia-southeast1, `callable()` wrapper)

| Name | Who | Request | Response |
|---|---|---|---|
| `recordScanAction` (extended) | officer, inspector (own scan) | `+ reportNote?: string`, `+ reportLocation?: { lat, lng, accuracyM }`. Both only with `action: 'reported'`, otherwise `invalid-argument`. lat must be in [-90, 90], lng in [-180, 180], and accuracyM in [0, 5000] or null. | unchanged (+ `note: true`, `location: true` flags) |
| `listScanReports` | officer | `{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }` (Manila dates, inclusive). `to - from` must be at most 30 days and `from <= to`, otherwise `invalid-argument`. | `{ reports: ScanReportSummaryDto[]; truncated: boolean }`, newest scan time first, at most 500 |
| `getScanReport` | officer | `{ scanId }` | `ScanReportDetailDto`. `not-found` if the scan is missing or not reported. |
| `getScanReportPhoto` | officer | `{ scanId, variant: 'thumb' \| 'full' }` | `{ photo: string \| null }` (data URI; null when the report has no photo) |
| `updateScanReport` | officer | `{ scanId, status?: InvestigationStatus, note?: string }`. At least one field. Resolving requires a note. A same-status call with no note is `invalid-argument`. | `ScanReportDetailDto` |

```ts
type ScanReportSummaryDto = {
  scanId: string; scannedAt: string; reportedAt: string;
  status: 'not-registered' | 'tampered' | 'mismatch' | 'revoked' | 'id-mismatch';
  checkedId: string | null;      // tokenId ?? printedId
  printedId: string | null;
  vendorName: string | null;     // from vendors/{tokenId} when it exists
  reporter: { uid: string; name: string };   // officers/{uid}.name, '' when unknown
  notePreview: string | null;    // first 140 chars
  hasPhoto: boolean; hasLocation: boolean;
  investigationStatus: 'new' | 'investigating' | 'resolved';
};
type ScanReportDetailDto = ScanReportSummaryDto & {
  method: 'qr' | 'manual'; note: string | null;
  location: { lat: number; lng: number; accuracyM: number | null } | null;
  fieldChecks: { field: string; status: 'match' | 'mismatch' | 'unread' }[] | null;
  vendor: { id: string; fullName: string; associationName: string; businessType: string; expiryDate: string; status: 'active' | 'revoked' } | null;
  investigation: { status: InvestigationStatus; updatedAt: string | null; updatedByName: string | null };
  notes: { at: string; byName: string; text: string; from: InvestigationStatus | null; to: InvestigationStatus | null }[]; // newest first, ≤ 100
};
```

- Joins use `getAll` on the distinct `officers/{uid}` and `vendors/{id}`, at most 500 each per list call. The responses never contain birth date, addresses, contact numbers, or emergency contacts.
- Every `getScanReportPhoto` call with `variant: 'full'` writes `logger.info("scan report photo viewed", { scanId, uid })` for the audit trail. The log never contains image data or coordinates.

## Affected areas

- **Screens:**
  - Portal: new **Reports** list (`/vendors/reports`) and **Report detail** (`/vendors/reports/[scanId]`).
  - Verifier: `ScanResultScreen` / `ResultActions` get a note field, location, and the queued state. `ScanHistoryScreen` gets the "Not sent yet" banner.
- **Components:**
  - Portal: `ReportFilters`, `ReportGroup`, `ReportRow`, `ReportThumb`, `ReportPhoto` (full viewer with zoom-to-fit and a "Download for case file" button, see step 9), `InvestigationPanel`, `NoteHistory`.
  - Verifier: `ReportNote`, `ReportOutboxBanner`.
- **Hooks / services / types:**
  - Portal: `reportService` (+ Firebase implementation and Jest fake), `use-reports.ts` (`useReportsQuery(range)`, `useReportQuery(id)`, `useReportPhoto(id, variant)`, `useUpdateReport()`), `utils/report-groups.ts`, `utils/report-labels.ts`, and `dto.ts` contract entries.
  - Verifier: `scans.ts` `RecordActionOptions` gets `photoBase64`, `note`, and `location`. Also `report-outbox` util, files, and hook; `locationService.currentFix()`; and `dto.ts`.
- **Navigation:**
  - Sidebar "Vendor Workflows" gets a third item, **"Inspection Reports"** (icon `report`), shown only to officers.
  - `isPassView` in `SidebarNav` must exclude `/vendors/reports*`.
  - `chromeFor` sets section "Inspection Reports" for `/vendors/reports*`.
  - The `(vendors)` guard is unchanged.
- **APIs:** see the callables table. `firestore.indexes.json`, `firestore.rules` (explicit deny for `investigationNotes`), and the backend README.

## Dependencies and risks

- **Packages:** none new in any project. `sharp` (backend), `expo-image` (portal), `expo-location`, `expo-image-manipulator`, and `expo-file-system` (Verifier) are already installed.
- **Native / dev build needed:** **no** for the portal and backend. The Verifier changes are JS-only (modules already in the APK), so they can ship by EAS Update if the channel is set up. Otherwise they need a new EAS preview APK. The developer must confirm that `expo-location` permission strings in `citypass/app.json` already cover this use. If a wording change is needed, it requires a new build.
- **Expo docs:** the planner session had no web access, so the versioned pages could not be fetched. The developer must check these:
  - Expo Router static vs dynamic route precedence (`vendors/reports.tsx` vs `vendors/[id].tsx`): https://docs.expo.dev/versions/v58.0.0/ and https://docs.expo.dev/router/basics/notation/
  - `useLocalSearchParams`: https://docs.expo.dev/router/reference/url-parameters/
  - `expo-image` with data URIs on web: https://docs.expo.dev/versions/v58.0.0/sdk/image/
  - `expo-location` `getLastKnownPositionAsync({ maxAge })`, `getCurrentPositionAsync({ accuracy })`, and timeout handling (no built-in timeout, so wrap in `Promise.race`): https://docs.expo.dev/versions/v58.0.0/sdk/location/

  The two location functions were confirmed in the installed `citypass/node_modules/expo-location/build/Location.d.ts`.
- **Risks:**
  - **Photo privacy.** Photos are reachable only through an officer-checked callable as data URIs. There are no bearer URLs, no client Storage reads from the portal, and no photo data in logs. Full-size views are audit-logged. The portal never caches photos in localStorage; TanStack Query keeps them in memory with `gcTime` 5 min. Tests use synthetic images.
  - **Route collision.** `/vendors/reports` must not resolve to the pass view `/vendors/[id]` with `id = "reports"`. The fix is static-route precedence, covered by a web router test (AC12). `isPassView` (`pathname.startsWith('/vendors/')`) would wrongly highlight "Profile & QR Pass View" and must be narrowed.
  - **Storage and egress cost.** About 300 KB per report photo. Thumbnails are generated on demand (about 10 KB each, one callable per visible row, `staleTime: Infinity`). For 500 rows this is a lot of calls. The mitigations: the list is virtualized with `FlatList` (`SectionList`) so only visible rows load thumbs, and the server reuses one `sharp` pipeline. If cost becomes a problem, the follow-up is to store a thumb at report time.
  - **Abuse.** Reports are tied to a real `verifyPass` scan (one report per scan, own scans only). Notes are length-capped and rendered as plain text, never HTML. Officer notes are length-capped. Status changes are audited. Spam by an inspector is visible in the log (filter by "Reported by").
  - **Range cap.** More than 500 reports in 31 days is unlikely. The `truncated` banner tells the officer to narrow the dates.
  - **Time zones.** Manila-day boundaries are computed on the server for `from`/`to` (`T00:00+08:00` to the next day `T00:00+08:00`) and on the client for grouping. A unit test covers a scan at 23:59 and 00:01 Manila time.
  - **Offline queue.** Photos stay on the phone up to 24 h (Q3). Double send is prevented: one in-flight send per scanId, and `already-recorded` on a resend counts as accepted. The scan itself needs a connection, because `verifyPass` is online, so a queue item always has a valid `scanId`.
  - **Location permission.** Denial or timeout never blocks a report (AC20).
  - **Legacy data.** Reports without `investigation`, note, location, or photo must render (AC6).
  - **Web (Verifier).** There is no camera photo or location on web. The note works. The outbox `.web.ts` keeps items in memory only.

## Implementation steps

Order: backend first (deployable alone and backward compatible), then the portal (the main ask), then the Verifier.

1. **Backend types, config, and input parsing.**
   - `lib/types.ts`: `InvestigationStatus`, the `ScanDoc` additions, `InvestigationNoteDoc`, `ScanReportSummaryDto`, `ScanReportDetailDto`.
   - `lib/config.ts`: `COLLECTIONS.investigationNotes = "investigationNotes"`, `REPORT_NOTE_MAX = 500`, `INVESTIGATION_NOTE_MAX = 1000`, `REPORT_LIST_MAX = 500`, `REPORT_RANGE_MAX_DAYS = 31`, `REPORT_THUMB_PX = 240`, `REPORT_FULL_PX = 1600`.
   - `scans/report-input.ts`: pure parsers for every new request.
   - Unit tests in `test/unit/scan-reports.test.ts`.
2. **Extend `recordScanAction`.** Optional `reportNote` and `reportLocation` (parsed in `parseRecordScanActionRequest`, only with `reported`). Write them, plus `investigation: { status: 'new', updatedAt: actionAt, updatedBy: uid }`, in the existing transaction. The existing photo behaviour is unchanged. Unit tests in `scanner.test.ts`; emulator tests in `callables.test.ts`.
3. **`listScanReports` and `getScanReport`.**
   - `scans/report-store.ts`: Manila range to Timestamps, the query `where('action','==','reported').where('at','>=',start).where('at','<',end).orderBy('at','desc').limit(501)`, the `getAll` joins, and the pure mappers `toSummaryDto` and `toDetailDto`.
   - Add the index to `firestore.indexes.json`.
   - Emulator tests: role checks (officer allowed; inspector, admin-only, sweeper, and anonymous denied), range validation, ordering, the truncation flag, legacy docs as `new`, and no private vendor fields.
4. **`getScanReportPhoto`.** Officer check, then the scan must be reported and have `reportPhotoPath`. Read with the Admin SDK, then `sharp(...).rotate().resize({ fit: 'inside', withoutEnlargement: true })` to the variant size, then JPEG with no metadata, returned as a data URI. Log full views. Emulator tests with a synthetic JPEG: the thumb is at most 240 px, the full image at most 1600 px, the output has no EXIF, a report without a photo returns `null`, and non-officers are denied.
5. **`updateScanReport`.** A transaction that validates the transition and requires a note to resolve, updates `investigation`, and appends to `investigationNotes`. Add the explicit `investigationNotes` deny to `firestore.rules`, plus rules tests. Export all new callables from `index.ts`. Update the README: callables, data model, photo access model, and the proposed retention policy (Q2).
6. **Portal service layer.**
   - `src/services/reports.ts`: types, `ReportError` codes `network | not-authorized | not-found | invalid`, and the messages.
   - `reports.firebase.ts` (maps DTOs; `callFunction`) and the `dto.ts` contract entries.
   - `instances.ts` and `index.ts` exports.
   - Jest fake `jest/fakes/reports.ts` with seed data covering every status, legacy, no photo, and no vendor.
   - Service tests.
7. **Portal pure utils.**
   - `utils/report-groups.ts`: `groupByManilaDay(reports, now)` returns `[{ key, title: 'Today' | 'Yesterday' | 'Mon, Dec 1, 2026', data }]`, newest first.
   - `presetRange('today' | '7d' | '30d', now)` and `validateRange(from, to)` (at most 31 days, from <= to, no future `to`).
   - `applyReportFilters(reports, { reporterUid, statuses, investigation })`.
   - `utils/report-labels.ts`: status labels that mirror the Verifier ("Not Found", "Fake ID", "Fake ID Card", "Mismatch", "Revoked"), each with a Badge variant and an icon, and the investigation labels "New", "Under investigation", "Resolved".
   - Unit tests.
8. **Portal list screen `/vendors/reports`.**
   - Route files (static `reports/index.tsx`), `use-reports.ts` hooks (officer-gated `enabled`, `refetchInterval` 60 s).
   - `screens/vendors/Reports/`:
     - The header shows the count summary ("12 reports · 5 new").
     - `ReportFilters`: a range `SegmentedControl` (Today / Last 7 days (default) / Last 30 days / Custom, where Custom shows two `DateField`s), a "Reported by" `SelectField` built from the loaded reporters, a "Result" `SelectField`, an "Investigation" `SelectField`, and Refresh.
     - A `SectionList` of `ReportGroup` headers and `ReportRow`s. Each row shows the time (hh:mm), the status `Badge` with an icon, the vendor name or "Unknown vendor · <checkedId>" or "Fake QR code", "Reported by <name>", the note preview, a 56 px `ReportThumb` (lazy; an initials or "No photo" placeholder), and the investigation `Badge`.
   - States:
     - Loading: skeleton rows with "Loading reports…" announced.
     - Empty range: "No reports in this period."
     - Empty after filters: "No reports match these filters." with a "Clear filters" button.
     - Error: a `Banner` with Retry.
     - Truncated: a `Banner` that reads "Showing the 500 most recent reports in this range. Narrow the dates to see older ones."
   - Responsive:
     - 375 px: one column; the filters wrap under a "Filters (n)" toggle; rows stack the thumbnail to the left of a two-line text block; touch targets at least 44 px.
     - 1024 px and wider: filters in one row, rows as a wide table-like layout (time | result | vendor | reported by | note | photo | status).
   - Rows are links (`router.push({ pathname: '/vendors/reports/[scanId]', params: { scanId } })`), keyboard-focusable, with labels like "Fake ID, Juan Test, 10:42, reported by Ana Test, New".
9. **Portal detail screen `/vendors/reports/[scanId]`.**
   - Content:
     - Back link "All reports".
     - A summary card: result (title, icon, tone), scanned at and reported at (Manila), checked ID and printed ID, method, the `fieldChecks` list (match/mismatch/unread with text, not colour only), vendor (name, association, business type, expiry, pass status, and a link "Open vendor pass" to `/vendors/[id]` when the vendor exists), reporter name, the inspector's note, and the location (coordinates ± accuracy, plus the Q5 link).
   - `ReportPhoto`: the full photo (`expo-image`, `contentFit="contain"`, max height 70vh on wide screens and full width on narrow ones), loading and error states ("The photo could not be loaded." + Retry), and "No photo was sent with this report." when none. "Download for case file" (web only) saves the data URI as `report-<scanId>.jpg`.
   - `InvestigationPanel`: the current status Badge, then a `SegmentedControl` or buttons with the allowed transitions, a note `TextField` (counter n/1000), and Save. Resolve is disabled until a note is entered, with helper text explaining why. Save shows a loading label and errors in an alert `Banner`; a success re-renders the history.
   - `NoteHistory`: newest first ("Ana Test · Dec 8, 10:50 · New → Under investigation", then the text).
   - Not-found or legacy state: "This report is no longer available." with a back link.
   - Unknown `scanId` format: the same not-found state, with no callable sent.
   - Responsive: at 1024 px and wider, two columns (photo left, details and investigation right); at 375 px, one column in the order photo, summary, investigation, history.
10. **Portal navigation.**
    - `SidebarNav`: a third Vendor Workflows item "Inspection Reports" (active on `/vendors/reports*`), with an optional count Badge of "New" reports in the current default range. The count Badge is omitted if it would need an extra call; it is not required by the ACs.
    - Narrow `isPassView` to exclude `/vendors/reports`.
    - `chromeFor` section "Inspection Reports".
    - `document-title` gets the new titles.
    - Navigation tests, including that `hidden-modules`, `role-routing`, and `workflow-group` still pass.
11. **Verifier service changes.**
    - `scans.ts` `RecordActionOptions` gets `photoBase64?: string`, `note?: string`, and `location?: ReportLocation`.
    - `scans.firebase.ts` sends `reportNote` and `reportLocation`. `photoBase64` is sent as is; `photoUri` still means "prepare first".
    - `dto.ts`.
    - `locationService.currentFix(timeoutMs)` (+ web stub returning null): it never throws and returns `ReportLocation | null`.
    - Jest fakes and service tests.
12. **Verifier report outbox.** `utils/report-outbox.ts` (parse, serialize, partition, 24 h expiry, pure and tested), `services/report-outbox-files.ts` (+ `.web.ts`, in memory), and `hooks/use-report-outbox.tsx` (provider in the scanner layout; outcome classification per D10; resend on foreground, gated to staff who can scan). Unit and hook tests, including the restart test (items survive a remount and are purged for another uid).
13. **Verifier result screen.**
    - `ReportNote`: an optional multiline field, "Add a note for the investigation (optional)", with a 500-character counter, shown only for reportable, unrecorded results.
    - `ResultActions` Report flow:
      1. Prepare the photo (if kept).
      2. Get the location (D9).
      3. Add the item to the outbox.
      4. Send.
      5. On accepted, show "Reported · 10:42 · with photo" and consume the kept photo.
      6. On retry, show the state "Not sent yet. It will be sent when you are back online." with "Send now". The Report button is not shown again.
      7. On `photo-rejected`, show "Send without photo".
    - Update the privacy helper: "The photo, your note and your location are sent to Cebu City for investigation."
    - `ScanHistoryScreen`: `ReportOutboxBanner` ("2 reports not sent yet" · Send now) and the expiry and rejection notices.
    - Tests.
14. **Docs and gates.** Add a pointer from `citypass/docs/features/scan-report-photo/feature-plan.md` to this plan. Run every command in AC24. Deploy per the Rollout section.

## Acceptance criteria

### Backend

- **AC1 (report fields).** Given an inspector's own `not-registered` scan, when `recordScanAction` is called with `action: 'reported'`, `reportNote: "  Seen at stall 4  "`, and `reportLocation: { lat: 10.29361, lng: 123.90245, accuracyM: 12 }`, then the scan doc has `reportNote: "Seen at stall 4"`, `reportLocation` equal to the input, and `investigation.status: 'new'`. Each of the following gives `invalid-argument` and writes nothing:
  - a note longer than 500 characters;
  - a note or location with `action: 'inspected'`;
  - lat 91;
  - accuracyM -1.

  A request without these fields behaves exactly as before (existing emulator tests pass unchanged).
- **AC2 (list access).** `listScanReports` succeeds for an officer and an expanded Super Admin. It gives `permission-denied` or `unauthenticated` for an inspector-only account, an admin-only account, a streetSweeper-only account, a deactivated officer, and an anonymous caller.
- **AC3 (list content and order).** Given reports scanned at Manila times Dec 8 09:00, Dec 7 23:59, and Dec 8 00:01, plus an `inspected` scan and an unreported red scan, when an officer lists from Dec 7 to Dec 8, then exactly the 3 reports are returned, ordered Dec 8 09:00, Dec 8 00:01, Dec 7 23:59. Each has `reporter.name` from `officers/{uid}`, a `vendorName` when `vendors/{tokenId}` exists (otherwise null), and `investigationStatus: 'new'` for a legacy doc without `investigation`.
- **AC4 (list limits).** A range longer than 31 days, `from > to`, or a malformed date gives `invalid-argument`. With 501 reports in range, 500 are returned with `truncated: true`.
- **AC5 (no private data).** No list or detail response contains `birthDate`, `businessAddress`, `residentialAddress`, `contactNumber`, `emergencyContact*`, `qrToken`, `reportPhotoPath`, or photo bytes. This is checked by a test that serializes the responses and asserts the keys are absent.
- **AC6 (detail and legacy).** `getScanReport` returns the note, location, field checks, vendor summary, investigation, and notes, newest first. For a report written before this feature (no note, location, photo, or investigation), it returns `note: null`, `location: null`, `hasPhoto: false`, and `investigation.status: 'new'`. A scan that is missing or not reported gives `not-found`.
- **AC7 (photo access).** For a report with a photo, `getScanReportPhoto` as an officer returns a `data:image/jpeg;base64,` URI. The decoded image is at most 240 px on its long edge (thumb) or at most 1600 px (full), and has no EXIF/XMP metadata. For a report without a photo it returns `{ photo: null }`. It gives a denial for inspector, admin-only, and anonymous callers. A full view writes one log entry containing only `scanId` and `uid`. `storage.rules` still deny every client write to `scan-reports/**`, and the existing rules tests pass.
- **AC8 (investigation transitions).** `updateScanReport` allows these transitions, each of which appends one `investigationNotes` doc with `from`, `to`, `by`, and `at`, and updates `investigation`:
  - new → investigating;
  - new → resolved (note required);
  - investigating → resolved (note required);
  - resolved → investigating.

  These are rejected with `invalid-argument` and write nothing:
  - resolving without a note;
  - a note longer than 1000 characters;
  - an unknown status;
  - a same-status call with no note.

  A same-status call with a note appends a note-only entry (`from` and `to` null). Non-officers are denied. `investigationNotes` cannot be read or written by any client (rules test).

### Portal (web-first, Jest/RNTL and web router tests)

- **AC9 (navigation and visibility).** Given an officer, the sidebar (at 1024 px and wider) and the nav sheet (at 375 px) show "Inspection Reports" under Vendor Workflows, and selecting it opens `/vendors/reports` with breadcrumb section "Inspection Reports". Given an inspector-only, admin-only, or streetSweeper-only user, the item is absent and a direct visit to `/vendors/reports` or `/vendors/reports/<id>` redirects as the `(vendors)` guard does today. The Street Sweepers and CCTO modules remain hidden (the `hidden-modules` test passes).
- **AC10 (grouping).** Given seeded reports on today, yesterday, and Dec 1 2026 (Manila), the list shows the section headers "Today", "Yesterday", and "Tue, Dec 1, 2026" in that order. Within each section the rows are newest first by scan time.
- **AC11 (row content).** Each row shows:
  - the scan time;
  - the result label with an icon (not colour only);
  - the vendor name, or "Unknown vendor · <checkedId>", or "Fake QR code" when there is no ID;
  - "Reported by <name>";
  - the note preview, when there is one;
  - a thumbnail, or a "No photo" placeholder;
  - the investigation status Badge.

  The row's accessibility label contains the result, vendor, time, reporter, and status. Activating the row navigates to `/vendors/reports/<scanId>`.
- **AC12 (routing).** Visiting `/vendors/reports` renders the Reports screen, not the vendor pass screen with `id = "reports"`, and "Profile & QR Pass View" is not marked current. `/vendors/CEB-VND-2026-0001` still renders the pass view (router test).
- **AC13 (filters).** The default range is the last 7 days. Choosing "Today" or "Last 30 days" refetches with the matching `from`/`to`. Custom dates more than 31 days apart, or with `from` after `to`, show an inline error and send no request. "Reported by", "Result", and "Investigation" filter the loaded rows without a new request. "Clear filters" restores every row.
- **AC14 (states).**
  - Loading shows the busy state.
  - An empty range shows "No reports in this period."
  - No filter matches shows "No reports match these filters." with "Clear filters".
  - A service error shows an alert Banner with Retry, and Retry refetches.
  - `truncated: true` shows the truncation Banner.
- **AC15 (detail).** Given a report with a photo, note, location, and field checks, the detail screen shows the full photo (`accessibilityRole="image"`, label "Captured photo of the ID card. Result: <title>"), the result, both timestamps in Manila time, the checked and printed IDs, the field checks as text, the vendor summary with an "Open vendor pass" link, the reporter, the note, and the coordinates with accuracy. Given a report without a photo, it shows "No photo was sent with this report." A photo load failure shows "The photo could not be loaded." with Retry. An unknown or non-report `scanId` shows "This report is no longer available."
- **AC16 (investigation UI).** On a New report, "Mark under investigation" with an optional note saves, and the Badge and history update. "Resolve" is disabled until a note is typed, then saves. "Reopen" is shown only for Resolved reports. A save error shows an alert Banner and keeps the typed note. Double-clicking Save sends one request.
- **AC17 (responsive and accessibility).** At 375 px wide, the list and detail have no horizontal scroll, the filters collapse behind "Filters", and every interactive element is at least 44×44 px. At 1280 px, the detail is two columns. All colours come from theme tokens, and both light and dark render (Jest renders both schemes). Focus order on web follows the visual order.
- **AC18 (photo privacy in the portal).** No portal code calls `getDownloadURL`, `getBlob`, or any Storage read for `scan-reports` (grep check). Photo data URIs are not written to localStorage or sessionStorage (test with a spy). The photo query `gcTime` is at most 5 minutes.

### Verifier (Jest/RNTL only)

- **AC19 (note).** On a reportable, unrecorded result, the note field is shown, with a counter and a 500-character limit. Report sends the trimmed note as `reportNote`. A blank note is not sent. Valid, expired, and recorded results show no note field.
- **AC20 (location).**
  - With permission granted and a fix available, Report sends `reportLocation` rounded to 5 decimals.
  - With permission denied, no fix within 5 s, or web, Report sends no location, and the report is not delayed by more than the timeout.
  - With permission undetermined, the app asks exactly once per install; a denial is not asked again.
  - No coordinates appear in logs.
- **AC21 (offline queue).**
  - **Network failure:** given the report send fails with a network error, the result screen shows "Not sent yet…" with "Send now", the Report button is gone, and the item and photo exist in the outbox.
  - **Foreground resend:** on app foreground with a working fake, the item is sent once and removed, the kept photo is deleted, and the history shows "Reported · <time> · with photo".
  - **Lost response:** a resend that gets `already-recorded` is treated as sent.
  - **Rejected photo:** `photo-rejected` offers "Send without photo".
  - **Final rejection:** `not-found` deletes the item and shows a notice.
  - **Expiry:** items older than 24 h are deleted on load, with a one-time notice.
  - **Other user's items:** items of another uid are purged on load.
  - **Restart:** remounting the provider (simulated restart) keeps unexpired items.
- **AC22 (no regression).** All existing `ResultActions`, `ReportPhotoViewer`, `ScanResultScreen`, `ScannerScreen`, and check-in outbox tests pass. A report with no note, location, or photo still sends `{ scanId, action: 'reported' }` only.
- **AC23 (privacy).** No upload happens without an explicit Report or "Send now" tap. Queued photos live only in the app cache directory (`report-outbox/`), never in AsyncStorage or the gallery. They are deleted on success, on final rejection, and on expiry.

### Gates

- **AC24.** These commands all pass:
  - `citypass-backend/functions/`: `npm run lint`, `npm run build`, `npm test`, `npm run test:emulator`.
  - `citypass-portal/`: `npx tsc --noEmit`, `npx expo lint`, `npx jest`, `npx expo export -p web`.
  - `citypass/`: `npx tsc --noEmit`, `npx expo lint`, `npx jest`.

  `npx expo install --check` reports no mismatches in either app.

## Test plan

- **Backend:**
  - Unit tests (vitest) for the parsers, Manila range math, transitions, and DTO mappers.
  - Emulator tests (`test:emulator`: auth, firestore, storage, functions) for every callable, using synthetic JPEGs made with `sharp` in the test helpers.
  - Rules tests for `investigationNotes` and the unchanged `scan-reports`.
- **Portal:**
  - Jest/RNTL screen tests with the `reports` fake: grouping, filters, states, detail, investigation, both themes.
  - Web router tests (`*.router.test.tsx`) for route precedence and guards.
  - Width tests at 375 and 1280 using the existing `useBreakpoint` mock pattern.
  - Manual web check by the UI QA agent against the emulators (`npm run serve`, plus the portal pointed at the emulators): seed reports with `recordScanAction`, then view them at 375 px and at desktop width.
- **Verifier:**
  - Jest/RNTL with fakes for `scanService`, `locationService`, and `report-outbox-files`.
  - An `AppState` foreground simulation for the resend.
  - No simulator. Field verification is later, by the user, on an EAS preview/update.

## Rollout

1. Backend: `npm run deploy:staging` from `citypass-backend/functions/` (functions, rules, indexes, storage). Wait for the `scans (action, at)` index to finish building in the console before using the list.
2. Portal: deploy to staging hosting and check against `citypass-staging` with a staging officer account and reports filed from a staging Verifier build.
3. Verifier: an EAS Update (or preview APK) on the staging channel. Field-test the note, location, and offline queue (airplane mode after the scan).
4. Production, after the staging sign-off: `npm run deploy:prod`, then the portal production deploy, then the Verifier production update or build. The backend must deploy first: older Verifier builds keep working, and new builds need the extended `recordScanAction`.
5. Rollback: the portal screens can be hidden by removing the sidebar item. The new callables are additive. The `recordScanAction` additions are optional fields.

## Expected changed files

**Backend (`citypass-backend/`)**
- `firestore.indexes.json`, `firestore.rules`, `README.md`
- `functions/src/index.ts`
- `functions/src/lib/config.ts`, `functions/src/lib/types.ts`
- `functions/src/scans/record-scan-action.ts`
- `functions/src/scans/report-input.ts` (new), `report-store.ts` (new), `list-scan-reports.ts` (new), `get-scan-report.ts` (new), `get-scan-report-photo.ts` (new), `update-scan-report.ts` (new)
- `functions/test/unit/scanner.test.ts`, `functions/test/unit/scan-reports.test.ts` (new)
- `functions/test/emulator/callables.test.ts`, `functions/test/emulator/scan-reports.test.ts` (new), `functions/test/emulator/rules.test.ts`, `functions/test/emulator/helpers.ts`

**Portal (`citypass-portal/`)**
- `src/app/(vendors)/vendors/reports/index.tsx` (new), `src/app/(vendors)/vendors/reports/[scanId].tsx` (new)
- `src/screens/vendors/Reports/{index.ts,styles.ts,ReportsScreen.tsx}` (new), with sub-folders `ReportFilters/`, `ReportGroup/`, `ReportRow/`, `ReportThumb/` (each with `index.ts`, `styles.ts`, and the component), and `__tests__/` (new)
- `src/screens/vendors/ReportDetail/{index.ts,styles.ts,ReportDetailScreen.tsx}` (new), with sub-folders `ReportPhoto/`, `InvestigationPanel/`, `NoteHistory/`, and `__tests__/` (new)
- `src/services/reports.ts` (new), `src/services/reports.firebase.ts` (new), `src/services/instances.ts`, `src/services/index.ts`, `src/services/firebase/dto.ts`, `src/services/__tests__/reports.firebase.test.ts` (new)
- `src/hooks/use-reports.ts` (new), `src/hooks/__tests__/use-reports.test.tsx` (new)
- `src/utils/report-groups.ts` (new), `src/utils/report-labels.ts` (new), `src/utils/__tests__/report-groups.test.ts` (new), `src/utils/__tests__/report-labels.test.ts` (new)
- `src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx`, `src/navigations/PortalNavigator/SidebarNav/workflow-group.ts` (only if needed), `src/navigations/PortalNavigator/PortalNavigator.tsx` (`chromeFor`)
- `src/navigations/__tests__/reports-routing.test.tsx` (new), `src/navigations/__tests__/document-title.test.tsx`, `src/navigations/PortalNavigator/SidebarNav/__tests__/workflow-group.test.ts`
- `jest/fakes/reports.ts` (new) and the fake registration file
- `packages/ui/src/Icon/icons.ts` (only if the `report` / `photo` icons are missing)
- `docs/features/inspector-reports-log/feature-plan.md` (this file)

**Verifier (`citypass/`)**
- `src/services/scans.ts`, `src/services/scans.firebase.ts`, `src/services/firebase/dto.ts`, `src/services/location.ts`, `src/services/location.web.ts`, `src/services/index.ts`, `src/services/instances.ts`
- `src/services/report-outbox-files.ts` (new), `src/services/report-outbox-files.web.ts` (new)
- `src/utils/report-outbox.ts` (new), `src/hooks/use-report-outbox.tsx` (new)
- `src/app/(app)/(scanner)/_layout.tsx` (provider)
- `src/screens/scanner/ScanResult/ResultActions/ResultActions.tsx` (+ `styles.ts`), `src/screens/scanner/ScanResult/ScanResultScreen.tsx`
- `src/screens/scanner/ScanResult/ReportNote/{index.ts,styles.ts,ReportNote.tsx}` (new)
- `src/screens/scanner/ScanHistory/ScanHistoryScreen.tsx`, `src/screens/scanner/ScanHistory/ReportOutboxBanner/{index.ts,styles.ts,ReportOutboxBanner.tsx}` (new)
- Tests: `src/utils/__tests__/report-outbox.test.ts` (new), `src/hooks/__tests__/use-report-outbox.test.tsx` (new), `src/screens/scanner/ScanResult/ResultActions/__tests__/ResultActions.test.tsx`, `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx`, `src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx`, `src/services/__tests__/scans.firebase.test.ts`
- `jest/fakes/scans.ts`, `jest/fakes/report-outbox-files.ts` (new), `jest/fakes/location.ts` (or the existing location fake), `jest.setup.tsx`
- `docs/features/scan-report-photo/feature-plan.md` (Related pointer)

**Not changed:** `storage.rules` (the `scan-reports/**` access stays: no client writes, admin read), `verifyPass`, `lookupPass`, `getPublicPass`, the sweeper callables and screens, the CCTO module, `src/constants/modules.ts`, `android/` and `ios/`, and the app and package versions in `package.json` (no new dependencies).
