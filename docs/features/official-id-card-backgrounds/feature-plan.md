# Feature plan: official-id-card-backgrounds

## Request
Use the city's official backgrounds for the CR80 portrait vendor ID card (`assets/images/id-card/card-front.webp` for the front, `card-back.jpg` for the back, both 591x1004, no blue fade) and lay the front out like `reference/official-front-mockup.webp`. The on-screen preview (`IdCard`, `IdCardBack`) and the printed card (`buildIdCardsHtml`) must match. Every field the Verifier OCR reads must stay printed and legible. The issuer becomes "Nestor Dionson Archival Sr.".

## Open questions
- **Front legibility on the pale photo.** `card-front.webp` is already washed light, and the user asked for white text with only a subtle dark shadow and no fade. White and gold text on a pale photo has low contrast for both people and OCR. The plan uses a stronger-than-subtle shadow (below). If the test print does not scan in the Verifier, the user must decide whether a small dark scrim behind the text rows is acceptable. That is a design change, so do not add one without asking.
- **ID NO position (deviation from the mockup).** The mockup puts `ID NO:` in the lower-left, under the photo. The Verifier cannot read that order (see "Verifier compatibility"), so this plan moves `ID NO:` to the top of the right-hand column, above the NAME. "Valid Until" takes the mockup's lower-left slot. If the user wants the exact mockup position, the Verifier's `parseCardText` must change. That is out of scope here.

## Verifier compatibility (`citypass/src/utils/card-ocr.ts`)
How `parseCardText` reads the card:
- The anchor is the line with `ID NO` (or with the Vendor ID, if the label and the number come out as two lines; `anchor = max(idIndex, labelIndex)`). **Only lines after the anchor** can become the name, association or business type.
- Details stop at the first line that matches `MAYOR` or the "Valid Until" label. When the stop is the MAYOR line, the line just above it (the issuer) is dropped too.
- `splitDetails` expects this order: **NAME** (the lines of the first ML Kit block), then **association** (every line in between), then **business type** (the last line).
- The parser does not sort the blocks. It relies on ML Kit's top-to-bottom block order.

**The exact mockup order does not work.** NAME and business type sit to the right of the photo, above `ID NO` in the lower row. They would come before the anchor and be dropped. `fullName` would be null, so `isReadingComplete` would be false and the Verifier could never check the card. Putting the association under the business type would also break it: `splitDetails` would read the association's last line as the business type.

**The layout this plan uses, which works with no Verifier change.** Reading order from top to bottom:
1. Header: seal + title. These come before the anchor and are ignored.
2. Middle row: the photo box on the left. The right column, vertically centred, holds `ID NO: <id>`, then NAME, then association (small), then BUSINESS TYPE.
3. Lower row: `Valid Until: Mmm DD, YYYY` on the left (this ends the details) and the QR tile on the right (filtered as noise).
4. Bottom, centred: the issuer, then "Cebu City Mayor".

Notes on this layout:
- The ID line may wrap between "ID NO:" and the number in the narrow column. The parser handles that through `labelIndex`.
- The photo-box initials sit beside the details. `dropPhotoInitials` already handles initials before or after the name.
- Risk: `MAX_NAME_LINES = 2`. With no photo, a name printed on 3 or more lines whose initials block comes first can lose the name (rule R2). The name size tiers (step 2) keep names up to 30 characters on at most 2 lines.

**Issuer string.** `ID_CARD_ISSUER` is not matched anywhere in the Verifier or the backend:
- `grep` finds "Archival" only in Verifier test fixtures and docs.
- `citypass-backend/functions/src` has no match for issuer/mayor.
- The Verifier finds the footer through `/\bMAY[O0]R\b/` and drops the line above it, so the new text needs no code change.

The issuer must print on one line (`nowrap`), so that "Sr." never becomes a separate OCR line.

## Architecture notes
- **Reuses:**
  - `expo-image` `Image` (`contentFit="cover"`, `contentPosition="top"`)
  - `BrandMark` (the seal)
  - `InitialsAvatar`
  - `QrCode` / `qrSvgMarkup`
  - `isEmbeddableImage`, which already allows webp
  - The `onLayout` width measurement already in `IdCard`
  - The `minHeight: frontHeight` pattern in the callers
- **New:** `src/constants/id-card-layout.ts`. One table of card dimensions in mm and font sizes in pt, used by both the print CSS (as `mm`/`pt`) and the screen. On screen, `px = mm * cardWidth / 54`, and pt values are first converted to mm (`× 0.3528`). Screen and print then match at any width from 280 to 420 px. This replaces the current `compactStyles` / `COMPACT_CARD_WIDTH` / `COMPACT_BACK_WIDTH` switch.
- **Removed:**
  - `CardFade`, `IdCardBackFade`, `CARD_FADE_CSS`, `ID_CARD_SUBTITLE`
  - The old `card-background.jpg` and `ID_CARD_BACKGROUND`
  - The duplicate subtitle in print. It is identical to the title and is already commented out on screen.

