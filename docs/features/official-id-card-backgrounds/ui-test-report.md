# UI test report: official-id-card-backgrounds

**Overall: FAIL.** AC15 fails on screen and in print. Because of it, the Verifier risk that the plan calls R2 does happen for real vendors (Bug 1). Every other criterion I could run passed. AC16 was not tested.

## Environment
- Expo web dev server at http://localhost:8091 (already running; I did not restart it). Firebase emulators on 127.0.0.1 (local data only).
- Headless Chrome through playwright-core (`chromium.launch({channel:'chrome'})`), deviceScaleFactor 2 (4 for print faces). App theme set with the context `colorScheme` (light / dark), with the app's theme preference left at System.
- Signed in as the local emulator Super Admin test account. The password was read from the scratchpad file and is not included here.
- No iOS or Android simulator, because testing is web-first. Native rendering is NOT TESTED.
- Scripts and raw output: `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-idcard/` (`run1.js` to `run9.js`, `*.json`, `shots/`).

### Test data notes
- Only one vendor (CEB-VND-2026-0136, RANDOLF OMALSA DINI-AY) has a `photoPath`, and its Storage object returns **404** in the emulator. This is a data problem, not a feature bug. To test a card with a photo, I answered that vendor's Storage requests with a generated test portrait using Playwright `page.route`. No data was changed.
- Long-name checks: I typed names into the vendor editor's Full Name field (CEB-VND-2026-0069) and **did not save**. I also changed print DOM text after the print HTML was generated. Both are local only.
- Print capture: an init script wraps `DOMParser.parseFromString` to keep the generated print HTML and stubs `window.print`. I then emulated print media on the app document (`#citypass-print-root`), took screenshots of the faces and generated PDFs with `page.pdf({preferCSSPageSize:true})`.

## Card widths reached
| Target | Vendor Registration preview (viewport) | VendorPassScreen (viewport) |
|---|---|---|
| 280 px | 280.0 (362 px) | 280.0 (312 px) |
| 360 px | 360.0 (442 px) | 360.0 (392 px) |
| 420 px | 420.0 (800 px; also 600–1100 and ≥1600) | 420.0 (1440 px) |

