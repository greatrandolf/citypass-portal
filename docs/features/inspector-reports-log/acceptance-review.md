# Acceptance review: inspector-reports-log

## Cycle 1: FAIL

_This file was saved by the orchestrating session from the acceptance reviewer's returned report, because the reviewer runs read-only._

**AC11 is NOT MET.** Web keyboard activation is broken. There is also a major defect in the Verifier offline queue. Every listed gate passes, and there are no critical security findings.

### Gates (run this cycle, one at a time)
| Project | Command | Result |
|---|---|---|
| Backend | `npm run lint` | exit 0 (tsc only) |
| Backend | `npm run build` | exit 0 |
| Backend | `npm test` | exit 0: 25 files, 529 tests |
| Backend | `npm run test:emulator` | exit 0: 31 files, 757 tests (isolated ports, `demo-citypass`) |
| Portal | `npx jest --ci --selectProjects native` | exit 0: 97 suites, 1157 tests |
| Portal | `npx jest --ci --selectProjects web-router` | exit 0: 7 suites, 15 tests |
| Portal | `npx tsc --noEmit`, `npx expo lint` | exit 0, exit 0 |
| Verifier | `npx jest --ci` | exit 0: 68 suites, 894 tests |
| Verifier | `npx tsc --noEmit`, `npx expo lint` | exit 0, exit 0 |
| Both apps (extra) | `npx expo install --check` | exit 1: pre-existing patch drift, not caused by this feature |
| Portal | `npx expo export -p web` | not run (it overwrites `dist/`) |

### Criteria
- **MET:** AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC10, AC12, AC13, AC14, AC15, AC16, AC18, AC19, AC22.
- **MET with defects:** AC17 (defects 1, 9), AC20 (defect 7), AC21 (defects 3, 4, 5), AC23 (defects 3, 5).
- **AC24:** met for the gate list (see defect 10).
- **AC11 NOT MET:** defect 1.

**Cross-user leakage and backward compatibility:** checked.
- The outbox provider unmounts on sign-out.
- Items belonging to another user are deleted on sign-in.
- The portal clears its query cache on sign-out.
- Old Verifier builds and old scan documents work.
- The remaining race is defect 4.

### Defects
1. **[major]** Web keyboard activation is broken on `role="link"` Pressables without `href`.
   - Where: `ReportRow.tsx:42-46`; `ReportDetailScreen.tsx:92-100` (All reports), `:198-207` (Open vendor pass), `:221-230` (Open in Google Maps); the SubItem in `SidebarNav.tsx:200`.
   - Cause: react-native-web skips `onPress` on keyup for links.
   - Fix: real anchors through expo-router `Link`/`href` (maps: an external anchor with `target=_blank rel=noopener noreferrer`). Add a web-router test that presses Enter.
2. **[major]** A "fixable" queued report can't be acted on after a restart or re-sign-in.
   - Where: `ReportOutboxBanner.tsx:13,34`; `use-report-outbox.tsx:308-313`.
   - Cause: "Send without photo" exists only on the result screen, which needs the session history.
   - Fix: list the queued items in the banner with per-item "Send without photo" and "Send now". Add a test that remounts with an empty history.
3. **[minor]** The 24 h expiry runs only on load (`use-report-outbox.tsx:150-171, 308-322`).
   - Fix: partition against the current time before `retryAll` and on AppState `active`.
4. **[minor]** Sends continue after sign-out or unmount, and `send` doesn't check the owner (`use-report-outbox.tsx:280-295, 308-313`).
   - Fix: stop when not alive or the uid changed; refuse items whose `ownerUid` differs; skip the extra `signOut` when already signed out.
5. **[minor]** Orphaned `.jpg` files are never swept (`report-outbox-files.ts:39-47, 58-62`).
   - Fix: delete any `.jpg` without a valid `.json`, or older than 24 h, on load.
6. **[minor]** A not-found report is fetched twice (`use-reports.ts:47-55`).
   - Fix: no retry for `not-found`, `not-authorized` and `invalid` (detail and photo).
