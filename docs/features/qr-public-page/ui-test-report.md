# UI test report: qr-public-page

**Verdict: no defects found. All 16 criteria pass locally.** Real phones, printed cards and the deployed services are not tested yet (see the end).

## Environment
- Date: 2026-12-04. Headless Chrome, with the local Firebase emulators as the real backend.
- Portal: dev server on 8091 (link setting off), my own dev server on 8097 (link setting `https://citypass-portal.expo.app`), and a production web export with the setting on.
- The Verifier was tested with Jest, and by sending its own `cityPassToken` result to the running `verifyPass`.
- Test data: six made-up vendors and two test accounts. The test photo contained GPS data and a rotation tag, and was uploaded through the portal's own edit form.

## Results

| Criterion | Result | Evidence |
|---|---|---|
| AC1 Verifier reads link codes | PASS | `cityPassToken` on the link decoded from the print page gives exactly the stored token. `verifyPass` results matched the plain token's in 14 comparisons (below). The screen flow is covered by Jest. |
| AC2 Plain codes as before | PASS | 661 Verifier tests pass and no existing test file was edited. Activation and other links are not treated as passes. |
| AC3 Server checks unchanged | PASS | `verify-pass.ts`, `qr-token.ts`, `printed-card.ts` and both rules files are identical to the copy taken before the build. A full link sent to `verifyPass` returns `tampered`. |
| AC4 Setting off or invalid | PASS | Preview, print page and pass screen decode to the plain token. Nine invalid values, tested in `vendorQrPayload`, all give the plain token. |
| AC5 Setting on | PASS | All three decode to the exact link, with the portal opened from localhost. |
| AC6 Code size | PASS | The printed link code has 65 modules; the 1-module border is checked by unit tests. Activation and street sweeper codes decode to their usual text with the setting on. |
| AC7 Decoding from print | PASS | Screenshot and PDF of the print page at 300 dpi both decode to the exact link, with two decoders. Over the plan's 12 settings the link code decoded 93.4% and today's code 90.3%. See the note below. |
| AC8 Seven fields, no scan record | PASS | Exactly the seven fields for all six vendors, with the correct status. No `scans` record was written. |
| AC9 One answer for bad tokens | PASS | 10 kinds of bad input gave an identical response. |
| AC10 Photo | PASS | 1600x1200 stored sideways came back upright at 360x480, with no EXIF, GPS, ICC or XMP data. Corrupt, missing and another vendor's file each give `photo: null`. |
| AC11 Limits and logs | PASS | The built function has 3 instances, concurrency 10 and 512 MiB. No token appears in the emulator logs. |
| AC12 Page, signed out and in | PASS | `ac12-signed-out-375-light.png`, `ac12-signed-in-375-light.png`. Details, real photo and status shown, no redirect. |
| AC13 States and layout | PASS | `ac13-*` at 375 and 1280 px, light and dark. Also measured at 320 px and phone landscape: no sideways scrolling, cut-off text or low contrast. Try again works after a real disconnect. |
| AC14 Reload and second link | PASS | Also back, forward, and reload after the second link. |
| AC15 noindex, token stays private | PASS | Tag present. No request URL or referrer contained the token, including in the production server's own request log. |
| AC16 Tests, typecheck, lint | PASS | Table below. |

### Verifier path
The plain token and the token taken from the link gave the same response in every case. For the first nine, the scan records also matched:
- No card details, all details matching, and the correct typed ID: `valid`.
- A different vendor ID, name, association, business type, expiry date or typed ID: `id-mismatch`.
- Malformed card details: the same error. Expired, revoked, replaced and current cards: `expired`, `revoked`, `mismatch` and `valid`.

### Note on AC7
- The link code was worse than today's code at 3 of the 12 settings: 250 dpi with blur 0.8 (93% against 100%), 250 dpi with blur 1.1 (94% against 100%) and 160 dpi without blur (96% against 99%). The plan names 200 and 160 dpi without blur, so **which settings are weaker depends on the test method**.
- A second test with slightly rotated codes gave 161 decoded for the link and 162 for today's code, which is no real difference.
- Both tests used a drawn copy of the card's QR tile. They do not replace the printed-card check in rollout step 5.

### Regression

| Area | Result |
|---|---|
| ID card preview and print, setting on and off | PASS: `idcard-preview-*.png`, `print-page-300dpi-*.png` |
| Vendor pass screen | PASS |
| Sign-in, wrong password, sign-out, signed-out redirect | PASS |
| Create account, activation QR, activation page, first sign-in | PASS |

| Project | Tests | Typecheck | Lint |
|---|---|---|---|
| `citypass-backend/functions` | 396 unit; 576 unit and emulator together | PASS | PASS (`npm run lint` is the typecheck) |
| `citypass` | 661 | PASS | 0 errors, 17 warnings |
| `citypass-portal` | 916, and 916 with the setting on | PASS | 0 errors, 44 warnings |

My first two emulator test runs failed: one used a temporary folder path too long for sockets, and the next overlapped with it. A clean run passed 576 of 576.

## Bugs
None found.

## Not tested
- Real iPhone and Android cameras, a printed card, and the new Verifier APK (rollout steps 3 and 5).
- The deployed function, including `sharp` on Google's Linux servers. The lock file does include `@img/sharp-linux-x64`.
- `/v` on Firebase Hosting or expo.app. The production export was served locally with the same fallback to `index.html`.
- Safari and Firefox.

## Clean-up
All test vendors, photos, accounts and 27 scan records were deleted. A before-and-after comparison of every emulator record, account and stored file showed no differences. Source files are unchanged, and my servers are stopped. In the card screenshots, the QR codes and officials' names are covered.