### Front layout (print, mm; 54 x 85.6, 3 mm side padding)
| Element | Spec |
|---|---|
| Header | Seal 13 mm round (about 24% of the width). Title 6.5pt bold white, 3 lines, left-aligned, to the right of the seal. |
| Middle row | Gold-framed photo 24 mm square (about 44%): border 1 mm `accent`, radius 2.5 mm, top 18 mm. Right column (about 21 mm wide), vertically centred: `ID NO:` 5pt bold + number mono bold 5pt; NAME bold white, size tier 10 / 8 / 6.5pt by length (at most 12 / 22 / longer characters); association 4.8pt bold white (may wrap to 2 lines); business type 5pt bold white upper case. |
| Lower row | Left: `Valid Until:` 5pt + date mono bold. Right: white QR tile 21.6 mm (40%), radius 2 mm, QR about 19 mm. |
| Footer | Centred at the bottom: issuer 7pt bold `accent`, `nowrap`; "Cebu City Mayor" 5.5pt bold white. |
| Text shadow | All white and gold text: `0 0.2mm 0.5mm rgba(0,0,0,0.6)` in print. On screen: offset {0,1}, radius 3, the same color (`IdCardColors.textShadow`). |

### Back layout
Same content and order as today.
- All text is navy `#00274A` (light `primary`), with no shadow on the flat blue. Contrast on `#87CEF5` is about 8.8:1, which passes AA and AAA.
- Write-in lines are solid navy (contrast above 3:1).
- Content starts at about 16% of the card height (about 13.5 mm in print), so the top of the chapel photo (dome and cross) stays clear.
- Text that overlaps the lower part of the photo band (the emergency block, top 30%) gets a light halo, `0 0 0.6mm rgba(255,255,255,0.85)`, for legibility.
- Old colors and why they go: white is 1.7:1 and gold `#FEB64F` fails, so both are dropped on the back.

### Theme tokens (`IdCardColors`)
- **Keep:** `text` (white), `accent` (gold), `seal`, `ring`, the qr* tokens, `border`.
- **Add:**
  - `frontBase: '#0F3F7C'`: the fallback when the image is missing, so white text stays legible
  - `backBase: '#87CEF5'`
  - `backText: '#00274A'`
  - `textShadow`
  - `backTextHalo`
- **Replace:** `writeInLine` with navy.
- **Remove:** `base`, `mutedText`, `divider`, `backTextShadow`, if nothing else uses them (grep first).
- The card colors are fixed, so light and dark app themes render the same card.

## Affected areas
- **Screens:**
  - `VendorRegistration/IdCardPreviewPanel`: drop the `photoSize` prop on `IdCard`.
  - `VendorPass/VendorPassScreen`: no API change, re-verify.
  - `AddVendorDialog`, through `compactCard`: re-verify.
- **Components:** `IdCard` (new layout, front background, no fade, proportional sizes), `IdCardBack` (back background, navy text, no fade, proportional sizes).
- **Hooks / services / types:**
  - `use-vendor-workspace.tsx` `printCards`: load both images.
  - `card-background.ts` / `.web.ts`: load front and back. The native path must use the asset's real MIME type; it hard-codes `image/jpeg` today, and the front is webp.
  - `services/index.ts` export.
  - `id-card-html.ts`: `IdCardHtmlOptions` gets `frontBackgroundUri` and `backBackgroundUri`; there are two CSS vars, each embedded once.
- **Navigation:** none.
- **APIs:** none. The backend is unchanged. The Verifier code is unchanged (one test-only fixture is optional, see step 9).

## Dependencies and risks
- **Packages:** none new.
- **Native / dev build needed:** no.
- **Expo docs (SDK 58, `expo ~58.0.26`):** before coding, the developer must check these pages. This planner session had no web access, so they were not fetched.
  - https://docs.expo.dev/versions/v58.0.0/sdk/image/ for `contentFit`, `contentPosition` and webp on web
  - https://docs.expo.dev/versions/v58.0.0/sdk/asset/ for `Asset.fromModule().downloadAsync()` and `asset.type`
  - https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/ for `File#base64()`
  - https://docs.expo.dev/versions/v58.0.0/sdk/print/ for how HTML images are handled
- **Risks:**
  - White and gold text on the pale front photo has low contrast. Mitigation: the shadow, plus a real test print scanned with the Verifier (see Open questions).
  - The right column is narrow (about 21 mm). Long names and associations wrap. The print face is a fixed 85.6 mm with `overflow: hidden`, so if the middle row grows too much, the footer can be clipped. Mitigation: the name size tiers, and a long-text AC.
  - On screen, react-native-web uses CSS `aspect-ratio`, so content can grow the box. On native, Yoga clips. The front is sized to fit by design. The back keeps `minHeight = front height`.
  - At a 280 px width, the smallest proportional text (4.8pt) is about 8.8 px on screen. That is acceptable for a scale preview of the physical card. Do not add a minimum that changes the layout.
  - The front webp in print: Chrome (web print) and iOS/Android WebViews render webp data URIs. Confirm with the expo-print docs.
  - Pre-existing test drift: `IdCard.test.tsx` expects `ID_CARD_TITLE === 'CEBU CITY HALL — CITYPASS'`, but the constant is the federation name. Fix it as part of the test update.

## Implementation steps
1. **Assets and tokens.**
   - In `id-card-assets.ts`: replace `ID_CARD_BACKGROUND` with `ID_CARD_FRONT_BACKGROUND` (card-front.webp) and `ID_CARD_BACK_BACKGROUND` (card-back.jpg), and delete `card-background.jpg`.
   - In `theme.ts`: update `IdCardColors` as listed above and remove `IdCardBackFade`.
