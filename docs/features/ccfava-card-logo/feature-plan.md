# Feature plan: ccfava-card-logo

## Request
Replace the upper-left logo on the vendor ID card with the CCFAVA logo (the Cebu City Federation of Ambulant Vendors Association), called `ccfava-logo`. This applies to the printed ID card and its on-screen preview only. The rest of the system keeps the City of Cebu seal, including the sidebar, app bar, login, activation and the public pass page header.

## Design
- **New asset `assets/images/ccfava-logo.png`:**
  - made from the user's image;
  - cropped to its visible area and kept square;
  - 512 px, palette PNG with a transparent background.
- **New `src/constants/ccfava-logo-data-uri.ts`:** a 160 px PNG data URI, about 12.6 KB, for the self-contained print HTML. The seal's data URI stays for any other use.
- **Card preview** (`src/components/IdCard/IdCard.tsx`):
  - the seal frame (`id-card-seal`) shows an `expo-image` of `ID_CARD_LOGO` at `s.sealInnerPx`;
  - `ID_CARD_LOGO` is exported from `src/constants/id-card-assets.ts`;
  - it replaces `BrandMark`.
- **Print** (`src/utils/id-card-html.ts`): the seal `<img>` uses `CCFAVA_LOGO_DATA_URI`.
- **Unchanged:** the frame size (8 mm), ring, padding and centring, the `BrandMark` component, and its other uses.

## Risks
- **Verifier card reading:** the logo's text repeats the card title, which the reader already treats as a header. At 8 mm the logo's lettering is about 1 mm tall, so it is unlikely to be read. No Verifier change is needed.
- **Fine detail:** at 8 mm the logo is small, but its readability is the same as the seal it replaces.

## Acceptance criteria
- **AC-1:** The card preview's upper-left frame shows the CCFAVA logo, not the City seal. It is centred in its ring at any card width, as the existing test checks.
- **AC-2:** The print HTML's seal `<img>` embeds `CCFAVA_LOGO_DATA_URI`, and the City seal's data URI no longer appears in the card HTML.
- **AC-3:** `BrandMark` still shows the City of Cebu seal everywhere else, unchanged.
- **AC-4:** Frame size, ring and layout are unchanged, and all existing layout tests pass.
- **AC-5:** Portal jest, tsc and lint pass.
- **AC-6:** A screenshot of the preview and the print page shows the logo upright, round, and not cropped or stretched.
