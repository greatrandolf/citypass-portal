# Acceptance review: id-card-4x6

## Cycle 1: PASS

_Saved by the orchestrating session from the acceptance reviewer's returned report (the reviewer runs read-only). Reviewer files: `/private/tmp/claude-502/s/300695753205/scratchpad/ar4x6/`._

**PASS.** AC1–AC7 MET; every gate exits 0.

### Gates (run this cycle, one at a time)
| Gate | Exit | Result |
|---|---|---|
| `npx jest --ci --selectProjects native` | 0 | 97 suites, 1168 tests |
| `npx jest --ci --selectProjects web-router` | 0 | 8 suites, 19 tests |
| `npx tsc --noEmit` | 0 | |
| `npx expo lint` | 0 | |
| `npx expo export -p web` (scratch folder) | 0 | `dist/` untouched |

### Reviewer's own print check
A 3-vendor batch (normal name; 41-character name, no QR token; all-W worst-case name, no emergency contact) rendered in Chromium standalone and wrapped like `print.web.ts`: 6 pages, every MediaBox 288 × 432 pt (4 × 6 in), no blank last page, every face 384.02 × 576 px, nothing outside any face, NAME on 1, 2 and 2 lines, "Unique" absent.

### Criteria
AC1 page 4 × 6 in: MET. AC2 2N pages, front then back, exact face size: MET. AC3 2:3 preview matching print: MET. AC4 no signatory name, OCM lines kept: MET. AC5 nothing clipped, NAME ≤ 2 lines: MET. AC6 same QR payload and text order (Verifier OCR uses line order and `MAX_NAME_LINES = 2` only, not card geometry): MET. AC7 gates: MET.

### Defects
1. **[minor] FIXED after review:** `src/services/print.ts` native print/export defaulted to US Letter. Now passes `PRINT_PAGE_SIZE` (288 × 432); asserted in `VendorRegistrationScreen.test.tsx`.
2. **[minor] open, documented:** the face is scaled by CSS `zoom`. Supported in Chromium, Safari and Firefox 126+; older Firefox would print it unscaled. Use Chrome/Edge/Safari for printing.
3. **[minor] follow-up, Verifier app:** `citypass/src/screens/scanner/Scanner/Viewfinder/styles.ts:6` guide frame `ID_CARD_ASPECT = 54 / 86`; the card is now 2:3. Guide drawing only; OCR and QR are unaffected. Needs a separate Verifier change and APK.
4. **[minor] noted:** `screenshots/new-preview-back.png` shows only the top of the on-screen back; the missing name is covered by `IdCardBack.test.tsx` and the printed back in `long-print.png`.
5. **[nit] FIXED after review:** removed the no-op `.page > .card { flex-shrink: 0; }` rule.

Gates re-run by the orchestrating session after fixes 1 and 5: native 1168/1168, web-router 19/19, `tsc` and `expo lint` clean.

## Revision 2, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC8 100 × 150 mm page, native size in points | MET | id-card-layout.ts:21-24, id-card-html.ts:341, print.ts:13-16; tests id-card-html.test.ts:52/395/487, VendorRegistrationScreen.test.tsx:320-322; PDF 282.96 × 425.04 pt |
| AC9 near-black navy title, no shadow | MET | theme.ts IdCardColors.title #001A33; IdCard/styles.ts:45; id-card-html.ts:354; IdCard.test.tsx, id-card-html.test.ts |
| AC10 larger logo, centred | MET | sealSize 9.5, padding 0.2; whole 8 device px inset after zoom |
| AC11 details and divider lower | MET | identityTop 4; photo position unchanged (13.5 mm) |
| AC12 "Cebu City Mayor" 5.5 pt | MET | issuerTitlePt 5.5 |
| AC13 AC5/AC6/AC7 still hold | MET | worst case fits (1.05 px free); text order and QR payload unchanged; gates pass |

Gates this cycle: native 1170/1170, web-router 19/19, tsc, lint, web export: all exit 0.