2. **Shared layout table.**
   - Add `src/constants/id-card-layout.ts`. It holds the mm/pt values from the front and back specs, plus `cardNameSizePt(name)` (the size tiers) and `cardScale(widthPx)` (px per mm).
   - Add a unit test for the tiers and the scale (`54 mm → widthPx`).
3. **Print HTML.**
   - In `id-card-html.ts`: set `ID_CARD_ISSUER = 'Nestor Dionson Archival Sr.'`, and remove `ID_CARD_SUBTITLE` and `CARD_FADE_CSS`.
   - Change the options to `{ frontBackgroundUri, backBackgroundUri }`, emitting `--card-front` and `--card-back` (each only when embeddable). `.card` uses `background-color: frontBase` and `background-image: var(--card-front)`; `.back` uses `backBase` and `var(--card-back)`. Both use `background-size: cover; background-position: top center`, with no gradient.
   - Rebuild the front markup in the order from "Verifier compatibility". Add the text shadows. Make the back text navy, with the halo on `.ice`.
4. **Loaders.**
   - In `card-background.ts` / `.web.ts`: export `loadCardBackgroundDataUris(): Promise<{ front: string | null; back: string | null }>`. Each side is cached separately, and a failure of one side does not block the other.
   - The native MIME type comes from the asset type (`webp` → `image/webp`, `jpg` → `image/jpeg`).
   - Update `services/index.ts`, and update `use-vendor-workspace.tsx` to pass both URIs.
5. **On-screen front (`IdCard`).**
   - Use `ID_CARD_FRONT_BACKGROUND` as a full-face cover, with no `CardFade`.
   - Add `aspectRatio: 54 / 85.6` to the card.
   - Store the measured width in state (default 360 before layout). Derive every size from `id-card-layout.ts`: seal, photo, QR size, fonts, gaps.
   - Implement the new row structure. Keep the testIDs (`id-card-vendor-id`, `id-card-name`, `id-card-association`, `id-card-business-type`, `id-card-valid-until`, `id-card-issuer`, `id-card-issuer-title`, `id-card-qr-tile`, `id-card-photo-frame`, `id-card-background`). Remove `id-card-divider` and add `id-card-details`.
   - Remove the `photoSize`/`qrSize` props, `compactStyles` and `COMPACT_CARD_WIDTH`, and remove `CardFade` from `index.ts`.
6. **On-screen back (`IdCardBack`).**
   - Use `ID_CARD_BACK_BACKGROUND` cover, with no fade, and `aspectRatio: 54 / 85.6` as the minimum (callers still pass `minHeight`).
   - Make the text navy, use proportional sizes, set the top offset to 16%, and add the halo on the emergency block.
   - Remove `compactStyles` and `COMPACT_BACK_WIDTH`.
7. **Callers.** In `IdCardPreviewPanel`, drop `photoSize={compactCard ? 120 : 160}`, and keep `compactCard` only if it still drives the panel layout. Check `VendorPassScreen` and `AddVendorDialog` at 280, 360 and 420 px.
8. **Unit tests.** Update `IdCard.test.tsx`, `IdCardBack.test.tsx`, `id-card-html.test.ts`, `card-background.test.ts`, `print.web.test.ts`, and the `IdCardPreviewPanel` / `VendorRegistration` tests. Add tests for:
   - the background sources
   - the missing fade
   - the detail order (ID before name before association before business type before Valid Until before issuer)
   - the issuer text
   - the navy back colors
   - the two CSS vars embedded once each
   - the webp MIME type
   - a one-side loader failure
