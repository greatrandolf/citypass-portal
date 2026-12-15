# Feature plan: id-card-4x6

## Request
"Please update the printable ID Card preview in printing as 4 by 6 as per the office of the market. Ms Unique said, to remove her name at the back portion."

Decisions confirmed by the user (2026-12-09):
- The **card itself** becomes 4 × 6 inches, portrait. The front and the back each print on their own 4 × 6 in page (not a front+back pair on one sheet).
- On the back, remove only the signatory's name ("Unique B. Enoc"). "OCM" and "(Office of the City Market)" stay.

## Approach
- The card design stays in its own mm units, so every element keeps its relative size and the Verifier OCR layout (two-line NAME rule, line order) is unchanged. Only the face's aspect ratio changes, from CR80 (54 × 85.6 mm, 0.631) to 2:3 (4 × 6 in, 0.667).
- The design face becomes 57.07 × 85.6 mm (width = 85.6 × 2/3). Widening rather than shortening keeps every vertical block where it is (no risk of the content overflowing the height) and gives the NAME a little more room.
- Print: `@page { size: 4in 6in; margin: 0 }`. Each face is one page, front then back, for each vendor in order. The face is scaled to exactly 101.6 × 152.4 mm with CSS `zoom` (152.4 / 85.6 ≈ 1.7804), so all mm and pt sizes scale together. The seal inset stays a whole device px after the zoom.
- The on-screen preview (`IdCard`, `IdCardBack`) follows `CARD_ASPECT_RATIO`, so it shows the 2:3 shape automatically.
- Remove `ID_CARD_BACK_SIGNATORY` from the printed back and the on-screen back.

## Files
- `src/constants/id-card-layout.ts` (card size, aspect, print size and scale)
- `src/utils/id-card-html.ts` (page size, one face per page, zoom, no signatory name)
- `src/components/IdCardBack/IdCardBack.tsx` (no signatory name)
- Tests: `src/utils/__tests__/id-card-html.test.ts`, `src/components/IdCardBack/__tests__/IdCardBack.test.tsx`, layout tests.

## Acceptance criteria
- **AC1** The printed document's page size is 4 in × 6 in, portrait, with no margin.
- **AC2** Every vendor prints as two pages, front then back. Each face fills its page exactly (101.6 × 152.4 mm). A batch of N vendors prints 2N pages, in the same vendor order, with no blank page at the end.
- **AC3** The on-screen card preview (front and back) has a 2:3 (4 × 6) shape, and the front and back previews still match the print layout.
- **AC4** The back of the card, on screen and in print, no longer shows "Unique B. Enoc". "OCM" and "(Office of the City Market)" are still shown.
- **AC5** All card content still fits inside the face with nothing clipped, at the longest supported name (the NAME stays on at most 2 lines), on the front and the back.
- **AC6** The QR code on the printed card still encodes the same payload, and the printed front still has the same text lines in the same order (the Verifier reads it the same way).
- **AC7** Gates pass: `npx jest --ci --selectProjects native`, `npx jest --ci --selectProjects web-router`, `npx tsc --noEmit`, `npx expo lint`, `npx expo export -p web` (to a scratch folder).

## Risks
- Printers must be set to 4 × 6 in paper and "Actual size" / 100% scale. Browser default "Fit to page" on Letter/A4 would shrink it.
- The official background images are drawn with `cover`, so a slightly wider face crops a little of their top/bottom. Check visually.

## Revision 2 (2026-12-09): 100 × 150 mm and front header tweaks

### Request
"Please update the Printable ID Card Preview size. 1. 100mm by 150mm 2. the Cebu City federation ambulant vendors association make it something dark blue look like black or black … 3. Then make the Logo a little bit more larger 4. From ID to business type including white-underline must move down a little bit. 5. Make the Cebu City Mayor a little larger."

### Approach
- Print face and page become 100 × 150 mm (still 2:3, so the on-screen preview shape and the design table are unchanged). `PRINT_CARD_SCALE` becomes 150 / 85.6. Native expo-print uses the same size in points (100 mm = 283.46 pt, 150 mm = 425.20 pt). Preview label: "100 × 150 mm • 300 DPI".
- Title colour: a near-black dark navy (`IdCardColors.title`, `#001A33`), with no dark text shadow (a dark shadow under dark text blurs it).
- CCFAVA logo frame larger (`sealSize` 8 → 9.5 mm, padding 0.3 → 0.2 mm, so the logo image grows ~26%).
- ID NO to business type, plus the divider, sit lower (`identityTop` 2.8 → 4 mm); the front fade follows the photo (`fadeStart`/`fadeRampEnd`).
- "Cebu City Mayor" 4.5 → 5.5 pt.
- To keep the worst case (2-line name and 2-line association) inside the face: top padding 3 → 2 mm, photo gap 2.5 → 2 mm, divider gap and footer gap 2 → 1.5 mm. The photo stays where it was (13.5 mm from the top).

