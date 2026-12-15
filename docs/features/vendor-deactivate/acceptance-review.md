# Acceptance review: vendor-deactivate, cycle 1 (2026-12-11): PASS

| AC | Status | Evidence |
|---|---|---|
| AC1 no ID & QR column; full name | MET | BatchQueueRow wide/compact; vd-4 |
| AC2 Deactivate on checked active rows, confirm | MET | `showDeactivate = selected && !deactivated`; VendorStatusDialog busy/error; tests; vd-3 |
| AC3 red row, white text, label | MET | #D63A3A / #BF3030, 4.6:1 / 5.5:1; "Deactivated" label + icon |
| AC4 Restore left of Cancel/Save, confirm | MET | VendorEditPanel footerStart/footerEnd; vd-5..7 |
| AC5 Vendor ID first, read-only | MET | VendorFormFields, edit only; vd-5b |
| AC6 backend setVendorStatus | MET | officer guard first, transaction, not-found, idempotent; verify/lookup/public pass → revoked; restore → valid |
| AC7 deactivated not printed | MET | selectedForPrint (Print Selected + Export), preview Print blocked, skipped-count note |
| AC8 gates | MET | portal native 1201, web-router 19, tsc, lint; backend 568 tests, build |

Minor defects: (1) misplaced doc comment and (2) stale "no danger variant" comment in BatchQueueRow.tsx: fixed after the review; (4) vd-5 retaken after the D1 fix. (3) no test for the preview Print block of a deactivated vendor: open, minor. (5) unrelated uncommitted changes from other features in packages/ui (linkProps, icons): not part of this feature.

## Cycle 3 (2026-12-11, final spec AC1–AC8, AC11, AC12, AC14): PASS
Cycle 2 (Amendment B) was FAIL because the code changed mid-review to the user's next request; cycle 3 reviewed the stable final code.
Gates: portal native 1204/1204, web-router 19/19, tsc, lint; backend 568/568, build. All ACs MET (row #FFDAD6 with #93000A text 7.24:1; editor #FFDAD6 light / #93000A dark; icon-only Deactivate keeps "Deactivate <name>"; expiry on one line).
Minor stale comments (styles.ts:52, theme.ts:71): fixed after the review.

## Cycle 4 (2026-12-11, Amendment E: AC15–AC17): PASS
Gates: portal native 1210/1210, web-router 19/19, tsc, lint; backend 577/577, build.
AC15 MET (deactivated rows: no chevron; checked → orange person-check Restore, "Restore <name>", 7.48:1 light / 6.21:1 dark; vd-e1..e3). AC16 MET (onToggleEdit ignores revoked; open editor cleared during render; no footer Restore). AC17 MET (assertVendorEditable before any write/Storage in updateVendor, regenerateVendorQr, setVendorPhoto; setVendorStatus not guarded; failed-precondition → VendorError('deactivated')). AC4/AC11 superseded by E.
Non-blocking defects: (1) keyboard users could not preview a deactivated row; (2) stale comment; (3) setVendorPhoto guard outside a transaction. All three fixed in the bug-fix cycle that followed (keyboard-preview tests fail before / pass after; race test added).

## Cycle 5 (2026-12-11, Amendment F: AC18–AC19, plus the E fixes): PASS
Gates: portal native 1234/1234 (100 suites), web-router 23/23 (9), tsc, lint; backend 578/578, build, lint.
AC18 MET (plain "All Vendors"; one hover region of label + bridge + menu, closes 350 ms after leaving, re-entry cancels; click/Enter/Space/Arrow/Escape; vf-1..vf-4; VendorStatusFilter.test.tsx, vendor-status-menu-web.router.test.tsx). AC19 MET (association AND status AND search; select-all/count on visible rows; selectedForPrint(…, status) used by Print Selected and TopBar Export; empty state "Show All Vendors"; resets on unmount). E fixes MET. No timer/listener leaks; roles button/radiogroup/radio correct.
Low, non-blocking: the preview can still show a vendor hidden by the status filter (same as the association filter); no tests for Export + queueStatus or unmount with a pending close timer.
