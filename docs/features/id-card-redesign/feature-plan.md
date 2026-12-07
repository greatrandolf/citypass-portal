# Feature plan: id-card-redesign

## Request
Redesign the Printable ID Card (preview, pass view and print HTML) to match `reference/target-card.webp`, using `assets/images/id-card/card-background.jpg` (converted from `reference/background.webp`, 944×1268) as the card background.

## Target design (from reference)
- Full-bleed background photo (Magellan's Cross kiosk) on the top ~55% of the card, fading into solid primary navy (`#00274A`-ish / theme `primary`) for the lower half (gradient overlay, light theme tokens only).
- Header row over the photo: round seal (white circle, gold ring; use `BrandMark` until a real Cebu City Hall seal image is provided) + "CEBU CITY HALL — CITYPASS" (white, uppercase) + "CEBU CITY VENDORS ACCREDITATION" (gold `secondaryContainer`, uppercase).
- Centered square-ish photo (~45% card width) with a thick gold border and rounded corners; initials placeholder when no photo.
- Below: "ID NO: CEB-VND-…" (mono, light), vendor name UPPERCASE, large bold white; sector (white); "STALL B-14" uppercase gold.
- Thin divider, then bottom row: left "Office of the City Market Admin" (gold) and "Valid Until: Nov 24, 2027" (mono, white); right white rounded tile with the QR (black on white, quiet zone).
- Remove the old white body, "VENDOR" tag and "ACCREDITED VENDOR" label. Keep the status pill, "CR80 PVC Standard • 300 DPI" and the Print / Full Pass View buttons outside the card.
- Card stays identical in light and dark app themes.

## Files
- `src/components/IdCard/{IdCard.tsx, styles.ts}` (use `expo-image` with `require('@/assets/images/id-card/card-background.jpg')`, `contentFit="cover"`; gradient via `react-native-svg` LinearGradient — no new dependency).
- `src/utils/id-card-html.ts`: same layout for print; embed the background as a base64 data URI (load via expo-asset/expo-file-system on native, fetch→data URI on web) so print works offline; CR80 portrait 54×85.6 mm.
- Tests: update IdCard and id-card-html tests (texts above, uppercase name/stall, QR present, background referenced).

## Acceptance criteria
- **IC1:** Preview, pass view and print show the layout above with the background photo and navy fade.
- **IC2:** All text from the reference is present with the same casing; ID, name, sector, stall, expiry and QR come from the vendor/draft data; live preview still updates per keystroke.
- **IC3:** Photo has a gold border; vendors without photos show initials in the same frame.
- **IC4:** QR remains scannable (black on white tile) and unchanged in payload.
- **IC5:** Text stays legible (contrast ≥ 4.5:1 on the navy area) and nothing overflows at preview widths 280–420 px.
- **IC6:** `npm test`, `npx tsc --noEmit`, `npx expo lint`, web export pass.

## Open question
The reference shows the official Cebu City Hall seal. Provide the seal image (PNG/SVG) to replace the "CP" BrandMark; until then BrandMark is used.
