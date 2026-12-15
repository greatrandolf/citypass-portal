# Off-site vending report: test report

Date: 2026-12-14. All data is synthetic (emulators / Jest fakes).

## Automated checks (this cycle)

| Project | Tests | Typecheck | Lint |
|---|---|---|---|
| citypass-backend/functions | 690/690 pass, build OK | OK | OK |
| citypass (inspector app) | 932/932 pass | OK | OK |
| citypass-portal | 1367/1367 pass | OK | OK |

## Coverage by acceptance criterion

- Backend: `off-site.test.ts` covers the distance rule (300 m limit, GPS accuracy credited), only valid/expired passes, no pin → no check, no location → no check, and the scan logged as a `reported` scan with `offSite` and a new investigation.
- App: `scans.firebase.test.ts` (scanLocation sent only when known; offSite mapped and counted as already reported), `location-report-fix.test.ts` (scanFix never prompts, times out, never throws), `ScanResultScreen.test.tsx` (warning banner, follow-up shown as "Off-site report logged"), `report-note-queue.test.tsx` (a check never prompts for location).
- Portal: `report-labels.test.ts` (Off-site label/title/icon/badge, m/km text), `ReportDetailScreen.test.tsx` (distance, limit, pinned location link), filter option via `REPORT_STATUSES`.

## Not yet verified

- On-device check on a real phone with real GPS (debug build running against local emulators).
- Not deployed to staging or prod; the inspector app needs a new Android build for the feature.
