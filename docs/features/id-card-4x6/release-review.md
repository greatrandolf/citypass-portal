# Release review: id-card-4x6

_Saved by the orchestrating session from the release reviewer's returned report (read-only reviewer). Logs: `/private/tmp/claude-502/s/300695753205/scratchpad/rr-native.log`, `rr-web.log`, `rr-export.log`._

**Verdict: RELEASE READY.** Scope: portal web only (Firebase Hosting staging, then prod, and EAS Hosting).

## Gates (this cycle)
| Command | Exit | Result |
|---|---|---|
| `npx jest --ci --selectProjects native` | 0 | 97 suites, 1168 tests |
| `npx jest --ci --selectProjects web-router` | 0 | 8 suites, 19 tests |
| `npx tsc --noEmit` | 0 | |
| `npx expo lint` | 0 | |
| `npx expo export -p web` (scratch folder) | 0 | `dist/` untouched |

## Checks
- Acceptance review cycle 1 PASS; the two later fixes were reviewed here. Native print passes `PRINT_PAGE_SIZE` 288 × 432, using the expo-print 58.0.9 `width`/`height` options. The no-op `.page > .card` rule is gone.
- AC1–AC7 MET.
- Clean diff: no debug code, focused or skipped tests, TODOs or secrets. No leftovers of the old 110 mm pair layout or of the signatory name in `src/`.

## Unresolved (non-blocking)
1. CSS `zoom` needs Firefox 126+; print from Chrome, Edge or Safari.
2. Verifier follow-up: `citypass/src/screens/scanner/Scanner/Viewfinder/styles.ts:6` `ID_CARD_ASPECT = 54 / 86`. It only draws the guide frame; needs a separate Verifier change and APK.
3. `screenshots/new-preview-back.png` shows only the top of the back (covered by tests and `long-print.png`).
4. Operational: printers must use 4 × 6 in paper at "Actual size" (100%), not "Fit to page".

RELEASE READY

## Revision 2 (2026-12-09): RELEASE READY

Gates run this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. The three post-acceptance fixes were confirmed (fade comment, label test, plan Approach). No leftover 4in/6in, 101.6, 152.4 or 288×432 values in src; no debug code; no open defects.

Non-blocking: Chromium rounds the PDF page to 282.96 × 425.04 pt (99.8 × 149.9 mm); print on 100 × 150 mm paper at Actual size from Chrome, Edge or Safari; Verifier guide-frame aspect remains a separate follow-up; a Jest worker teardown warning (exit 0).

## Revision 3 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. Both acceptance low notes confirmed fixed. CCFAVA logo still used on screen and in print. No debug code, no focused/skipped tests, no open defects.

## Revisions 4–5 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. Both post-acceptance fixes confirmed (every shadow layer checked for zero blur; plan notes AC20 supersedes AC18's print wording). CCFAVA logo on screen and in print. No debug code, no focused/skipped tests, no open critical or major defects. (The earlier Revision 4 NOT READY was caused by Revision 5 edits landing mid-run; superseded by this cycle.)

## Revisions 6–7 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. AC23–AC27 met; worst-case stack test in place. CCFAVA logo in assets and print. No debug code, no focused/skipped tests, no open defects. Nit fixed after: the two stacked comments on `heroGap` merged into one.

## Revision 8 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. Both minor notes confirmed fixed. CCFAVA logo in assets, print and the export bundle. No debug code or focused/skipped tests.

## Revision 9 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171 (two gating runs; one earlier parallel run had an unrelated flaky failure in theme-setting.test.tsx TS4 that passed on both reruns), web-router 19/19, tsc, lint, web export: exit 0. AC30–AC32 met. CCFAVA logo locally (asset and data URI). No debug code or focused/skipped tests.

## Revision 10 (2026-12-09): RELEASE READY

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint: exit 0. AC33–AC34 met; no defects. CCFAVA logo locally. No debug code or focused/skipped tests.

## Revision 11 (2026-12-10): RELEASE READY

Gates this cycle: native 1174/1174, web-router 19/19, tsc, lint: exit 0. AC35–AC37 met; stale comments fixed. CCFAVA logo locally. No debug code or focused/skipped tests.

## Revision 12 (2026-12-10): RELEASE READY

Gates this cycle: native 1174/1174, web-router 19/19, tsc, lint: exit 0. AC38–AC39 met; fadeStart comment fixed. CCFAVA logo locally. No debug code or focused/skipped tests.