## Per-criterion results
| AC | Result | Evidence |
|---|---|---|
| AC1 front background, no gradient | PASS | The `id-card-background` image src is `assets/images/id-card/card-front.webp`. There are 0 `linearGradient` nodes in the preview panel, and the unit test asserts there is no `LinearGradient`. Screenshot `ac2-front-photo-light-360.png`. |
| AC2 front layout | PASS (with Bug 3) | Order by top position (px, 360 card): ID 102, name 120, association 187, business 218, Valid Until 274, issuer 473, title 493. Photo frame 44.4% of the card width, QR tile 40.0%. The issuer is gold (`rgb(254,182,79)`) on 1 line and "Cebu City Mayor" is white, centred. Bug 3: the panel's flip button covers the word "OF" in the title. |
| AC3 text shadow | PASS | All 10 front text nodes have `rgba(0,0,0,0.6) 0px 1px 3px` (9 white, 1 gold). The unit tests also check it. |
| AC4 ratio and no clipping | PASS | Height/width = 1.5852 (85.6/54 = 1.5852) at 280, 360 and 420. No text node is outside the face or overflowing for "MARIA VICTORIA F. GALLARDO OSMENA" with a 3-line association, at all 3 widths. In print, even the longest association ("BASILICA UNITED VENDORS and PHOTOGRAPHERS ASSOCIATION") keeps the footer 3.0 mm from the edge. There is one sub-pixel note at 420: the DINI-AY name box has scrollHeight 74 against height 72, with nothing visibly cut. Screenshots `ac4-*.png`. |
| AC5 back content | PASS | `card-back.jpg` background with no fade. Order: emergency (write-in lines when blank), "ID Terms of Use" with 3 bullets, "Unique B. Enoc / OCM / (Office of the City Market)". Screenshots `ac5-back-dark-280.png` and `ac6-back-light-360.png`. |
| AC6 back colors | PASS | Every back text is `rgb(0,39,74)` (#00274A), which is 8.8:1 on #87CEF5. There is no white or #FEB64F text. The emergency block starts at 15.9–16.0% of the height, and the emergency text has the halo `rgba(255,255,255,0.85)`. |
| AC7 back size = front | PASS | Preview: 280×443.8/444, 360×570.7/571, 420×665.8/666. Pass view: the same at 280, 360 and 420 (also 330, 368 and 410). The differences are rounding, under 0.5 px. AddVendorDialog was NOT TESTED. |
| AC8 embedded once | PASS | Single print and Print Selected (2 vendors): `--card-front` and `--card-back` are each declared once (webp and jpeg), and each base64 payload appears once. `.card` uses `var(--card-front)` and `.back` uses `var(--card-back)`, both cover / top center. There is no `linear-gradient` and no fade. |
| AC9 print front order | PASS | Markup order is `.id < .name < .association < .business < .valid < .issuer < .issuer-title`. QR svg is 19mm × 19mm. `.issuer` is "Nestor Dionson Archival Sr." with `white-space: nowrap` and prints on 1 line. The title appears once. |
| AC10 print back and page | PASS | Every back text rule uses #00274A. Faces measure 54.00 × 85.60 mm in print. There is one `@page { size: 110mm 85.6mm; margin: 0; }`. |
| AC11 fallback | PASS | With `card-front.webp` blocked (HTTP 500), the print has no `--card-front`, `.card` has `background-image: none` on #0F3F7C, and the only `url(` is the back. Screenshot `ac11-print-front-fallback.png`. I did not test a hostile URI end to end (unit tests cover it). |
| AC12 print vs preview | PASS with notes | The PDF and print faces show the official images edge to edge, in the same layout and colors as the preview (`ac12-print-*.png`, `ac12-print-selected-2-vendors.pdf`). Export Print Batch also generated print HTML (2 pairs, images declared once). The typeface differs, though (Bug 2): print falls back to Helvetica and Menlo, so some line breaks differ from the preview. |
| AC13 loader | PASS (web) | In the captured HTML the front is `data:image/webp` and the back is `data:image/jpeg`. After a failed front load, the next print embeds the front again (retry works). Native was NOT TESTED; jest covers it. |
| AC14 OCR fields and order | PASS (for 1–2 line names) | All fields print in the planned order, and `card-ocr.ts` is unchanged. I ran a copy of `parseCardText` on the line order of the printed DINI-AY card, and it returns all 5 fields. It fails for 3-line names: see Bug 1. |
| AC15 name ≤30 chars on ≤2 lines | **FAIL** | Screen: 30 of the 136 real vendor names, all ≤30 characters, wrap to **3 lines** at 280, 360 and 420. Print: 20 do. Examples: "RANDOLF OMALSA DINI-AY" (22 characters, 8pt) prints as "RANDOLF / OMALSA DINI- / AY", and "MAGDADARO, EDILBERTA LAPINA" (27 characters, 6.5pt) prints as "MAGDADARO, / EDILBERTA / LAPINA". The tier unit test passes, but the visual check fails. |
| AC16 Verifier scan | NOT TESTED | I had no device and no physical or on-screen scan with the CityPass Verifier. The pale-photo contrast question is still open. |
| AC17 themes identical | PASS | Light and dark preview face screenshots are pixel-identical (0 differing pixels, ignoring the rounded corners and the flip button). The print faces are byte-identical. |
| AC18 removed symbols | PASS | `grep` for ID_CARD_BACKGROUND, CardFade, IdCardBackFade, ID_CARD_SUBTITLE, compactStyles, COMPACT_*_WIDTH and card-background.jpg finds nothing in non-test `src/` code. `assets/images/id-card/` has only card-front.webp and card-back.jpg (591×1004). |
| AC19 checks | PASS | `npx tsc --noEmit` exit 0, `npx expo lint` exit 0, `npx jest`: 77 suites, 832 tests passed. Jest warned that a worker did not exit gracefully. |

Console: there were no app errors or page errors in any run. The only console errors are `404` for the missing vendor-0136 photo in Storage (a data issue) and the `500` that I injected for AC11.

## Bugs

### Bug 1: Names of 21–30 characters wrap to 3 lines, and the Verifier loses the name on cards without a photo (Major, AC15 and AC14)
- **Steps:**
  1. Open /vendors and select CEB-VND-2026-0033 "MAGDADARO, EDILBERTA LAPINA" (no photo).
  2. Print.
- **Expected:** The name prints on at most 2 lines.
- **Actual:** It prints on 3 lines ("MAGDADARO," / "EDILBERTA" / "LAPINA"). Screenshots `bug1-print-3line-name-initials.png` and `ac15-bug-3line-name-light-420.png`.
- **Scope:** 20 real names in print and 30 on screen. In print, 7 are in the 8pt tier (≤22 characters) and 13 are in the 6.5pt tier. The right-hand column (about 21 mm) is too narrow for these tier sizes.
- **Verifier impact:** I ran a copy of `parseCardText` on the real print line breaks, with the initials block read after `ID NO` (the photo box is vertically centred beside the column). It returns `fullName: null` and `isReadingComplete = false` for **20 of 21** three-line names. The run of the first 2 name lines does not produce the initials, so the initials line is not dropped (the plan's R2 risk). Every vendor in the data except 0136 has no photo, so this case is the common one. The same name split over 2 lines parses fully.
- **DINI-AY in particular:**
  - It is one of the few 3-line names that still parse, because "DINI-" sits on line 2 and the initials "RD" match.
  - The OCR name becomes "RANDOLF OMALSA DINI- AY". The backend `normalizeCardText` turns all non-alphanumerics into spaces, so this matches the record "RANDOLF OMALSA DINI-AY". The hyphen break alone is therefore harmless.
  - The real defect is the third line.
- **Old card:** I could not compare it. The previous implementation is not in git (the project is untracked) and there are no old screenshots. Under the id-card-redesign plan, the old name was centred under the photo across almost the full card width (about 48 mm compared with 21 mm now). That makes a break at "DINI-" very unlikely there, but I did not verify it.

### Bug 2: Print uses fallback fonts, so the printed card does not match the preview typeface (Minor, AC12)
- **What happens:** The print CSS asks for the families `"Wix Madefor Display"`, `"Radio Canada Big"` and `"Red Hat Mono"`. The web app registers them as `WixMadeforDisplay_700Bold`, `RadioCanadaBig_*` and `RedHatMono_*`, so print falls back to Helvetica Neue and Menlo (visible in `ac12-print-front.png` compared with the preview).
- **Effect:** Line breaks differ. For example, "JENALYN OMALSA BOAYABAN" and "MARIA VICTORIA F. GALLARDO OSM" take 3 lines on screen but 2 in print. This is probably older than this feature, but it affects the "match" requirement.

### Bug 3: The flip button covers the end of the card title in the preview (Minor, cosmetic, on screen only)
- **What happens:** The round flip control at the top right of `id-card-sides` sits over the title's first line. "OF" in "CEBU CITY FEDERATION OF" is hidden at 280 and partly hidden at 360 and 420 (`ac4-front-initials-28char-dark-280.png`, `ac17-page-dark-1440.png`).
- **Print:** Not affected.

### Observation: pale front legibility (Open question)
"Valid Until" (white mono text, lower left) and the right-hand details sit on light parts of the photo. With the shadow they are readable on screen, but their OCR contrast is untested (AC16).

## Commands and actions
- `npx tsc --noEmit; npx expo lint; npx jest` in `citypass-portal/`.
- Playwright scripts in the scratchpad: preview metrics for 2 themes × 3 widths × 2 vendors (`run1`), name-wrap sweep of every vendor name in the editor (`run2`), single print, PDF, batch and Export Print Batch (`run3`, `run7`), print metrics and line breaks in the app print container (`run5`, `run6`), VendorPassScreen sizes (`run8`), front-image failure and retry (`run9`), light/dark pixel diff (`diff.js`).
- OCR simulation: a copy of `citypass/src/utils/card-ocr.ts` (import path stubbed only) run with Node (`ocr/sim.ts`, `ocr/sim2.ts`). The Verifier source was not modified.

---

# Revision 7: centred Cebu City seal, with the new QR border (QA run, 2026-12-04)

**Verdict: the seal is centred on screen and in print, and it looks right with the new QR border. One major print problem was found: Apple's PDF engine draws dark boxes behind the card text.**

## Environment
- Headless Chrome on the portal at localhost:8091 with the local emulators. Web only.
- The card data was made up in the browser's memory. No vendor record was written.
- `window.print` was replaced, so no real print dialog opened. The print page was measured in print mode and also saved as a PDF by Chrome.
- Scripts: `card.mjs`, `t4.mjs` to `t8.mjs` and `pdfseal.cjs` in `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-final/`.

## Results
Revision 7 has no numbered criteria, so these rows come from its text.

| Check | Result | Evidence |
|---|---|---|
| Seal centred in the card preview | PASS | Within 0.02 px at 9 window widths (cards 276 to 418 px) and 3 screen densities. Also in dark mode and in the Add vendor preview. A deliberate 1 px shift was detected. `v7qa-seal-screen.png` |
| Seal centred in print | PASS | Within 0.01 px, for one card and a batch of 4. In the PDF, the white gap is 0.53 to 0.55 mm on the left, right, top and bottom. `v7qa-print-seal.png` |
| Frame size unchanged | PASS | 8 mm in print. |
| Seal, QR and the rest of the card together | PASS in Chrome | Nothing overlaps on the printed card. The QR decodes on screen and in print, for a plain code and for a link-length code. `v7qa-screen-front.png`, `v7qa-print-front.png`, `v7qa-print-back.png`, `v7qa-print-linkqr-front.png` |
| Saved PDF opened with Apple's PDF engine | **FAIL** | Bug 4. `v7qa-pdf-apple-vs-chrome.png` |
| Jest, typecheck, lint | PASS | 916 of 916 tests. |

## Bugs
### Bug 4: Dark boxes behind the card text in Apple's PDF engine
- Severity: major, because it may appear on real cards printed from a Mac
- Steps: print an ID card from Chrome, save it as a PDF and open it on a Mac with Preview. I rendered the PDF with PDFKit and `sips`, which use the same Apple engine.
- Expected: the text has a soft shadow, as in Chrome's PDF viewer.
- Actual: dark rectangles behind most of the text on both sides, and around the emergency contact lines.
- Cause: the blurred `text-shadow` in the print styles. With it switched off, the boxes behind the text disappear. The boxes around the contact lines remain, so they have a separate cause.
- The seal and QR are not affected. The shadows come from earlier revisions, not from Revision 7 or the QR border.

### Bug 5: The flip button covers the end of the title in the preview
- Severity: minor, preview only
- Steps: open `/vendors` at 360, 390, 1200 or 1280 px wide.
- Expected (R4-AC2): the button does not overlap the title.
- Actual: it overlaps "OF" by 4 to 13 px. `FLIP_BUTTON_INSET` is now 60, which places the button inside the card. Revision 4 asked for it to overhang the corner.

### Bug 6: White strip beside the photo in the preview
- Severity: cosmetic, preview only
- Steps: preview a vendor with a photo at 1280 or 1440 px wide.
- Expected: the photo fills its frame.
- Actual: a white strip up to 1.8 px wide on the right and bottom. Screenshot: `v7qa-photo-strip.png`

## Not tested
- A real print dialog, a real printer or a printed card. Whether Bug 4 appears on cards printed from a Mac is therefore unknown.
- Safari, Firefox, Windows, iOS and Android.