### Acceptance criteria (Revision 2)
- **AC8** The printed page size is 100 mm × 150 mm, portrait, no margin; each face fills its page exactly; native print passes the same size in points. Replaces AC1's 4 × 6 in size; AC2's page count and order still hold.
- **AC9** The title "CEBU CITY FEDERATION OF AMBULANT VENDORS ASSOCIATION" is near-black dark navy on the preview and in print, and stays readable on the official front photo.
- **AC10** The logo frame is larger than before (9.5 mm design, from 8 mm) on the preview and in print, and the logo stays centred in its ring.
- **AC11** The ID NO, NAME, association, business type lines and the white divider start lower than before (`identityTop` 4 mm, from 2.8 mm), on the preview and in print.
- **AC12** "Cebu City Mayor" is larger (5.5 pt, from 4.5 pt) on the preview and in print.
- **AC13** AC5 and AC6 still hold: nothing clipped at the longest supported name, NAME on at most 2 lines, same QR payload and text order. Gates of AC7 pass.

## Revision 3 (2026-12-09): black bold title with a white shadow, larger logo

### Request
"1. Please update the Cebu City Federation of Ambulant Vendors Association black bold color with a white shadow based on this the attached image. 2. Please update the logo a little more larger 3. deploy to staging for cebu city seal and prod for ccfava"

