NOT READY

# Release review: official-id-card-backgrounds

Date: 2026-12-03. Every check below was run in this cycle by the release reviewer. No source was edited.

## Checks
| # | Check | Result | Evidence |
|---|---|---|---|
| 1a | Portal tests | PASS | `citypass-portal: npx jest`, exit 0: 77 suites, 842 tests passed. (A first run made at the same time as the citypass jest run had 16 tests time out after 5 s in 7 router/accounts suites. None of them are card suites. The standalone rerun passed fully, so the failures came from CPU load.) |
| 1b | Verifier tests | PASS | `citypass: npx jest`, exit 0: 46 suites, 602 tests passed. |
| 2a | Portal typecheck | PASS | `citypass-portal: npx tsc --noEmit`, exit 0 |
| 2b | Verifier typecheck | PASS | `citypass: npx tsc --noEmit`, exit 0 |
| 3a | Portal lint | PASS | `citypass-portal: npx expo lint`, exit 0 |
| 3b | Verifier lint | PASS | `citypass: npx expo lint`, exit 0 |
| 3c | Portal expo-doctor | 1 check failed; not caused by this feature | `npx expo-doctor`: 9 packages are behind the latest SDK 58 releases (expo 58.0.26 vs ~58.1.1, @expo/ui, and patch versions of expo-file-system, expo-image, expo-router, expo-sharing, expo-splash-screen, expo-glass-effect, jest-expo). The doctor did not flag `@expo-google-fonts/poppins`. Earlier features record these patch mismatches as pre-existing (street-sweepers implementation notes). |
| 4 | `review-report.md` PASS | **FAIL** | The feature folder has no `review-report.md` and no acceptance review in any form, for any cycle. |
| 5 | `ui-test-report.md` has no open critical or major bugs | **FAIL** | The only UI test report dates from cycle 1 (16:15), before Revisions 2 and 3. Its verdict is **Overall: FAIL** and it still lists Bug 1 (Major, AC15/AC14) as open. Nobody has re-tested Revisions 2, 3 or 4 on the UI. The `v2-*`, `v3-*` and `v4-*` screenshots have no report behind them. |
| 6 | `fix-report.md` shows every defect FIXED | **FAIL** | There is no `fix-report.md`. The plan's Revision 2 should resolve Bug 1 (the name now spans the full 48 mm width). Bug 2 (print fonts) and Bug 3 (flip button covering the title) look addressed by the print font fix and the floating flip button. None of the three bugs has been retested. |
| 7 | Every AC MET | **NOT VERIFIED** | See "Acceptance criteria" below. The visual and measured ACs (R2-AC4, R2-AC5, R2-AC7, R3-AC3, AC12, AC17) have no current-cycle evidence. AC16 is a manual step. |
| 8 | Clean diff | **FAIL (scope)** | No debug code, no `.only`/`.skip`, no commented-out code, and no secrets were found in the changed files. Two changes are outside the plan (see "Blocking items"), and the Verifier change brings a parser regression. |
| 9 | `docs/features/<feature>.md` | N/A | The plan does not require one. |

Portal changed files (by mtime, no git): IdCard, IdCardBack and their styles and tests; `id-card-html.ts` and its test; `theme.ts`; `id-card-assets.ts`; `id-card-layout.ts` and its test; `card-background.ts`, `.web.ts`, `card-background-sides.ts` and their tests; `print.web.test.ts`; `services/index.ts`; `use-vendor-workspace.tsx`; `navigations/RootNavigators/fonts.ts`; IdCardPreviewPanel (tsx, styles, test); `AddVendorDialog.tsx` and `VendorRegistrationScreen.tsx` (15:50, the planned caller update); `package.json`. Backend: no file under `citypass-backend/functions/src` changed. Verifier: `src/utils/card-ocr.ts` and `src/utils/__tests__/card-ocr.test.ts` only. The `citypass/` folder is untracked in the parent repo (`?? ./`), so there is no git diff.

Other checks:
- Removed symbols: grep in `src/` finds no `ID_CARD_BACKGROUND`, `CardFade`, `IdCardBackFade`, `ID_CARD_SUBTITLE`, `compactStyles`, `COMPACT_*_WIDTH`, `CARD_FADE` or `card-background.jpg`. The only hits are negative test assertions and the new `idCardFade` gradient id. `assets/images/id-card/` holds only `card-front.webp` and `card-back.jpg`, and only `id-card-assets.ts` references them.
- No test-only files in `src/` outside `__tests__` (no fixtures, snapshots or `.spec` files).
- Font package: `@expo-google-fonts/poppins` ^0.4.1 (installed 0.4.1) matches the other `@expo-google-fonts/*` 0.4.x packages. It is pure JS and font assets loaded through `expo-font ~58.0.12`, with no native module, and expo-doctor raised nothing for it. It is registered in `fonts.ts` (`APP_FONTS`, 4 faces).
- Jest "worker failed to exit gracefully": this run printed it once. It is pre-existing: the account-menu and vendor-dialog-preview implementation notes, the vendor-dialog-preview fix report and the queue-select-flip-front acceptance review all record it at baseline, before this feature. Not counted against the feature.
- Print HTML: the tests assert exactly 3 `linear-gradient`s (2 tints and 1 front fade), Poppins families, and `font-synthesis: style`. The issuer is `Nestor Dionson Archival Sr.` with `nowrap`.

