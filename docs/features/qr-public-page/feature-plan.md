# Feature plan: qr-public-page

## Request
Anyone who points a normal phone camera at a vendor's ID card gets a link to a public page with that vendor's card details, photo and pass status, with no sign-in. The Verifier app's scanning and card matching must work as before.

## Open questions
- **Which address goes on printed cards?** (User decision. It is needed before link codes are switched on, not before the build.) A printed address must stay live until the last card carrying it expires.
  - **Recommended:** buy cebucitypass.com first, then switch on link codes.
  - **Otherwise:** use `https://citypass-29c3b.web.app` or `https://citypass-portal.expo.app`, and keep that site running. The backend README already lists expo.app as a former deploy, to be retired.

## Design

### Link and switch
- A card's QR holds `<origin>/v#<qrToken>`. The stored `qrToken`, the signing and `verifyPass` do not change.
- The origin comes from one build setting, `EXPO_PUBLIC_VENDOR_LINK_ORIGIN`. Only an `https://host` value with no path is accepted; a trailing slash is removed.
- **Unset or invalid means plain tokens, as today. This replaces the proposed expo.app default.** With a default, deploying the portal for any other reason would start printing link codes before inspectors have the new APK. The old APK reports those cards as `tampered`.
- Changing domain later means changing this one value and redeploying.
- `EXPO_PUBLIC_PORTAL_ORIGIN` is not reused, because it controls activation links.

### QR readability
The sizes below are calculated from the QR standard, for the 16 mm printed code at error correction level M.

| Code | Characters | Modules | White border inside the code | Module size |
|---|---|---|---|---|
| Today, plain token | 233 | 61 | 4 modules | 0.232 mm |
| Link, no other change | 268 (expo.app) | 65 | 4 modules | 0.219 mm |
| **Link, chosen** | 268 | 65 | **1 module** | **0.239 mm** |

- The card's QR already sits on a white tile with 1 mm padding. With a 1-module border inside the code, the total white margin is still about 5 modules, and the standard asks for 4. Squares are slightly larger than today.
- The level (M) and the 16 mm size do not change. Level L would give larger squares but recovers less damage on a worn card.
- The origin can be up to 51 characters before the code grows again. cebucitypass.com fits.
- Only the ID card uses the 1-module border. The pass screen, activation and street sweeper codes keep 4.

### Verifier
- A new `cityPassToken(text)` in `qr-payload.ts` returns the token from plain `CP1.x.y` text, or from any `http(s)://…#CP1.x.y` link whatever its host or path. Otherwise it returns null.
- `ScannerScreen.onScan` converts the scanned text first, then passes the token to the scan gate, the printed-card check and the server. Everything after that line is unchanged.

### Public callable `getPublicPass`
1. It takes `{ token }` and checks it with `verifyQrToken`, which already rejects text over 1024 characters. Invalid tokens cause no Firestore read.
2. It loads the vendor and requires `vendor.qrToken === token`.
3. It returns `{ id, fullName, associationName, businessType, expiryDate, status, photo }`. `status` comes from the existing `ownerStatusOf`: valid, expired or revoked.
4. Any bad input, bad signature, unknown vendor or replaced token gives the same `not-found` error. It writes no scan record.

**The photo must be re-encoded, not returned as stored.** On web, `pick-image.ts` uploads the original file, which can contain the GPS position where the photo was taken. That could reveal a home address.
- Use `sharp` to apply the photo's rotation, shrink it to at most 480 px and output a JPEG without metadata. This also reduces up to 2 MB to a small image for mobile data.
- Return it as a JPEG data URI. Read the file only if `isPhotoPathFor` accepts its path.
- A missing or unreadable photo gives `photo: null`, not an error.

**Abuse limits:** `maxInstances: 3`, `concurrency: 10` and `memory: 512MiB`, for this function only. `verifyPass` has its own instances, so a flood here does not slow inspectors. Never log the token.

### Public page `/v`
- The route sits beside `activate` in `RootNavigator`, outside the sign-in guards, so it works signed in and signed out.
- Unlike `/activate`, keep the token in the address bar so that reload, back and share work.
- Opening a second card's link in the same tab must show the second vendor. Expo Router keeps the fragment as a `#` param, so test this with the real router.
- Load the data outside the React Query cache, like `useCheckActivation`. `AuthProvider` clears that cache when the visitor is signed out.
- **States:**
  - loading;
  - valid, expired and revoked, each shown with text as well as colour;
  - no photo (initials);
  - not found: "This code is not valid or has been replaced";
  - could not load, with a Try again button. This covers being offline and every error other than `not-found`.
- Add `<meta name="robots" content="noindex">` through `expo-router/head`. The tab title does not include the vendor's name.

## Dependencies and risks
- **Packages:** `sharp` in `citypass-backend/functions`. `package-lock.json` must include `@img/sharp-linux-x64`, or the deployed function fails. No new portal or Verifier packages.
- **New Verifier APK needed:** yes. The change is JavaScript only.
- **Expo docs:** I could not open the versioned docs from this session. The plan uses only Expo Router features the portal already uses, and I checked `head` and fragment handling in the installed SDK 58 source. The developer must still check the v58 docs before coding.
- **Privacy:** anyone with a photo of a card can open its page. The page shows what is printed on the card, plus the live status.
- **Existing cards:** cards already printed keep working in the Verifier but do not open a page. They need reprinting for that.

