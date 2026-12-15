# Feature plan: id-card-dual-logo (2026-12-11)

## Request
From the Mayor's Office: "placing both logos at the top of the ID, with the CCFAVA positioned in between them ... adjust the size of the logos accordingly to make sure both will fit properly while keeping the layout clean and balanced."

Reading: the front header becomes **[Cebu City Seal] · CCFAVA name (3 lines, centred) · [CCFAVA logo]**. "The CCFAVA" in between = the federation name text that already sits beside the logo.

## Scope
- Front face only (on-screen `IdCard` and the print HTML `id-card-html.ts`). Back face unchanged.
- Both logos on every build (local, staging, prod, EAS). The staging-only seal swap at deploy is retired: it would turn the CCFAVA logo into a second seal.
- Below the header (photo, ID NO, name, association, business type, footer, QR) nothing moves.

## Steps
1. `id-card-assets.ts`: add `ID_CARD_SEAL` (assets/images/cebu-city-seal.png) beside `ID_CARD_LOGO`.
2. `id-card-layout.ts`: equal logo size for both (smaller than 15 mm), each shifted the same amount into its side padding; title size reduced to fit the narrower middle; header keeps its height so the photo stays put.
3. `IdCard.tsx` / `styles.ts`: seal ring left, title centred (`textAlign: center`, flex 1), logo ring right.
4. `id-card-html.ts`: same structure in print using `CEBU_CITY_SEAL_DATA_URI` and `CCFAVA_LOGO_DATA_URI`.
5. Tests: IdCard, print HTML, layout.

## Acceptance criteria
- **AC1** The front header shows the Cebu City Seal on the left, the CCFAVA logo on the right, and "CEBU CITY FEDERATION / OF AMBULANT VENDORS / ASSOCIATION" between them, on screen and in print.
- **AC2** Both logos are the same size, in matching rings, mirrored about the card's centre line (equal distance from each edge).
- **AC3** The title stays three lines with no extra wrapping and does not overlap either logo; it is centred between them.
- **AC4** The photo, details and footer keep their positions (header height unchanged); nothing overflows the 100 x 150 mm print.
- **AC5** The same card (both logos) on local, staging, prod and EAS; the deploy no longer swaps logos.
- **AC6** Back face, QR payload and Verifier OCR reading order unchanged.

## Amendments (2026-12-11, user feedback in the same session)
- Title lines fixed as "CEBU CITY FEDERATION" / "OF AMBULANT VENDORS" / "ASSOCIATION"; zero gap to the logos is acceptable.
- Title absolutely centred on the card (logos pinned to both edges); 7.25 pt (7.5 pt ran under the logo on screen).
- Logos 10.5 mm, 2.5 mm into each side padding, raised 0.75 mm above the header centre.
- **AC7** The title is absolutely centred and never wraps beyond its three lines; the print CSS uses no transform.