Minor notes (fixed after the review): stale fade comment (id-card-layout.ts) updated; label test added (IdCardPreviewPanel.test.tsx, now 1171 tests); plan Approach lists the four tightened spacings.

## Revision 3, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC14 near-black bold title, white shadow, no blur in print | MET | theme.ts title #0B1424 / titleShadow; id-card-html.ts .title 700 + `0.1mm 0.15mm 0` shadow; styles.ts soft glow; tests id-card-html.test.ts, IdCard.test.tsx; r3 screenshots |
| AC15 logo 10.5 mm, centred, photo and below unchanged | MET | sealSize 10.5, padTop 1.5, heroGap 1.5 (photo still at 13.5 mm); whole-px inset |
| AC16 AC5–AC8 still hold | MET | worst case 1.05 px free; markup unchanged; gates pass; 100 × 150 mm pages |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0.
Low notes, fixed after the review: TITLE_SHADOW block moved below BACK_TEXT_SHADOW_PX so its doc comment stays attached; IdCard.test.tsx shadow comment notes the title exception.

## Revision 4, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC17 ExtraBold 800 title, preview and print | MET | fonts.ts loads 800; styles.ts Fonts.displayExtraBold; id-card-html.ts .title 800; tests; in-app print computed style resolves to the 800 face; font asset in the web export |
| AC18 wider glow, zero blur in print | MET | screen 8 px at 0.95 (web: 2/4/8 px layers); print 5 no-blur layers, exact string tested |
| AC19 AC5–AC8, AC15 hold | MET | only the title uses the new tokens; logo, text order, QR unchanged; gates pass |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0.
Low notes: (1) the web-only 3-layer glow has no unit test (the native Jest project is not web); it is verified in the browser by the computed `text-shadow` (ui-test-report Revision 4). (2) Plan now says 0.95 is the screen glow and print layers are 0.9 to 0.4 (fixed).

## Revisions 4–5, cycle 1 on the final tree (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC17 ExtraBold 800 title | MET | fonts.ts, theme.ts, IdCard/styles.ts, id-card-html.ts; tests |
| AC18 glow, zero blur in print | MET (print width superseded by AC20) | screen 8 px at 0.95 + web 2/4/8 px; all print layers zero blur |
| AC19 | MET | see AC22 |
| AC20 soft, even print glow | MET | 16 layers (0.07 mm / 0.35, 0.14 mm / 0.12), centred ring; test checks count, radius, zero blur, zero-sum offsets; r5-print-header.png |
| AC21 logo 11.5 mm, photo at 15 mm | MET | sealSize 11.5, padTop 1.5, heroGap 2; printed logo 76.2 px |
| AC22 AC5–AC8 hold | MET | worst case 1.05 px free; text order, QR, pages, CCFAVA logo unchanged |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. Fade starts at the photo's lower edge (38.95 mm vs 39 mm) and ramps just above ID NO (42.37 mm vs 43 mm).
Minor notes, fixed after the review: the "no blurred shadow" test now checks every layer of every shadow; the plan notes AC20 replaces AC18's print-width wording.

## Revision 6, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC23 smooth print glow matching the preview | MET | 96 zero-blur layers (6 rings × 16, 0.06–0.36 mm, 0.2 fading to 0.033); test checks count, radius, alpha, symmetry, outward fade, colour, weight; r6-print-header.png |
| AC24 white line lower | MET | dividerTop 2 used by print and screen; test asserts `margin-top: 2mm` |
| AC25 AC5–AC8 hold | MET | text order, QR, zero blur, CCFAVA logo, 100 × 150 mm pages; worst case 1.11 px free |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. The 96-layer shadow is ~4.3 KB, once per stylesheet.
Medium test gap, fixed after the review: id-card-layout.test.ts now also asserts the worst case (2-line name and 2-line association) with a 0.1 mm tolerance for the formula vs the render.

