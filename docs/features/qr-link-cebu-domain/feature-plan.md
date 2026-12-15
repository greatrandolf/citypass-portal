# Feature plan: new QR codes link to cebu.citypass.ph

## Request
"Switch QR links" (2026-12-10), now that https://cebu.citypass.ph is connected to Firebase Hosting with an active certificate and serves the portal on /, /vendors, /v and /login.

## Approach
- Production QR origin `EXPO_PUBLIC_VENDOR_LINK_ORIGIN` → `https://cebu.citypass.ph` in `env/prod.env` (used by `npm run deploy:prod`) and `.env.production`.
- Staging unchanged (`https://citypass-staging.web.app`).
- No code change: `vendorQrPayload` already builds `${origin}/v#${token}`; the Verifier's `cityPassToken` reads only the token, whatever the host.
- Earlier printed addresses stay live: expo.app (EAS deploy after every prod deploy), web.app (same Firebase site as cebu.citypass.ph).
- README "Printed addresses so far" lists all three.

## Acceptance criteria
- **AC1** Both prod env files set the origin to exactly `https://cebu.citypass.ph`; a test pins it and the resulting payload `https://cebu.citypass.ph/v#<token>`.
- **AC2** Staging still prints its own address; local and test builds print plain tokens (unchanged tests pass).
- **AC3** The Verifier accepts a `https://cebu.citypass.ph/v#<token>` link (test), so no new APK is needed.
- **AC4** The prod web export embeds `https://cebu.citypass.ph`; `/v` returns 200 on that domain.
- **AC5** README records the printed-address history and that all three addresses must stay live. Gates pass.

## Not in scope
Deploying (asked separately), reprinting existing cards.
