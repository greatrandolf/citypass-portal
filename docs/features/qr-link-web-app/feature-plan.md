# QR link on new cards: Firebase Hosting address

## Request (2026-12-09)
"Please update all new generated QR Code will be using this https://citypass-29c3b.web.app/vendors so that the current printed will still be working as citypass-portal.expo.app"

## Decision
- The QR link holds only an origin plus the public page path: `<origin>/v#<qrToken>` (`vendorQrPayload`). The origin setting accepts `https://host` only, so new cards encode `https://citypass-29c3b.web.app/v#<token>`. `/vendors` is the staff vendor list (sign-in), not the public page, so it is not used in the link.
- Prod origin: `EXPO_PUBLIC_VENDOR_LINK_ORIGIN=https://citypass-29c3b.web.app` in `env/prod.env` and `.env.production` (was `https://citypass-portal.expo.app`). Staging unchanged (`https://citypass-staging.web.app`).
- Cards already printed keep `https://citypass-portal.expo.app/v#…`. That site stays deployed (EAS deploy after every prod deploy) until those cards expire. README records both printed addresses.
- QR codes are drawn when a card is shown or printed, so every card printed after the deploy (new vendors and reprints) gets the new link.

## Compatibility
- The Verifier reads only the token in a link (`cityPassToken`, host ignored), so both old and new cards scan with every APK that reads link codes. No new APK needed.
- `/v` is served on both hosts (Firebase rewrite to index.html; EAS): HTTP 200 on both, checked 2026-12-09.
- The new link is 2 characters shorter, so the QR is the same size or smaller.

## Acceptance criteria
- **AC1** A prod build encodes `https://citypass-29c3b.web.app/v#<token>` in vendor QR codes (bundle contains the web.app origin and not the expo.app one).
- **AC2** Staging keeps `https://citypass-staging.web.app`.
- **AC3** The Verifier extracts the token from both `https://citypass-portal.expo.app/v#…` and `https://citypass-29c3b.web.app/v#…`.
- **AC4** `/v` answers on both web.app and expo.app; README documents both printed addresses and that expo.app must stay deployed.
- **AC5** Gates pass: portal jest (native, web-router), tsc, lint; Verifier jest, tsc, lint.

## Implementation notes
- Tests: portal `vendor-link.test.ts` "production QR link address" (prod files and staging); Verifier `city-pass-token.test.ts` web.app link case.
- Prod export check: bundle has the web.app origin once and no expo.app origin.
- UI test: not applicable beyond the export check (no layout change; the QR is the same component).