## Revision 7, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC26 photo 0.75 mm higher, line 2.75 mm below business type | MET | photo top 14.25 mm; dividerTop 2.75 used by print and preview; fade starts at the photo's lower edge and ramps ~0.48 mm above ID NO |
| AC27 AC5–AC8, AC23 hold | MET | net vertical change 0; worst-case stack test passes; text order, QR, pages, zero blur, CCFAVA logo unchanged |
| R6 follow-up (worst-case stack test) | MET | in place and passing |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: all exit 0. Low note fixed after: test comment now says the worst-case figures hold for Revisions 6–7.

## Revision 8, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC28 identity gaps 0.7 mm | MET | identityGap 0.7 used by print (`.identity` gap) and preview; test asserts `gap: 0.7mm;`; r8-print.png |
| AC29 AC5–AC8 hold | MET | net −0.04 mm; normal and worst-case stack tests pass; r8-long-print.png nothing clipped; QR tile unchanged |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint: exit 0. Minor notes fixed after: duplicate comment on identityGap removed; worst-case test comment updated to the 1.36 px measurement. The web export gate runs in the release review.

## Revision 9, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC30 QR tile 0.6 mm padding (17.2 mm), QR 16 mm with quiet zone | MET | `qrTilePadding: 0.6` used by print `.qr` and preview `s.qrTile`; `ID_CARD_QR_BORDER` = 1 in both; tile measured 17.2 mm in r9-print-footer.png |
| AC31 0.8 mm under the tile; footer text 1.5 mm above its bottom | MET | `.meta` padding-bottom 2.3 mm, `.qr` margin-bottom 0.8 mm, preview the same; tests in id-card-html, IdCard |
| AC32 AC5–AC8 hold | MET | footer still 18 mm tall; fit test passes; r9-long-print.png nothing clipped |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: exit 0.
Minor notes: (1) screenshots show the QR placeholder; an issued QR is covered by code and unit tests only (the local QA script seeds an unissued vendor). (2) The preview quiet zone is covered: IdCard.test.tsx "encodes exactly the vendor qrToken" expects `qrPathData(createQrMatrix(TOKEN), 1)`, i.e. a 1-module border.

## Revision 10, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC33 footer text bottom aligned with the QR tile | MET | `metaBottom: 0`; `.meta` and preview `meta` padding = `qrBottom + metaBottom` = 0.8 mm, same as the tile's margin; tests id-card-html.test.ts (`padding-bottom: 0.8mm`), IdCard.test.tsx; r10-print-footer.png |
| AC34 AC30 / AC32 hold | MET | tile 17.2 mm raised 0.8 mm; r10-long-print.png nothing clipped |

Gates this cycle: native 1171/1171, web-router 19/19, tsc, lint, web export: exit 0. Local logo CCFAVA. Defects: none.

## Revision 11, cycle 1 (2026-12-10): PASS

| AC | Status | Evidence |
|---|---|---|
| AC35 title 8 pt, three fixed lines | MET | `ID_CARD_TITLE_LINES` with `<br>` / `\n`; tests; r11-preview.png, r11-print.png |
| AC36 logo 15 mm, fills ring, 2 mm left, whole-px inset | MET | seal margin-left -2mm print and preview; sealInsetPx tests |
| AC37 photo 21 mm, worst case fits | MET | height-budget test; r11-long-print.png |

Gates this cycle: native 1174/1174, web-router 19/19, tsc, lint, web export. Verifier OCR unaffected (reads only lines after the ID). Low defect: stale layout comments; fixed after the review.

## Revision 12, cycle 1 (2026-12-10): PASS

| AC | Status | Evidence |
|---|---|---|
| AC38 photo 23 mm under the logo row | MET | constants read by preview and print; gap 0 valid in both; r12-preview.png |
| AC39 header and details unmoved; worst case fits | MET | 0 + 23 + 2.75 = 1.25 + 21 + 3.5 (tested); ID NO at the same pixels as r11; r12-long-print.png |

Gates this cycle: native 1174/1174, web-router 19/19, tsc, lint. Low: fadeStart comment wording; fixed after the review.
