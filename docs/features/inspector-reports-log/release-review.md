# Release review: inspector-reports-log

_Saved by the orchestrating session from the release reviewer's returned report (the reviewer runs read-only). Gate logs: `/private/tmp/claude-502/s/300695753205/scratchpad/rr/`. Date: 2026-12-08._

**Verdict: RELEASE READY.**

## Gates (run by the reviewer this cycle, one at a time)
| Project | Command | Exit | Result |
|---|---|---|---|
| Backend | `npm run lint` | 0 | |
| Backend | `npm run build` | 0 | |
| Backend | `npm test` | 0 | 25 files, 535 tests |
| Backend | `npm run test:emulator` | 0 | 31 files, 763 tests (isolated ports, `demo-citypass`) |
| Portal | `npx jest --ci --selectProjects native` | 0 | 97 suites, 1167 tests |
| Portal | `npx jest --ci --selectProjects web-router` | 0 | 8 suites, 19 tests |
| Portal | `npx tsc --noEmit`, `npx expo lint` | 0, 0 | |
| Portal | `npx expo export -p web` (to the scratchpad) | 0 | `dist/` untouched |
| Verifier | `npx jest --ci` | 0 | 69 suites, 907 tests, first run |
| Verifier | `npx tsc --noEmit`, `npx expo lint` | 0, 0 | |
| Both apps | `npx expo install --check` | 1 | Pre-existing SDK 58 patch drift (`package.json` files last changed Dec 7, before the plan); not caused by this feature |

## Checklist
Tests, typecheck, lint: PASS. Acceptance review cycle 2: PASS. UI test cycle 2: PASS. Defects 1–9 fixed with regression tests. AC1–AC24 MET (AC24's `install --check` clause excepted, pre-existing). Clean diff: no debug logging, focused/skipped tests, TODOs or secrets. Feature docs present.

## Firestore index
`scans` (collection): `action ASC, at DESC`, matching the list query in `functions/src/scans/report-store.ts:140-145`. Wait for it to finish building before using the list.

## Backward compatibility
Old Verifier builds still send `{scanId, action}` or `{scanId, action, reportPhoto}` and work unchanged. Old scan docs without `investigation` read as `new`. Deploy the backend before any new Verifier build.

## Open defects (non-blocking, follow-up)
1. **C2-1 [minor]** `ScanResultScreen.test.tsx` can fail under heavy CPU load (test only).
2. **C2-2 [nit]** `citypass/src/utils/report-outbox.ts:178-194`: list photos before items in `load()`. Ships only with the Verifier APK.

## Non-blocking notes
1. `expo install --check` drift is pre-existing; needs the user's decision or a separate `npx expo install --fix` change.
2. Rebuild `dist/` from a fresh export before any hosting deploy (the deploy scripts do this).
3. `deploy:prod` deploys every function, rules, indexes and storage rules.
4. AC7 audit log, AC1/AC8 rejections and AC2 denials are covered by backend tests, not the browser. Verifier AC19–AC23 are Jest only; field checks belong on an EAS preview build.
5. Sidebar items without `href` still can't be activated by keyboard (pre-existing, out of scope).

## Scope of this release
Backend functions `recordScanAction`, `listScanReports`, `getScanReport`, `getScanReportPhoto`, `updateScanReport`; Firestore rules; the `scans (action ASC, at DESC)` index; portal web to Firebase Hosting and EAS Hosting. Verifier changes need a new APK later.