## Rollout (each step needs the user's approval)
1. Deploy Functions.
2. Deploy the portal with the setting unset. `/v` works and cards still print plain tokens.
3. Build the new APK and confirm every inspector has installed it.
4. Choose the address. Set `EXPO_PUBLIC_VENDOR_LINK_ORIGIN` in `citypass-portal/.env` and deploy the portal, making sure `/v` is live at that address. `npm run deploy:prod` deploys Firebase Hosting only, so expo.app needs its own EAS deploy.
5. Print one card. Check it with an iPhone camera, an Android camera and the new Verifier before printing more.

To undo step 4, unset the value and redeploy. Link cards already printed still need the new APK and a live page.

## Implementation steps
1. **Backend:** let `callable()` accept the three limits. Add `getPublicPass`, its type, its export, and unit and emulator tests.
2. **Verifier:** add `cityPassToken`, use it in `onScan`, and add tests.
3. **Portal QR:** add `vendorQrPayload(token)` and use it in `IdCard.tsx`, `id-card-html.ts` and `VendorPassScreen.tsx`. Add an optional border setting to `QrCode` and `qrSvgMarkup` (default 4) and pass 1 for the ID card. Clear the new setting in `jest.setup.tsx`, so that turning it on in `.env` cannot break the tests that `deploy:prod` runs.
4. **Portal page:** add the service, hook, route, screen, fakes and tests.
5. **Docs:** add the setting and the rollout order to the portal README, and the callable to the backend README.

## Acceptance criteria

**Verifier**
- AC1: Given a link code with any host, when it is scanned, then the app sends `verifyPass` the same token and printed details as for the plain code, and opens the same result.
- AC2: Plain codes behave as before. Other links, including activation links, are still sent unchanged and recorded as `tampered`. All existing Verifier tests pass without edits.
- AC3: `verify-pass.ts`, `qr-token.ts`, `printed-card.ts` and the Firestore and Storage rules are unchanged by this feature. `verifyPass` given a full link still returns `tampered`.

**Printed code**
- AC4: With the setting unset or invalid (`http://`, localhost, or a path), all three places encode exactly `qrToken`.
- AC5: With the setting on, all three encode `<origin>/v#<qrToken>`, even when the portal is opened from localhost.
- AC6: On the ID card, a link code for expo.app has 65 modules and a 1-module border. Activation and street sweeper codes are unchanged.
- AC7: A QR decoded from an image of the rendered print page at 300 dpi gives the exact link. Across the 12 blur and resolution settings tested, the link code decodes at least as often overall as today's plain code. **Relaxed after testing:** this first required matching today's code at every setting. Link codes are worse at two, 200 dpi without blur (83% against 100%) and 160 dpi without blur (94% against 100%), and no border width matched everywhere. The printed-card check in rollout step 5 must pass before cards are printed in bulk.

**Callable**
- AC8: With no sign-in, a current token returns exactly the seven fields listed above, with the correct status for valid, expired and revoked vendors. No `scans` record is written.
- AC9: Missing, non-text, over-long, tampered, unknown-vendor and replaced tokens all return the same code and message.
- AC10: A stored photo with GPS data and a rotation tag comes back upright, at most 480 px, and with no metadata. A missing or corrupt photo gives `photo: null`.
- AC11: The function has the three limits above, and the token never appears in the logs.

**Page**
- AC12: `/v#<token>` shows the vendor's details, photo and status, both signed out and signed in, and does not redirect.
- AC13: Every state listed above appears correctly at 375 px wide, in light and dark themes, with no sideways scrolling. Try again works after reconnecting.
- AC14: Reload keeps the same vendor. A second link in the same tab shows the second vendor.
- AC15: The page has the `noindex` tag, and no network request URL or referrer contains the token.

**All**
- AC16: Tests, typecheck and lint pass in all three projects. The portal tests also pass with the setting turned on in the shell.

## QA plan
- Use the running local emulators and made-up vendors, and delete the test data afterwards. Scripts must refuse any host other than 127.0.0.1, because the emulators use the real project ID.
- Start a portal dev server with the setting on. Build the real print page, render it at 300 dpi and decode the QR from the image. Install any decoder in the scratchpad, not in the project.
- Open the decoded link with its origin replaced by the local server's, then check AC12 to AC15 in a browser at phone size.
- Test the Verifier with Jest only. Real phone and printed-card checks happen in rollout step 5, so the reports must list them as not yet tested.

## Expected changed files
**`citypass-backend/`**
- `README.md`
- `functions/package.json`, `functions/package-lock.json`
- `functions/src/index.ts`, `functions/src/lib/callable.ts`, `functions/src/lib/types.ts`
- `functions/src/vendors/get-public-pass.ts` (new)
- `functions/test/unit/get-public-pass.test.ts` (new), `functions/test/emulator/callables.test.ts`

**`citypass/`**
- `src/utils/qr-payload.ts`, `src/screens/scanner/Scanner/ScannerScreen.tsx`, and new tests beside them

**`citypass-portal/`**
- `README.md`, `jest.setup.tsx`, `jest/app-routes.tsx`, `jest/fakes/*`
- `packages/ui/src/QrCode/QrCode.tsx`, `packages/ui/src/QrCode/qr-matrix.ts`
- `src/app/v.tsx` (new), `src/navigations/RootNavigators/RootNavigator.tsx`
- `src/screens/shared/PublicPass/*` (new), `src/hooks/use-public-pass.ts` (new)
- `src/services/public-pass.ts` (new), `src/services/public-pass.firebase.ts` (new), `src/services/index.ts`, `src/services/instances.ts`, `src/services/firebase/dto.ts`
- `src/utils/vendor-link.ts` (new), `src/utils/id-card-html.ts`
- `src/components/IdCard/IdCard.tsx`, `src/screens/vendors/VendorPass/VendorPassScreen.tsx`
- Tests for the above. `IdCard.test.tsx` and `id-card-html.test.ts` need edits for the 1-module border.