## Acceptance criteria (latest: plan rev. 1 as amended by R2 and R3)
| AC | Status | Basis |
|---|---|---|
| AC3/R2-AC3, AC5, AC11, AC13, AC18 | Unit-tested, PASS | Jest in this cycle, plus the grep above (AC18) |
| R2-AC1 + R3-AC1 (background, tint 0.35, fade 0.45 from 45%) | Unit-tested, PASS | IdCard/IdCardBack tests and the layout constants |
| R2-AC2 (front order, same on screen and in print) | Unit-tested; screenshots `v3-*`/`v4-*` consistent | No acceptance review |
| R2-AC4, R2-AC5 (CR80 ratio, no clipping, names of 30 characters or fewer on 2 lines or less, at 280/360/420 and in print) | NOT VERIFIED | Needs browser measurement. The cycle 1 FAIL (Bug 1) has not been re-measured. |
| R2-AC6, R2-AC7, R2-AC8 (back fonts/colours, emergency block position, print families) | Partly unit-tested; layout NOT VERIFIED | `v3-print-back.png` looks right, but nothing was measured |
| R2-AC9 (parse of the restored order, **no change to `citypass/`**) | **NOT MET as written** | `card-ocr.ts` was changed (see below) |
| R3-AC2 (3 gradients, images embedded once) | PASS | id-card-html tests |
| R3-AC3 (contrast table) | NOT VERIFIED | Plan figures only, no report |
| AC7, AC12, AC17 | NOT VERIFIED this cycle | Cycle 1 results predate R2 and R3 |
| AC14 / R2-AC10 / R3-AC4 | PASS | jest, tsc and lint, exit 0 |
| AC16 (real Verifier scan) | Manual, open | See "Required manual steps" |

## Unresolved issues (by severity)
1. **Major (process): no acceptance review and no current UI test.** The workflow requires acceptance review PASS before release. The only QA verdict on file is FAIL.
2. **Medium (Verifier regression, new in this cycle): a 2-line name followed by a mixed-case association loses part of the name and the association.** Found by running the current `parseCardText` (a scratchpad copy, import path only) on synthetic input:
   - `[ID, 'MARIA VICTORIA F.\nGALLARDO', 'Plaza Sugbo Vendors Association', 'BANANA CUE', footer]` gives `fullName: "MARIA VICTORIA F."`, `associationName: "GALLARDO"`.
   - The same result comes when the association wraps, or when the photo initials `MG` come first with the name on 2 separate lines.
   - Cause: once the mixed-case lines are dropped, only 3 lines remain. `nameLineCount` then falls back to a 1-line name (`lines.length - nameCount < 2`), so `restoreMixedCaseAssociation` sees 2 lines after the name and returns early (`!== 1`).
   - Before this change those lines were kept and the 4-line split was correct. R2-AC5 explicitly allows 2-line names. The server's word re-split may recover the name, but the association can no longer be read.
   - The existing tests cover only 1-line names (`'TESTVENDOR, ALPHA B.'`).
   - Most stored associations are upper case, so the exposure is narrow. The empty-association placeholder "Vendor Association" is mixed case, but its record is empty anyway.
3. **Medium (scope/documentation): changes are not in the plan.**
   - (a) `citypass/src/utils/card-ocr.ts` changed, while the plan (step 9, AC14, R2-AC9) requires no change to `citypass/`.
   - (b) The flip button now floats at the card's top-right corner, while Revision 2 says "the flip button under the card" is kept.
   - Both may be legitimate user requests, but no plan revision records them or gives them acceptance criteria.
4. **Low: expo-doctor reports SDK 58 patch/minor mismatches.** Pre-existing and unrelated to this feature.

## Blocking items
1. Add a plan revision (Revision 4) for the Verifier lower-case filter / `restoreMixedCaseAssociation` and for the floating flip button, with acceptance criteria. Fix in: feature-planner.
2. Fix the 2-line-name plus mixed-case-association regression in `restoreMixedCaseAssociation` / `nameLineCount`, and add tests for it: a 2-line name in one block, a wrapped association, and initials plus a 2-line name. Fix in: bug-fix-specialist.
3. Re-run UI QA on the current build: R2-AC4/R2-AC5 name wrap at 280/360/420 and in print, R2-AC6/R2-AC7 back layout, R3 tint, AC7, AC12, AC17, and the floating flip button clearing the title at 280 px. Write a new `ui-test-report.md` that closes Bugs 1 to 3. Fix in: ui-qa-engineer.
4. Write an acceptance review with a PASS verdict (`review-report.md`) covering Revisions 2, 3 and 4. Fix in: acceptance-reviewer.
5. Then repeat this release review.

## Required manual steps (not blockers)
- AC16: scan a real printed card (and a PDF on screen) with the CityPass Verifier. Confirm that Vendor ID, name, association, business type and expiry are all read, including for a vendor with no photo and a 2-line name.
- The Verifier change in `citypass/src/utils/card-ocr.ts` reaches phones only through a new APK/EAS build (or an EAS update, if the channel allows it). Until then, deployed Verifiers run the old parser.
