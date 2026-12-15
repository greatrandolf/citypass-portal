# UI test report: id-card-4x6

- **Date:** 2026-12-09. **Tester:** orchestrating session (web-first; no simulator).
- **Environment:** local dev server `http://localhost:8091` against the Firebase emulators, headless Chromium (Playwright). Script: `/private/tmp/claude-502/s/300695753205/scratchpad/c46/run.mjs` (refuses non-local hosts). It created one emulator-only test officer and one synthetic vendor (`CEB-VND-2026-9946`), and deleted both afterwards.
- **Method:** opened `/vendors/CEB-VND-2026-9946` (Profile & QR Pass View), screenshotted the preview, clicked **Print ID Card** with `window.print` stubbed, copied the print container's markup and stylesheet, and rendered it with print media emulation to a PDF and a screenshot.

| AC | Result | Evidence |
|---|---|---|
| AC1 page 4 × 6 in | PASS | Both PDFs: every page MediaBox `0 0 288 432` pt = 4 × 6 in. |
| AC2 one face per page, front then back | PASS | 1 vendor → 2 pages; each `.card` measures 384.02 × 576 CSS px (101.6 × 152.4 mm). `screenshots/new-print.png`, `screenshots/long-print.png`. |
| AC3 preview is 2:3 | PASS | `screenshots/new-preview.png`: the front preview is 4:6; the back (`new-preview-back.png`) matches. |
| AC4 no signatory name | PASS | The back on screen and in print ends with "OCM" and "(Office of the City Market)"; "Unique B. Enoc" is absent. |
| AC5 nothing clipped | PASS | No descendant of either face extends past its edges, for "TESTVENDOR, ALPHA B." and for a 41-character name ("MAXIMILIANO BARTOLOME DELACRUZ-VILLANUEVA"), which wraps to 2 lines. |
| AC6 same text order and QR payload | PASS (by tests) | Unit tests of `buildIdCardsHtml` (order and QR) pass; the test vendor had no QR token, so the print shows the placeholder. |

**Note:** printers must use 4 × 6 in paper at "Actual size" (100%).

## Revision 2 (2026-12-09): 100 × 150 mm, dark title, larger logo, lower details, larger "Cebu City Mayor"

Local portal (dev server on localhost:8091, emulators only, synthetic QA vendor `CEB-VND-2026-9946` seeded and deleted by the script). Print markup copied into a print-media page, rendered by Chromium and saved to PDF.

| Check | Result |
|---|---|
| PDF page size | 282.96 × 425.04 pt (99.8 × 149.9 mm; Chromium rounds the page to whole CSS px), 2 pages per vendor, front then back |
| Face size | 377.97 × 566.92 CSS px = 100 × 150 mm, front and back |
| Title colour | Near-black dark navy, readable on the pale front photo (r2-print.png) |
| Logo frame | 62.9 px printed (9.5 mm design × 1.7523 zoom), logo centred in its ring |
| Details lower | ID NO line starts lower; the white divider moves with it |
| "Cebu City Mayor" | 5.5 pt, visibly larger |
| Nothing clipped | Normal name: 26.6 px free above the footer. 41-character name on 2 lines plus a 2-line association: 1.05 px free, no element outside the face |
| Preview matches print | r2-preview.png vs r2-print.png |

Note: the first try (padding unchanged) pushed the QR tile ~2 mm into the bottom padding in the worst case, so the top padding (3 → 2 mm), photo gap (2.5 → 2 mm), divider gap and footer gap (2 → 1.5 mm) were tightened. Rechecked as above.

Result: PASS.

## Revision 3 (2026-12-09): black bold title with white shadow, larger logo