9. **(Optional, test-only, needs the orchestrator's OK because it is in `citypass/`.)** Add a `card-ocr.test.ts` fixture with the new line order:
   `['OFFICIAL SEAL', 'CEBU CITY FEDERATION OF', …, 'ID NO:', 'CEB-VND-2026-0418', 'ALPHA TESTVENDOR', 'TEST VENDORS', 'ASSOCIATION', 'DRY GOODS', 'Valid Until: Nov 24, 2027', 'Nestor Dionson Archival Sr.', 'Cebu City Mayor']`
   It must parse every field. Also add a fixture where the photo initials "AT" come between the ID and the name. No change to `card-ocr.ts`.
10. **Checks.** Run `npx tsc --noEmit`, `npx expo lint` and `npx jest` from `citypass-portal/`, then do the web visual QA at http://localhost:8091.

## Acceptance criteria
**On-screen front**
- AC1: Given the Vendor Registration preview (front side), when it renders, then the background is `card-front.webp`, covering the whole face top-aligned, with no SVG gradient or overlay anywhere in the card (`id-card-background` source = `ID_CARD_FRONT_BACKGROUND`, and no `LinearGradient` in the tree).
- AC2: Given a vendor with a photo and an issued QR, when the front renders, then from top to bottom it shows:
  - the seal (left) and the 3-line white title (right)
  - the gold-framed square photo on the left, about 44% of the card width (±3%)
  - on the right, vertically centred: `ID NO: <id>`, NAME, association, BUSINESS TYPE
  - `Valid Until: Mmm DD, YYYY` on the left with a white rounded QR tile of about 40% width (±3%) on the right
  - "Nestor Dionson Archival Sr." in gold and "Cebu City Mayor" in white, centred at the bottom
- AC3: Every white or gold text element on the front has a dark text shadow using `IdCardColors.textShadow` (checked in the tests).
- AC4: The front's measured height/width ratio is 85.6/54 (±1%) at card widths of 280, 360 and 420 px. All text and the QR stay inside the face with no clipping, also for the name "MARIA VICTORIA F. GALLARDO OSMENA" and the association "PLAZA SUGBO VENDORS ASSOCIATION".

**On-screen back**
- AC5: Given the back side, when it renders, then the background is `card-back.jpg` cover, with no fade. The emergency contact, "ID Terms of Use" with 3 bullets, and "Unique B. Enoc / OCM / (Office of the City Market)" all show in the same order as before.
- AC6: Every back text color is `IdCardColors.backText` (`#00274A`), at least 4.5:1 on `#87CEF5`. No back text is white or `#FEB64F`. The emergency block's first line starts at 15% or more of the card height. Text over the photo band has the light halo.
- AC7: The back has the same width and height as the front in the preview panel and on VendorPassScreen, at 280, 360 and 420 px.

**Printed**
- AC8: `buildIdCardsHtml` with both URIs embeds each image exactly once (`--card-front` and `--card-back` each declared once, and each base64 payload appears once). `.card` uses `var(--card-front)` and `.back` uses `var(--card-back)`, both `cover` / `top center`. The output contains no `linear-gradient` and no `CARD_FADE`.
- AC9: Printed front markup order: `.id` before `.name` before `.association` before `.business` before `.valid` before `.issuer` before `.issuer-title`. The QR is about 19 mm. The issuer text is `Nestor Dionson Archival Sr.` with `white-space: nowrap`. The title prints once (no subtitle).
- AC10: Printed back: every text rule uses `IdCardColors.backText`. Faces stay `54mm x 85.6mm`, with one `@page { size: 110mm 85.6mm; margin: 0; }`.
- AC11: Given a missing or invalid URI for a side, that side prints on its fallback color (front `frontBase`, back `backBase`) with no `url(`. A hostile URI is never embedded.
- AC12: Given web print or Export PDF at http://localhost:8091, when a single card or a batch prints, then the PDF faces show the official front and back images edge to edge, and match the on-screen preview's layout and colors (visual comparison).
- AC13: `loadCardBackgroundDataUris` resolves `image/webp` for the front and `image/jpeg` for the back, on web and native. When one side fails, it returns null for that side only and retries that side on the next call.

**Verifier compatibility**
- AC14: The front prints every OCR field (`ID NO: <vendorId>`, NAME, association, business type, issuer + "Cebu City Mayor", `Valid Until: Mmm DD, YYYY`), in the reading order from "Verifier compatibility", with no change to `citypass/src/utils/card-ocr.ts`. With step 9, `parseCardText` on that line order returns all five fields.
- AC15: A name of 30 characters or fewer prints on at most 2 lines (the `cardNameSizePt` tier test plus the visual check).
- AC16: A test print (or a PDF on screen) scanned with the CityPass Verifier reads the Vendor ID, name, association, business type and expiry. If it fails, the scan result is reported against the Open question. It is not marked as passed.

**Themes, scope, quality**
- AC17: With the app in light and in dark theme, the front and back render with identical colors (the card uses only `IdCardColors`).
- AC18: `ID_CARD_BACKGROUND`, `CardFade`, `IdCardBackFade`, `ID_CARD_SUBTITLE`, `compactStyles` (IdCard/IdCardBack) and `card-background.jpg` no longer exist (grep returns nothing in `src/`).
- AC19: In `citypass-portal/`, `npx tsc --noEmit`, `npx expo lint` and `npx jest` all pass.

## Expected changed files
- `citypass-portal/assets/images/id-card/card-background.jpg` (deleted)
- `citypass-portal/src/constants/id-card-assets.ts`
- `citypass-portal/src/constants/id-card-layout.ts` (new)
- `citypass-portal/src/constants/__tests__/id-card-layout.test.ts` (new)
- `citypass-portal/src/constants/theme.ts`
- `citypass-portal/src/components/IdCard/IdCard.tsx`
- `citypass-portal/src/components/IdCard/styles.ts`
- `citypass-portal/src/components/IdCard/index.ts`
- `citypass-portal/src/components/IdCard/__tests__/IdCard.test.tsx`
- `citypass-portal/src/components/IdCardBack/IdCardBack.tsx`
- `citypass-portal/src/components/IdCardBack/styles.ts`
- `citypass-portal/src/components/IdCardBack/__tests__/IdCardBack.test.tsx`
- `citypass-portal/src/utils/id-card-html.ts`
- `citypass-portal/src/utils/__tests__/id-card-html.test.ts`
- `citypass-portal/src/services/card-background.ts`
- `citypass-portal/src/services/card-background.web.ts`
- `citypass-portal/src/services/index.ts`
- `citypass-portal/src/services/__tests__/card-background.test.ts`
- `citypass-portal/src/services/__tests__/print.web.test.ts`
- `citypass-portal/src/hooks/use-vendor-workspace.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/IdCardPreviewPanel.test.tsx` (and any other VendorRegistration test that asserts card sizes)
- Optional, test-only, step 9: `citypass/src/utils/__tests__/card-ocr.test.ts`

## Revision 2 (user direction)

The user's direction: "1. Update the fonts at the back. here's the sample. 2. Revert it back to the previous details and working scanning. 3. Keep the new background both front and back."

### What changes
- **Front:** the mockup layout (photo with the details beside it, Valid Until beside the QR, issuer centred at the bottom) is dropped. The pre-feature layout that scanned correctly comes back, on screen and in print: seal + title header, the centred gold-framed photo (24 mm), then `ID NO: <id>`, NAME, association and business type (gold), all centred over the full card width, a divider, and the footer with the issuer (gold), "Cebu City Mayor" and `Valid Until: <date>` on the left and the QR tile (16 mm QR, 18 mm tile) on the right.
- **Front background:** `card-front.webp` stays edge to edge. The old blue fade over the whole card does not come back. A light translucent navy fade (`frontBase`, from 0 at 45% of the card height to 0.6 at the bottom edge) sits behind the lower half only, where the details and footer sit over the busy, pale photo. All front text stays white or gold with the dark text shadow.
- **Name:** spans the full card width (48 mm) at the pre-feature 10 pt. `cardNameSizePt` stays only as a safeguard: it shrinks a name (not below 6 pt) only when its even 2-line split does not fit the full width, which no real vendor name needs. A hyphen inside a word is followed by an invisible word joiner (U+2060), so "DINI-AY" wraps at a space as one word.
- **Back:** content and the `card-back.jpg` background stay. The fonts and colours follow the user's sample: Poppins (`@expo-google-fonts/poppins`, 400, 400 italic, 600, 700, registered in `APP_FONTS`), white text and gold (`IdCardColors.accent`) headings with a subtle dark text shadow, no navy text. The emergency block sits over the photo band (top ~30%).
- **Kept:** CR80 ratio, separate front/back data URIs and loaders, the one-line issuer "Nestor Dionson Archival Sr.", the print font fix (registered family names first, `font-synthesis: style`), and the flip button under the card.

### Acceptance criteria (replace AC1, AC2, AC4, AC6, AC8, AC9, AC10, AC15 above; the rest still apply)
- R2-AC1: The front background is `card-front.webp` (cover, top-aligned). The only overlay is the lower-half navy fade (starts at 45% or lower, opacity at most 0.6); the top half shows the photo untouched.
- R2-AC2: The front reads top to bottom: title, photo, `ID NO: <id>`, NAME, association, business type, divider, issuer, "Cebu City Mayor", `Valid Until: <date>`, with the QR tile right of the footer text. ID, NAME, association and business type are centred over the full card width. Same on screen (`IdCard`) and in print (`cardHtml`).
- R2-AC3: Every white or gold front text has the dark text shadow (`IdCardColors.textShadow`).
- R2-AC4: The front keeps the CR80 ratio at 280, 360 and 420 px, and all text and the QR stay inside the face, also with a 2-line name, a 2-line association and "CELLPHONE ACCESSORIES".
- R2-AC5: Every vendor name of 30 characters or fewer, including "AMORA, CONSOLACION ABADIANO" and "RANDOLF OMALSA DINI-AY", shows on at most 2 lines on screen at card widths 280/360/420 px and in print, at 6 pt or more in print (measured in the browser).
- R2-AC6: The back uses Poppins for every text: the emergency label Regular white centred (wraps to 2 lines), the emergency name Bold white upper case, address and number Regular white, "ID Terms of Use" SemiBold gold centred, bullets Regular white, left-aligned, with white dots and 2.2 mm between bullets, signatory name SemiBold gold, "OCM" SemiBold white, "(Office of the City Market)" Italic white. Every back text has the subtle dark shadow (`IdCardColors.backTextShadow`). Write-in lines are white. No navy text.
- R2-AC7: The back's emergency block starts over the photo band (top padding at most 10% of the card height) and ends at about 30% of the height with a full contact.
- R2-AC8: Print uses the registered family names first (`Poppins_400Regular`, `Poppins_600SemiBold`, `Poppins_700Bold`, `Poppins_400Regular_Italic` on the back; the app faces on the front), with `font-synthesis: style`. Each background is embedded once; the only `linear-gradient` in the print HTML is the front's lower-half fade.
- R2-AC9: `parseCardText` reads all five fields from the restored line order, and the existing `citypass` card-ocr tests pass with no change to `citypass/`.
- R2-AC10: `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass in `citypass-portal/`.

## Revision 3 (user direction)

The user's direction: "Please add a little darker on the background so that Texts will be capture clearly" (the Verifier camera OCR reading the printed card, and people reading it).

### What changes
- **Tint on both faces:** a flat dark navy layer over the whole background image, front and back, on screen (`IdCard`, `IdCardBack`: an absolute `View`, `id-card-tint` / `id-card-back-tint`) and in print (`id-card-html.ts`: `background-image: linear-gradient(<tint>, <tint>), var(--card-front|--card-back)`, declared once per face in the stylesheet). One colour and one opacity for all four: `IdCardColors.tint` = `#00274A` (the theme's dark navy, `light.primary`) at `CARD_TINT_OPACITY` = **0.35** (`src/constants/id-card-layout.ts`). The print tint is only drawn over an official background (the fallback colours stay as before).
- **Front fade retuned:** the lower-half fade stays (`#0F3F7C`, from 45% of the height) above the tint, its bottom opacity lowered from 0.6 to **0.45**, so the bottom edge is about as dark as before (1 - 0.65 x 0.55 = 64% navy vs 60%).
- Unchanged: layout, fonts, text colours and shadows, the photos, OCR line order.

### Contrast (white text vs the background behind it)
Measured in the browser on the running portal (vendor CEB-VND-2026-0069 with a typed emergency contact): text hidden, mean relative luminance of the background pixels under each text line, white contrast = 1.05 / (L + 0.05). Screen (1440 px page) and print agree within 0.15.

| Area | Before | After (screen / print) |
|---|---|---|
| Front title | 2.7:1 | 4.8:1 / 4.8:1 |
| Front ID, NAME, association, business | 3.9:1 | 6.1:1 / 6.1:1 |
| Front footer (issuer, title, Valid Until) | 5.1:1 | 6.3:1 / 6.5:1 |
| Back emergency block | 2.1:1 | 3.9:1 / 3.9:1 |
| Back terms | 1.7:1 | 3.3:1 / 3.3:1 |
| Back signatory | 1.7:1 | 3.3:1 / 3.3:1 |

Gold (`#FEB64F`) vs the same backgrounds: front business type 2.2:1 to 3.5:1, front issuer 2.9:1 to 3.6:1, back headings (terms title, signatory) 1.0:1 to 1.9:1; the dark text shadow keeps outlining every glyph. The front meets about 4.5:1 everywhere; the back's flat light blue would need a tint of about 0.6 to reach 4.5:1, which is no longer "a little darker" and would hide the chapel photo band, so the back relies on the tint plus the existing text shadow.

### Acceptance criteria (amend R2-AC1 and R2-AC8)
- R3-AC1: Both faces, on screen and in print, show the background image under the same `#00274A` tint at `CARD_TINT_OPACITY` (0.25 to 0.35); on the front the lower-half fade (bottom opacity 0.45) sits above the tint and the text above both.
- R3-AC2: Print declares the tint as a `linear-gradient` layer listed above the image in each face's `background-image`, once per face; each background image is still embedded once. The print HTML has exactly three `linear-gradient`s: the two tints and the front fade.
- R3-AC3: White text contrast against the background improves in every measured text area (table above).
- R3-AC4: `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass in `citypass-portal/`.

Screenshots: `screenshots/v3-screen-front.png`, `v3-screen-back.png`, `v3-print-front.png`, `v3-print-back.png`.

## Revision 4 (user direction)

The user's directions after Revision 3:
1. "Make the flip floating button upper right of the preview Printable ID Card."
2. "matches everything, except *Name : dolfsuprem Superr Admin Does not match" (a Verifier scan result).

### What changes
- **Flip button (portal).** In `IdCardPreviewPanel/styles.ts`, the flip button is a 44 px round button, absolutely positioned against the card stack wrapper (`maxWidth: 420`, centred): `right: -22`, `top: FLIP_BUTTON_INSET - 44` with `FLIP_BUTTON_INSET = 12`. It overhangs the card's top-right corner, and only its lower 12 px reach into the card. It stays a sibling of the rotating faces, with fixed colours (dark translucent fill, white icon). This replaces the Revision 2 / Bug 3 placement under the card.
- **Verifier name parsing (`citypass/src/utils/card-ocr.ts`).**
  - Cause: the user scanned the preview on a monitor while the portal's account menu ("dolfsupreme" / "Super Admin") was in the camera view. OCR returned those lines among the card details, and `splitDetails` took them as the name.
  - Fix: drop detail lines that are mostly lower case (more than 50% of the letters are lower case). An "l" read in place of "I" and a "Jr"/"Sr" suffix do not count against a line. The portal prints the name and business type in upper case but the association as stored, so `restoreMixedCaseAssociation` brings back a mixed-case association that the filter dropped.
  - Follow-up (fix cycle 3, in progress): restore correct parsing of 2-line names when the association is mixed case.
  - Scope: this supersedes R2-AC9 and step 9's "no change to `card-ocr.ts`" / "no change to `citypass/`". The user asked for this fix. Phones get it only with a new Verifier build. The portal print layout and the backend do not change.

### Implementation steps
- R4-1. Portal: flip button styles and the panel test assertions (position, sibling of the faces, labels).
- R4-2. Verifier: lower-case line filter and `restoreMixedCaseAssociation` in `card-ocr.ts`, with the fixtures from R4-AC6 to R4-AC9 in `card-ocr.test.ts`.
- R4-3. Verifier (cycle 3): fix 2-line names with a mixed-case association, and add the R4-AC9 fixtures.
- R4-4. Checks: run `npx jest`, `npx tsc --noEmit` and `npx expo lint` in `citypass-portal/` and in `citypass/`. Then do the web visual QA of the flip button.

### Acceptance criteria (replace R2-AC9 and the Revision 2 "flip button under the card"; the rest still apply)
**Flip button.** Check each AC at card widths 280, 360 and 420 px, in light and dark app themes, and on both card sides. Check it in the Vendor Registration preview (`id-card-flip`) and in AddVendorDialog (`add-preview-flip`).
- R4-AC1 (position): The button is 44 x 44 px and round. From the measured rects: `button.right - card.right` = 22 (±1), and `button.bottom - card.top` = 12 (±1). Nothing renders a flip button below the card.
- R4-AC2 (no overlap): The button's rect does not intersect the rect of any title text line on the front, or of any back text. It also does not intersect the panel header (status badge, Print / Open pass actions).
- R4-AC3 (not clipped): The full 44 px circle is visible. Its rect lies inside the panel's and the dialog's visible bounds, and no ancestor with `overflow: hidden` cuts it (screenshot plus rect check).
- R4-AC4 (topmost, clickable): `document.elementFromPoint` returns the button, or a child of it, both at its centre and at a point inside the 12 px overlap with the card. A click there flips the card exactly once (front to back, then back to front). Keyboard focus plus Enter or Space also flips it.
- R4-AC5 (does not rotate): The button's rect and computed transform are the same before, mid-flip and after the flip. It is not a descendant of the rotating face views.
- R4-AC6 (labels): `accessibilityLabel` is "Show back of card" on the front and "Show front of card" on the back. The hint is "Showing front" / "Showing back". On web, the `title` attribute equals the label. The testIDs are unchanged.

**Verifier parser (`parseCardText`).**
- R4-AC7 (account-menu noise): Start from a real card fixture (ID, NAME, association, business type, Valid Until, issuer, "Cebu City Mayor"). Insert the lines "dolfsupreme" and "Super Admin", and the OCR variants "dolfsuprem" and "Superr Admin". Insert them at each position: (a) right after the ID line, (b) between the name and the association, (c) between the association and the business type, (d) after the business type, before Valid Until. Insert them both as their own block and inside a detail block. Every case returns the fixture's exact vendor ID, full name, association, business type and expiry. Repeat the matrix with an upper-case association and with a mixed-case association.
- R4-AC8 (filter rule): Lines whose letters are more than 50% lower case are dropped. These are kept: upper-case lines, a line at exactly 50%, upper-case words with "l" for "I" (for example "MARlA SANTOS"), and names ending in "Jr." / "Sr.". An account-menu line is never restored as the association.
- R4-AC9 (no regression): Each case returns all five fields correctly:
  - 1-line names, and 2-line names given as one OCR block and as separate lines
  - associations that are upper case, mixed case, or wrapped to 2 lines (upper and mixed case), including a 2-line name with a mixed-case association (cycle 3)
  - photo initials before and after the name
  - OCR case slips in upper-case text
  
  Every pre-existing `card-ocr.test.ts` case passes, with no expectation edited or removed, with one exception. Four fixtures used the title-case name `'Alpha Testvendor'`, which the portal can never print because `cardName` always upper-cases. They were changed to `'ALPHA TESTVENDOR'` (orchestrator-approved). What those tests check, association wrapping and the issuer line, is unchanged.

**Quality**
- R4-AC10: In `citypass/`, the full `npx jest`, `npx tsc --noEmit` and `npx expo lint` all pass. In `citypass-portal/`, R3-AC4 still passes.
- R4-AC11 (manual, needs a new Verifier build): Scan the portal preview on a monitor with the account menu in view. The Verifier reports all five fields as matching, including Name. If this is not run, report it as not verified, not as passed.

### Expected changed files (Revision 4)
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/styles.ts`
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx` (FlipButton placement and comments only)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/IdCardPreviewPanel.test.tsx` (and the VendorRegistration layout test, if it asserts the old placement)
- `citypass/src/utils/card-ocr.ts`
- `citypass/src/utils/__tests__/card-ocr.test.ts`

## Revision 5 (user direction)

User request: "Please update front and back background a little more darker."

- `CARD_TINT_OPACITY` (navy `#00274A`, both faces, screen and print): 0.35 → **0.5**.
- Front lower-half fade `IdCardFrontLayout.fadeOpacity`: 0.45 → **0.4** (`fadeStart` stays 0.45). Bottom edge overall: 1 − 0.5 × 0.6 = 70% navy (it was 1 − 0.65 × 0.55 ≈ 64%), under the ~72% cap.
- Tests: `IdCard.test.tsx` now pins tint 0.5, fade 0.4 and bottom edge ≤ 0.72; `id-card-html.test.ts` pins tint 0.5 and the 0.4 fade stop; `print.web.test.ts` expects the 0.5 tint layer.

White-text contrast against the background behind each text area (text hidden; mean luminance, vendor CEB-VND-2026-0069, typed unsaved emergency contact). Value is mean / 90th-percentile-bright pixel:

| Face | Area | Screen 0.35 | Screen 0.5 | Print 0.35 | Print 0.5 |
|---|---|---|---|---|---|
| Front | title | 4.84 / 3.42 | 6.33 / 4.74 | 4.81 / 3.42 | 6.35 / 4.76 |
| Front | details | 6.05 / 4.29 | 7.45 / 5.64 | 6.08 / 4.31 | 7.53 / 5.71 |
| Front | footer | 6.32 / 4.96 | 7.34 / 6.00 | 6.46 / 5.18 | 7.50 / 6.25 |
| Back | emergency | 3.94 / 3.38 | 5.31 / 4.69 | 3.94 / 3.38 | 5.36 / 4.71 |
| Back | terms | 3.29 / 3.28 | 4.55 / 4.55 | 3.29 / 3.28 | 4.59 / 4.55 |
| Back | signatory | 3.29 / 3.29 | 4.55 / 4.55 | 3.28 / 3.28 | 4.59 / 4.55 |

Screenshots: `screenshots/v5-screen-front.png`, `v5-screen-back.png`, `v5-print-front.png`, `v5-print-back.png`.

## Revision 6 (user direction)

User request (with a screenshot marking the front from just above "ID NO:" to the bottom edge): "only will be the fade layer. or half of the ID will be darken. the upper half side much more lighten." and "Removed the "Sr." from Mayor's name".

- **Front, no full-card tint** (screen and print): the `id-card-tint` view is gone from `IdCard`, and the print `.card` has `background-image: var(--card-front)` only. The seal, title and photo sit on the official image as is. The back is unchanged (tint `#00274A` at `CARD_TINT_OPACITY` 0.5).
- **Front fade = the only darkening**, now in dark navy `IdCardColors.fade` (`#00274A`), with a short ramp. The ID NO line top was measured at 47.6% of the card height on screen and 47.4% in print, and the photo's lower edge at 44.3% / 44.1%. `IdCardFrontLayout`: `fadeStart` 0.44 (opacity 0), `fadeRampEnd` 0.47 (`fadeRampOpacity` 0.6), bottom edge `fadeOpacity` 0.7. `FRONT_FADE_STOPS` in `id-card-layout.ts` (offsets relative to the fade box: 0, 0.0536, 1) feeds both the on-screen SVG gradient and the print CSS `linear-gradient(to bottom, rgba(0, 39, 74, 0) 0%, rgba(0, 39, 74, 0.6) 5.36%, rgba(0, 39, 74, 0.7) 100%)`. The print HTML now has two `linear-gradient`s: the back tint and the front fade.
- **Issuer:** `ID_CARD_ISSUER` = 'Nestor Dionson Archival'. The Verifier (`citypass/src/utils/card-ocr.ts`) does not use the issuer's name. It finds the "… Mayor" line and drops the line above it, so it needs no change (its fixtures already cover the issuer both with and without "Sr.").

White-text contrast (text hidden; vendor CEB-VND-2026-0069; mean / 90th-percentile-bright pixel):

| Front area | Rev 5 screen | Rev 6 screen | Rev 5 print | Rev 6 print |
|---|---|---|---|---|
| title (upper part, no darkening) | 6.33 / 4.74 | 2.71 / 1.78 | 6.35 / 4.76 | 2.70 / 1.78 |
| ID NO line | 8.14 / 6.09 | 9.35 / 7.36 | 8.31 / 6.26 | 9.46 / 7.51 |
| details (ID, name, association, business) | 7.45 / 5.64 | 8.74 / 6.89 | 7.53 / 5.71 | 8.78 / 6.94 |
| footer (issuer, title, Valid Until) | 7.34 / 6.00 | 8.60 / 7.11 | 7.50 / 6.25 | 8.80 / 7.36 |

The back is unchanged: emergency 5.32, terms 4.55, signatory 4.55 on screen (print 5.36 / 4.59 / 4.59). The title is back to its pre-tint ~2.7:1, as the user asked for a lighter upper half. It keeps its dark text shadow, which outlines every glyph.

Screenshots: `screenshots/v6-screen-front.png`, `screenshots/v6-print-front.png`.

## Revision 7 (user direction)

User request: "Fix the printed ID Card preview including the print preview. logo should center in the highlighted", clarified as: the Cebu City seal must be centred exactly inside its round white-and-gold frame.

- **Root cause (not the asset).** `cebu-city-seal.png` is square (256×256) and its disc is centred: the alpha bounding box is 0–254, the alpha centroid is (127.9, 127.9) and the 112 px print data URI is centred the same way. The asset is unchanged and no trimmed copy was needed. The offset came from layout. The browser snaps the ring's border width down to whole device pixels (on screen at 360 px: 2.67 px becomes 2 px, at 420 px: 3.11 px becomes 3 px; in print 0.4 mm = 1.51 px becomes 1 px). That left the padding box larger than the explicitly sized image, and since the frame did not centre its child, the image sat in the top-left. In addition, the ring and the image are pixel-snapped separately, so any fractional inset (ring + padding = 4.67 px at 360, 2.65 px in print) shifted the artwork by up to another 0.5 px.
- **Fix (screen and print).** The frame is a flex-centre container (`alignItems/justifyContent: 'center'`; print `.seal { display: flex; align-items: center; justify-content: center }`, `.seal img { display: block; flex-shrink: 0 }`). The image size is the frame size minus a **whole-px** inset each side, from the new `sealInsetPx(pxPerMm)` in `id-card-layout.ts` (ring + padding, rounded). Screen: `sealInnerPx = mm(8) − 2·sealInsetPx(scale)`. Print: `calc(8mm − 6px)`. The frame's size (8 mm), ring (0.4 mm), colours and position are unchanged. The image changes by less than 1 px.
- **Measured** (artwork alpha centroid vs painted ring centre, Chromium at DPR 4, x / y):

| Where | Before | After |
|---|---|---|
| Screen 280 px | −0.01 / −0.01 px (fractional luck) | −0.01 / −0.01 px |
| Screen 360 px | **−1.02 / −0.52 px** | −0.02 / −0.02 px |
| Screen 420 px | **−0.52 / −0.02 px** | −0.02 / −0.02 px |
| Print | **−0.26 / −0.13 mm** (−0.97 / −0.50 px) | 0.008 / 0.000 mm |

- **Tests:** `IdCard.test.tsx` checks the centred frame and the whole-px inset at 280/360/394.8/420. `id-card-layout.test.ts` covers `sealInsetPx`. `id-card-html.test.ts` checks the flex-centred `.seal` and `calc(8mm - 6px)`. The on-screen seal now has `testID="id-card-seal"`.

Screenshots: `screenshots/v7-seal-screen-before.png`, `v7-seal-screen-after.png`, `v7-seal-print-before.png`, `v7-seal-print-after.png` (4× zoom crops), `v7-screen-front.png`, `v7-print-front.png`.