### Approach
- Title: near-black (`IdCardColors.title` `#0B1424`), bold 700 (unchanged), with a white shadow (`IdCardColors.titleShadow`). Print: a no-blur white shadow (Apple's PDF engine draws blurred shadows as boxes); screen: a soft white glow like the sample.
- Logo frame 9.5 → 10.5 mm. To keep the photo and everything below in place: top padding 2 → 1.5 mm and photo gap 2 → 1.5 mm (photo still starts 13.5 mm from the top).
- Deploy: prod (Firebase + EAS) with the CCFAVA logo; staging with the Cebu City Seal for a print comparison, then restore CCFAVA locally.

### Acceptance criteria (Revision 3)
- **AC14** The title is near-black, bold, with a white shadow, on the preview and in print; printed shadows have no blur.
- **AC15** The logo frame is 10.5 mm (from 9.5 mm) on the preview and in print, centred in its ring; the photo position and everything below are unchanged.
- **AC16** AC5, AC6, AC7 and AC8 still hold (nothing clipped at the worst case, same text order and QR, gates pass, 100 × 150 mm pages).

## Revision 4 (2026-12-09): bolder title, wider white shadow

### Request
"Please update a little more bold and wider white shadow for the Cebu City Federation of Ambulant Vendors Association" (with a sample image).

### Approach
- Title font: Wix Madefor Display ExtraBold 800 (`FontFamilies.displayExtraBold`, loaded with the app fonts), on screen and in print (`font-weight: 800`).
- White glow. Screen (white at 0.95): radius 3 → 8 px; on web a 3-layer CSS glow (2, 4 and 8 px). Print: no blur allowed, so a halo of no-blur white layers (`TITLE_SHADOW_LAYERS_MM`, white at 0.9 to 0.4) around and below the glyphs.

### Acceptance criteria (Revision 4)
- **AC17** The title renders in the ExtraBold 800 face on the preview and in web print (the print `.title` resolves to `WixMadeforDisplay_800ExtraBold` 800 in the app document).
- **AC18** The title's white glow is wider than Revision 3 on the preview and in print; printed shadows still have no blur.
- **AC19** AC5–AC8 and AC15 still hold (layout and logo unchanged, nothing clipped, gates pass).

## Revision 5 (2026-12-09): soft print glow, larger logo, lower photo

### Request
"Please fix the printing preview there is too much 3D text white. please fix it similar to the printable ID CARD Preview" and "1. Please put add a little white shadow not to much shadow the would look like 3D. I want something similar to existing preview 2. Update a little more larger for Logo and move down a little bit the photo".

### Approach
- Print title glow: the Revision 4 layers sat mostly below the glyphs and read as 3D. Now an even ring of thin no-blur white layers on all sides (`TITLE_SHADOW_LAYERS_MM`: 8 at 0.07 mm / white 0.35, 8 at 0.14 mm / white 0.12), like the soft on-screen glow. The screen glow is unchanged.
- Logo frame 10.5 → 11.5 mm; photo gap 1.5 → 2 mm, so the photo sits 1.5 mm (design; 2.6 mm printed) lower. The fade follows (`fadeStart` 0.455, `fadeRampEnd` 0.495).
- To keep the worst case inside the face: bottom padding 3 → 2.5 mm, divider gap and footer gap 1.5 → 1 mm.

### Acceptance criteria (Revision 5)
- Note: AC20 replaces AC18's "wider in print" wording; the screen glow of AC18 still holds.
- **AC20** The printed title has a soft, even white glow (no layer offset more than 0.14 mm in any direction, all zero blur), not a 3D look, similar to the on-screen preview.
- **AC21** The logo frame is 11.5 mm and the photo starts 15 mm from the top (from 13.5 mm), on the preview and in print.
- **AC22** AC5–AC8 still hold (nothing clipped at the worst case, same text order and QR, gates pass, 100 × 150 mm pages).

## Revision 6 (2026-12-09): print title glow matches the preview, lower divider

### Request
"1. Please fix the fonts color and shadowing, printing preview is not following to printable card preview see the attached. 2. Please move down more a little for the white-underline next to business type" (screenshot: the printed title had a hard, jagged white outline; the preview has a soft glow).

### Approach
- Print glow: dense rings of faint no-blur white layers (6 rings, 0.06 to 0.36 mm, 16 directions each, white 0.2 fading to 0.03 outward) that blend into a smooth halo like the on-screen blur. Still no blurred shadow in print: a Chromium PDF opened in macOS Preview/Quick Look draws blurred shadows as boxes (seen again in this cycle on the on-screen back text). Title colour and font unchanged (#0B1424, ExtraBold 800).
- White line (divider) under the business type: `dividerTop` 1 → 2 mm. To keep the worst case inside the face: `identityGap` 0.5 → 0.33 mm, `padBottom` 2.5 → 2 mm.

### Acceptance criteria (Revision 6)
- **AC23** The printed title's white glow is a smooth halo that fades outward (dense even rings, each layer faint, zero blur), with no hard outline, matching the preview; colour and font as in the preview.
- **AC24** The white line sits lower under the business type (`dividerTop` 2 mm, from 1 mm), on the preview and in print.
- **AC25** AC5–AC8 still hold (nothing clipped at the worst case, same text order and QR, gates pass, 100 × 150 mm pages).

## Revision 7 (2026-12-09): photo a little higher, white line lower

### Request
"Please move up a little more for photo so you can move down a little the white underline"

### Approach
- Photo gap under the header 2 → 1.25 mm (photo 0.75 mm higher; 1.3 mm printed). Everything from ID NO down moves up with it.
- White line gap under the business type 2 → 2.75 mm, so the line keeps its place on the card and sits further below the business type. The fade follows the photo (`fadeStart` 0.445, `fadeRampEnd` 0.488).

### Acceptance criteria (Revision 7)
- **AC26** The photo starts 0.75 mm (design) higher than in Revision 6 (14.25 mm from the top), and the white line is 2.75 mm below the business type, on the preview and in print.
- **AC27** AC5–AC8 and AC23 still hold (worst case fits, text order and QR unchanged, gates pass, 100 × 150 mm pages, soft print glow).

## Revision 8 (2026-12-09): more space between the identity lines

### Request
"Please add a little more space between id and name, name and association and also association and business type."

### Approach
- `identityGap` 0.33 → 0.7 mm (each of the 3 gaps; +1.11 mm in all).
- To keep the worst case inside the face: white line gap 2.75 → 2.5 mm (the line still ends up ~0.86 mm lower than before), footer gap 1 → 0.6 mm, bottom padding 2 → 1.5 mm (2.6 mm printed). The QR tile and its white padding (the QR quiet zone) are unchanged.

### Acceptance criteria (Revision 8)
- **AC28** The gaps between ID NO and NAME, NAME and association, and association and business type are 0.7 mm (from 0.33 mm), on the preview and in print.
- **AC29** AC5–AC8 still hold (worst case fits, text order and QR unchanged, QR tile padding unchanged, gates pass, 100 × 150 mm pages).

## Revision 9 (2026-12-09): tighter QR tile, footer moved up

### Request
"1. Please update the QR Code background white tighter remove a little white space. 2. And then move up a little from mayor's name, cebu city mayor and valid until: date. The idea is to fit-in". Then: "move up the QR Code a little bit more. for the spacing".

### Approach
- `qrTilePadding` 1 → 0.6 mm (the tile is 17.2 mm, from 18 mm). The QR keeps its 1-module quiet zone inside the SVG, so the white margin around the code is still ~0.6 mm plus one module.
- `qrBottom` 0.8 mm: space under the QR tile (raised).
- `metaBottom` 1.5 mm: the issuer, "Cebu City Mayor" and Valid Until sit 1.5 mm above the tile's bottom edge (column padding = `qrBottom + metaBottom` = 2.3 mm), fitting beside the QR.
- The same constants drive the preview (`IdCard` styles) and print (`buildIdCardsHtml`).

### Acceptance criteria (Revision 9)
- **AC30** The QR tile's white padding is 0.6 mm (tile 17.2 mm) on the preview and in print; the QR stays 16 mm with its quiet zone.
- **AC31** The QR tile has 0.8 mm under it, and the footer text's bottom sits 1.5 mm above the tile's bottom (2.3 mm column padding), on preview and print.
- **AC32** AC5–AC8 still hold (the worst case fits, nothing clipped, 100 × 150 mm pages, gates pass).

## Revision 10 (2026-12-09): footer text aligned with the QR tile

### Request
"Move down a little bit the mayor's name, cebu city mayor and valid date should align with QR Code"

### Approach
- `metaBottom` 1.5 → 0: the footer column's bottom padding equals `qrBottom` (0.8 mm), so the Valid Until line's bottom aligns with the raised QR tile's bottom edge. QR tile unchanged (Revision 9).

### Acceptance criteria (Revision 10)
- **AC33** On preview and print, the footer text (issuer, "Cebu City Mayor", Valid Until) is 1.5 mm lower than Revision 9, its bottom aligned with the QR tile's bottom (column padding 0.8 mm = `qrBottom`).
- **AC34** AC30 and AC32 still hold (tile 17.2 mm raised 0.8 mm, worst case fits, gates pass).

## Revision 11 (2026-12-10): larger title and logo (Mayor's comments)

### Request
Mayor's feedback (relayed): the CCFAVA title should be as prominent as the name, and the logo significantly bigger, space permitting. User: shrink the photo a little to make room. Then, iterating on the preview: the logo should fill its circle; the title only "a little larger" than before; "CEBU CITY FEDERATION" / "OF AMBULANT VENDORS" / "ASSOCIATION" lines; logo and title further left; title as large as fits next to the logo.

### Approach (final values)
- Title 6.5 → 8 pt (`titlePt`), line height 1.2 → 1.05, fixed lines `ID_CARD_TITLE_LINES` (CEBU CITY FEDERATION / OF AMBULANT VENDORS / ASSOCIATION), `<br>` in print and `\n` on screen. 8 pt is the largest size where line 2 still fits beside the logo in the card font; the 10 pt name size does not fit beside a large logo (5 lines).
- Logo 11.5 → 15 mm (`sealSize`), inner padding 0.2 → 0 (the image fills its ring), 2 mm further left (`sealShiftLeft`), title gap 2 → 0.5 mm (`headerGap`).
- Photo 24 → 21 mm (`photoSize`); space under the photo 4 → 3.5 mm (`identityTop`) to keep the worst case inside the face.

### Acceptance criteria (Revision 11)
- **AC35** The title prints and previews at 8 pt on exactly three lines: CEBU CITY FEDERATION / OF AMBULANT VENDORS / ASSOCIATION.
- **AC36** The logo is 15 mm, fills its ring (no inner padding), sits 2 mm further left, with a whole-pixel inset in print.
- **AC37** The photo is 21 mm; the worst case (2-line name and association) fits with nothing clipped; QR, footer and earlier revisions unchanged; gates pass.

## Revision 12 (2026-12-10): larger photo, nothing else moves

### Request
"make the photo a little bit larger without moving the logo text and details below", then "move the photo up a little, away from the ID, closer to the logo text".

### Approach
Photo 21 → 23 mm (`photoSize`). The 2 mm comes from the gaps around it: header-to-photo `heroGap` 1.25 → 0 (photo right under the logo row) and photo-to-ID `identityTop` 3.5 → 2.75 mm. heroGap + photoSize + identityTop stays 25.75 mm, so the header and everything from ID NO down keep their positions.

### Acceptance criteria (Revision 12)
- **AC38** The photo is 23 mm, directly under the logo row (no gap), 2.75 mm above ID NO.
- **AC39** The header and the ID/details/footer positions are unchanged from Revision 11 (the sum of the three values is unchanged); the worst case still fits with nothing clipped; gates pass.