Same local setup and script as Revision 2 (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| Title | Near-black #0B1424, bold, white shadow; matches the user's sample (r3-preview-header.png, r3-print.png) |
| Logo frame | 69.5 px printed (10.5 mm × 1.7523), from 62.9 px; logo centred |
| Photo and below | Unchanged position (padTop 1.5 + logo 10.5 + gap 1.5 = 13.5 mm) |
| Nothing clipped | Normal: 26.56 px free; worst case (41-char 2-line name, 2-line association): 1.05 px free, no element outside the face |
| Page | 100 × 150 mm faces, 2 pages per vendor |

Result: PASS.

## Revision 4 (2026-12-09): bolder title, wider white shadow

Same local setup (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| ExtraBold loaded | `document.fonts.check('12px WixMadeforDisplay_800ExtraBold')` = true in the app |
| Print title face | In the app document under print media, `.title` resolves to `WixMadeforDisplay_800ExtraBold`, weight 800 |
| Screen glow | Computed `text-shadow`: white 0.95 at 2 px, 4 px and 8 px blur; halo visible over the roof (r4-preview-header.png) |
| Print glow | 5 no-blur white layers; halo visible (r4-print-header.png, rendered in a copied page, so the fallback face is shown there) |
| Layout | Unchanged: logo 69.5 px, normal 26.56 px free above the footer, nothing outside the face |

Result: PASS.

## Revision 5 (2026-12-09): soft print glow, larger logo, lower photo

Same local setup (emulators restarted; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| Print title glow | Even ring of 16 thin no-blur white layers; no 3D look (r5-print-header.png) |
| Screen glow | Unchanged: white 0.95 at 2, 4 and 8 px |
| Logo frame | 76.2 px printed (11.5 mm × 1.7523), from 69.5 px; centred |
| Photo | Starts 15 mm (design) from the top, 1.5 mm lower (r5-preview-top.png) |
| Nothing clipped | Normal 26.56 px free above the footer; worst case (41-char 2-line name, 2-line association) 1.05 px free, no element outside the face (r5-long-print.png) |

Result: PASS.

## Revision 6 (2026-12-09): print glow matches preview, lower divider

Same local setup (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| Print title glow | Smooth halo fading outward, no hard or jagged outline (r6-print-header.png); title colour #0B1424 |
| Blurred shadows | Confirmed again: macOS Quick Look draws Chromium's blurred-shadow PDF output as dark boxes, so print keeps zero-blur layers |
| White line | Lower under the business type (dividerTop 2 mm) (r6-print.png) |
| Nothing clipped | Normal: 26.63 px free above the footer; worst case (41-char 2-line name, 2-line association): 1.11 px free, no element outside the face (r6-long-print.png) |

Result: PASS.

## Revision 7 (2026-12-09): photo higher, white line lower

Same local setup (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| Photo | 0.75 mm (design) higher (r7-print.png) |
| White line | 2.75 mm below the business type; same place on the card (r7-print.png) |
| Print glow | Unchanged soft halo (r7-print-header.png) |
| Nothing clipped | Normal: 26.63 px free above the footer; worst case: 1.11 px free, no element outside the face (r7-long-print.png) |

Result: PASS.

## Revision 8 (2026-12-09): more space between the identity lines

Same local setup (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| Identity gaps | 0.7 mm between ID NO, NAME, association and business type, visibly roomier (r8-print.png) |
| White line | Still lower under the business type |
| QR tile | Unchanged size and padding |
| Nothing clipped | Normal: 26.88 px free above the footer; worst case (41-char 2-line name, 2-line association): 1.36 px free, no element outside the face (r8-long-print.png) |

Result: PASS.

## Revision 9 (2026-12-09): tighter QR tile, footer moved up

Same local setup (emulators only; synthetic vendor seeded and deleted).

| Check | Result |
|---|---|
| QR tile | 17.2 mm (0.6 mm padding), raised 0.8 mm (r9-print-footer.png) |
| Footer text | Issuer, "Cebu City Mayor" and Valid Until sit higher, their bottom 1.5 mm above the tile's bottom, fitting beside the QR |
| Preview | Same layout on the Profile & QR Pass View card |
| Nothing clipped | Normal: 26.88 px free; worst case (2-line name and association): 1.36 px free, no element outside the face (r9-long-print.png) |

Result: PASS.

## Revision 10 (2026-12-09): footer text aligned with the QR tile

| Check | Result |
|---|---|
| Alignment | The Valid Until line's bottom aligns with the QR tile's bottom (r10-print-footer.png) |
| QR tile | Unchanged: 17.2 mm, raised 0.8 mm |
| Nothing clipped | Normal: 26.88 px free; worst case: 1.36 px free, no element outside the face (r10-long-print.png) |

Result: PASS.

## Revision 11 (2026-12-10): larger title and logo

| Check | Result |
|---|---|
| Title | 8 pt, three lines (CEBU CITY FEDERATION / OF AMBULANT VENDORS / ASSOCIATION) on the preview in the card font (r11-preview.png) and in print (r11-print.png) |
| Logo | 15 mm, image fills the ring, 2 mm further left |
| Photo | 21 mm |
| Nothing clipped | Normal: 26.86 px free; worst case: 1.34 px free, no element outside the face (r11-long-print.png) |

Result: PASS.

## Revision 12 (2026-12-10): larger photo

| Check | Result |
|---|---|
| Photo | 23 mm, right under the logo row, more space above ID NO (r12-preview.png, r12-print.png) |
| Header and details | Same positions as Revision 11: free space unchanged (normal 26.84 px vs 26.86 px; worst case 1.33 px vs 1.34 px, rounding) |
| Nothing clipped | Worst case, no element outside the face (r12-long-print.png) |

Result: PASS.
