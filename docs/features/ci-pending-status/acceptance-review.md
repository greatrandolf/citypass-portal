PASS

# Acceptance review: ci-pending-status ("Pending CI" until verified on site)

Reviewer: Acceptance Criteria Reviewer (read-only). Date: 2026-12-15. I ran every check below myself in this cycle, one heavy suite at a time. I did not stop the emulators or Metro. All data was synthetic and stayed on localhost.

Verdict: **PASS**. Every [U], [C], [E] and [W] criterion is MET. AC34 [M] (Android) is **PENDING**, as instructed, and is not counted as a failure. Typecheck, lint and every suite pass. This feature has no open critical or major defect.

## Checks (this cycle)

| Project | Command | Result |
|---|---|---|
| citypass | `npx jest --ci` / `npx tsc --noEmit` / `npx expo lint` | 78/78 suites, 1093/1093 / exit 0 / exit 0 |
| citypass-portal | `npx jest --ci` / `npx tsc --noEmit` / `npx expo lint` | 130/130 suites, 1504/1504 / exit 0 / exit 0 |
| backend | `npm test` / `npm run lint` / `npm run build` | 828/828 / exit 0 / exit 0 |
| backend | `npm run test:emulator` | exit 0: 48 files, 1114/1114 |

## Criteria

| ID | Status | Evidence |
|---|---|---|
| AC1 | MET | `src/lib/location-status.ts` (imports only from `ci-location.ts`); `test/unit/location-status.test.ts:31-64`, including agreement with the CI source rule |
| AC2 | MET | `verify-pass.ts` `toVerifyPassDto`; `verify-pass-dto.test.ts:69` compares `rest` with `toStrictEqual(legacyDto(...))` for all 5 vendor statuses × 4 docs; `:89` checks there is no key without a vendor |
| AC3 | MET | emulator `ci-location.test.ts:505-539` (no pin → false, true after save; expired carries the flag; portal pin → false with `offSite` at 400 m; no key for not-registered/tampered) |
| AC4 | MET | `verify-pass-dto.test.ts:98-107`; emulator `ci-location.test.ts:541` (no pin, lat/lng, byName, photo prefix or verification object; the scan doc has no flag) |
| AC5 | MET | `report-store.ts` `toReportVendor`; `scan-reports.test.ts:327` (unit); emulator `scan-reports.test.ts:380` |
| AC6 | MET | `lookup-pass.ts` (mtime Nov 26) and `get-public-pass.ts` (Dec 4) are older than this plan; `lib/types.ts` adds only `VerifyPassDto.locationVerified?` and `ReportVendorDto.locationVerified` |
| AC7 | MET | `scans.firebase.ts` `toScanResult`; `scans.firebase.test.ts:41` |
| AC8, AC9 | MET | `utils/scan-status.ts`; `scan-status.test.ts:179-` |
| AC10 | MET | `ScanResultScreen.test.tsx:512` (pill `warningContainer`, exact text, tree order vendor-card < pending-ci-banner < card-checks / scan-next) |
| AC11–AC14 | MET | `ScanResultScreen.test.tsx:551,563,574,587,595` |
| AC15 | MET | `ScanHistoryScreen.test.tsx:104-118` (warning colour, accessible name) |
| AC16 | MET | `packages/ui/src/Banner/Banner.tsx` warning variant, `icons.ts` `warning` (typed by `satisfies`); `primitives.test.tsx:75` |
| AC17 | MET | the full app suite is green |
| AC18 | MET | `utils/vendor-display-status.ts`; `vendor-display-status.test.ts:22-` |
| AC19, AC20, AC24 | MET | `vendor-status-filter.ts`; `VendorStatusFilter.test.tsx:370-460` (exactly one of active/pending-ci/deactivated per vendor; print selection; menu order, label, empty text, hint) |
| AC21–AC23 | MET | `PendingCiLive.test.tsx:77-133`; `IdCardPreviewPanel.test.tsx:109` |
| AC25 | MET | `LocationSourceBadge.tsx` (pending badge in the same row, `badgeInRow`); `LocationSourceBadge.test.tsx:113` |
| AC26 | MET | `VendorPassScreen.test.tsx:81` |
| AC27 | MET | `ReportDetailScreen.test.tsx:236` |
| AC28 | MET | `PendingCiLive.test.tsx:135` (dialog open, chip flips, marker gone, `list` not called) |
| AC29 | MET | `PendingCiLive.test.tsx:152` (Addendum B is in) |
| AC30 | MET | `PendingCiLive.test.tsx:177-194`; `services/vendors.ts` and `vendors.firebase.ts` were last modified Dec 15 04:15, before this plan (13:23) |
| AC31 | MET | `vendor-display-status.test.ts:55` (`buildIdCardsHtml` output identical for pending and verified; no "Pending" or "Active") |
| AC32, AC33 [W] | MET | ui-test-report (1440 light, 390 dark; live flip in 0.36 s through the dialog and 0.37 s through the editor) |
| AC34 [M] | PENDING | Android manual check |
| AC35 | MET | see Checks. No test reaches the network (backend `fetch` is stubbed; geocoder `off`/`fake`) |
| AC36 | MET (qualified) | No sweepers, `lookup-pass.ts`, `get-public-pass.ts`, `id-card-html.ts`, `IdCard*` or `package.json` change after this plan. `firestore.rules` and `storage.rules` did change, but those are ci-location-role's additive edits, which that plan declares as a known overlap. `VendorEditPanel/**` and `use-vendors.ts` are not in the post-plan change list |

## QA items (shared report)
- BUG-1 and BUG-2 are recorded in `ci-location-live-view/acceptance-review.md`. Neither blocks this feature. This feature's queue marker (`BatchQueueRow.tsx:168`) adds about 20 px to a pinned pending row at 360 px. It makes BUG-2 marginally worse but does not cause it.

## Defects
None blocking for this feature. Informational: the "Pending CI" row marker adds one line to the pinned row at 360 px (`BatchQueueRow.tsx:168`); fold this into the BUG-2 follow-up.

## Scope
- The trees are untracked, so I checked scope with `find -newer feature-plan.md` against "Expected changed files". The extra files after this plan belong to ci-location-role (accounts, roles, rules, RoleChecklist, ActivationPanel, app navigation and auth), which is expected in the shared stack.