7. **[minor]** The D9 location rationale is missing (`location.ts:67-73`), and the iOS `locationWhenInUsePermission` string mentions only street sweeping (`app.json:58`).
8. **[minor]** A failed thumbnail looks like a placeholder (`ReportThumb.tsx:33-39`).
   - Fix: show distinct "Photo unavailable" text, and add it to the row label.
9. **[nit]** The table header is clipped by the negative margin at `Reports/styles.ts:20`.
10. **[nit, process]** `expo install --check` drift is pre-existing (waived by the orchestrator). `expo export -p web` is to be run before the release review.

### Scope
Feature files match the plan, with reasonable additions. `storage.rules` is unchanged. Uncommitted changes from other features (ccfava logo, admin activation, staging env) are excluded.

## Cycle 2: PASS

_Saved by the orchestrating session from the acceptance reviewer's returned report (the reviewer runs read-only). Gate logs: `/private/tmp/claude-502/s/300695753205/scratchpad/ar2/`._

**PASS.** All 24 acceptance criteria are MET. Cycle-1 defects 1–9 are fixed in code, and each has a regression test that passed this cycle. No critical or major defect is open.

### Gates (run this cycle, one at a time)
| Project | Command | Result |
|---|---|---|
| Backend | `npm run lint` | exit 0 |
| Backend | `npm run build` | exit 0 |
| Backend | `npm test` | exit 0: 25 files, 535 tests (includes the separate `printed-card` 60% name-rule change) |
| Backend | `npm run test:emulator` | exit 0: 31 files, 763 tests (isolated ports, `demo-citypass`) |
| Portal | `npx jest --ci --selectProjects native` | exit 0: 97 suites, 1167 tests |
| Portal | `npx jest --ci --selectProjects web-router` | exit 0: 8 suites, 19 tests |
| Portal | `npx tsc --noEmit`, `npx expo lint` | exit 0, exit 0 |
| Portal | `npx expo export -p web` (to the scratchpad) | exit 0; `dist/` unchanged |
| Verifier | `npx jest --ci` | 1st run exit 1 (`ScanResultScreen.test.tsx` 38/39 failed at load average ~12, defect C2-1); suite alone 39/39; full re-run exit 0, 69 suites, 907 tests |
| Verifier | `npx tsc --noEmit`, `npx expo lint` | exit 0, exit 0 |

### Cycle-1 defects
1–9 all FIXED, each with a regression test that passed this cycle (keyboard links web-router test; outbox per-item action, expiry while running, send stops with the session, orphan photo sweep; no retry on not-found; location rationale; failed thumbnail label; header overlap).

### Criteria
AC1–AC24 all MET. Items the cycle-2 UI run could not cover were checked against code and tests: AC1/AC8 rejections (emulator tests), AC2 admin-only and deactivated-officer denials (emulator tests), AC7 audit log (`logView` unit test, `get-scan-report-photo.ts:93`), AC18 (grep and the `gcTime` ≤ 5 min test), AC19–AC23 (Verifier Jest), AC24 (gates above).

### Security
- `scans/{scanId}` and its `investigationNotes` deny every client read and write (`firestore.rules:76-84`), covered by rules tests, including collection-group queries.
- Photos are reachable only through `getScanReportPhoto`, which checks the role and the path, re-encodes with no metadata and returns a data URI.
- All four new callables call `requireStaff(['officer'])` first.
- No cross-user leakage in the outbox or the portal cache.
- Accepted by plan D3: `storage.rules` still lets the `admin` claim read `scan-reports/**`.

### New defects (none critical or major)
1. **C2-1 [minor]** `citypass/src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx`: fragile under CPU load. Fix: raise the suite timeout and always unmount the router after each test.
2. **C2-2 [nit]** `citypass/src/utils/report-outbox.ts:180-194`: `load()` lists items before photos, so a photo written between the two reads could be swept as an orphan. Fix: list photos first.
