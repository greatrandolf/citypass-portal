# UI test report: ci-location-role (Credit Investigation Location role)

Run date: 2026-12-15 (QA cycle re-run; all results from this cycle).

## Environment
- Host: macOS (Darwin 25.5.0). Headless Chromium via Playwright 1.62.1. Web only.
- Portal: Expo SDK 58 web dev server run by QA on port 8097 (`EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`). Viewport 1280×900.
- Inspector app: Expo SDK 58 **web build** run by QA on port 8098 (`EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`). Viewport 390×844.
- QA stopped both dev servers afterwards.
- Backend: the already-running dev emulators, project `citypass-29c3b`, at 127.0.0.1. The app runs contacted only `localhost:8098` and `127.0.0.1:9099`. The portal runs contacted only local hosts.
- Accounts: `qa-scripts/seed-roles.mjs` was run with `TMPDIR` pointing at the session scratchpad, so passwords stay out of the repo and out of logs. Accounts seeded:
  - `qa-ci@example.test` (ciLocation)
  - `qa-insp@example.test` (inspector)
  - `qa-both@example.test` (inspector + ciLocation)
  - `qa-officer@example.test` (officer)
  - `qa-ci-sweeper@example.test` (ciLocation + streetSweeper)
  - `qa-super@example.test` (expanded Super Admin)
- The portal was operated as `qa-ci-staff@citypass.test` (Super Admin).
- Accounts created through the portal UI: `qa-ci-web-bxurk@`, `qa-officer-web-kqsba@` and `qa-ci-officer-web-redgg@example.test`.
- Scripts: `qa-scripts/run-2026-12-15/`: `role-ac35.cjs`, `role-ac18.cjs`, `app-roles.cjs`, `ac39-role.mjs`.

## Quality gates (AC43), run this cycle
| Suite | Result |
|---|---|
| App (`citypass/`) jest / tsc / lint | 1093/1093 passed (78 suites) / exit 0 / exit 0, 0 warnings |
| Portal jest / tsc / lint | 1504/1504 passed (130 suites) / exit 0 / exit 0, 0 warnings |
| Backend `npm test` / lint | 828/828 passed / exit 0 |
| Backend `npm run test:emulator` (incl. `npm run build`) | 1114/1114 passed (48 files) |

## Results
Legend:
- **PASS**: run and seen this cycle.
- **SUITE**: test files exist and the suite passed this cycle; QA did not re-audit each assertion.
- **NOT TESTED**: outside QA reach.

| Criterion | Result | Evidence |
|---|---|---|
| AC1–AC3, AC11 [U] backend | SUITE | `roles.test.ts`, `migrate-admin-tiers.test.ts`, `sign-in-with-pin.test.ts`, `check-activation.test.ts`, `redeem-activation-mobile.test.ts` |
| AC4–AC10, AC12–AC13 [E] | SUITE | emulator `accounts.test.ts`, `account-scope.test.ts`, `ci-location.test.ts`, `rules.test.ts` (1114/1114) |
| AC14–AC20 [U]/[C] portal | SUITE, plus web observations | `roles.test.ts`, `account-scope.test.ts`, `activation-mode.test.ts`, `RoleChecklist.*.test.tsx`, `ActivationPanel.test.tsx`, `UserAccountsScreen.test.tsx`. The web run also showed the following. **AC16**: ticking Super Admin checks and locks the CI row (`aria-checked=true`, `aria-disabled=true`), and unticking restores it to unchecked. **AC18**: the `qa-ci` row shows the badge "Credit Investigation Location" and has no `account-no-portal-role-<uid>` element. **AC19**: see AC35. Screenshots: `ac35-role-picker-super-locked.png`, `ac18-account-row-ci.png`. AC17 (scoped Admin) was not exercised on the web. |
| AC21–AC34 [U]/[C] app | SUITE | `auth.test.ts`, `auth.firebase*.test.ts`, `role-routing.test.tsx`, `modules-drawer.test.tsx`, `CiLocationScreen.test.tsx`, `use-ci-location.test.tsx` |
| **AC35 [W]** portal role picker and activation | **PASS** | See the AC35 details below. |
| **AC36 [W]** app web: CI-only | **PASS** | See the AC36 details below. |
| **AC37 [W]** app web: officer-only | **PASS** | `qa-officer` sign-in stays on **`/login`** with no tabs, and `login-error` reads "This account can't use the CityPass app. Ask your administrator for the Inspector or Credit Investigation Location role." Reloading `/` still lands on `/login`, and the home screen never shows. Screenshot: `app-web-officer-after-login.png`. |
| **AC38 [W]** app web: inspector / both | **PASS** | `qa-insp` lands on `/` with tabs **[tab-scanner, tab-results, tab-account]** and the viewfinder, and typing `/ci-location` lands back on `/`. `qa-both` gets **[tab-scanner, tab-ci-location, tab-results, tab-account]**. Also seen: `qa-super` gets all four tabs plus the modules drawer; `qa-ci-sweeper` lands on `/ci-location` with **[tab-ci-location, tab-account]** and the drawer lists Vendor Management and Street Sweepers (matches AC32). Screenshots: `app-web-insp-after-login.png`, `app-web-both-after-login.png`, `app-web-super-after-login.png`, `app-web-ci-sweeper-after-login.png`. |
| **AC39 [W]** `getVendorLocation` by role | **PASS** | Synthetic callable on the emulator against vendor CEB-VND-2026-3860. `qa-insp` got **PERMISSION_DENIED**. `qa-ci` **succeeded** (keys `vendor, passStatus, location, source, verification`). For extra coverage: `qa-both` and `qa-super` succeeded, and `qa-officer` got PERMISSION_DENIED. |
| AC40–AC42 [M] Android | NOT TESTED | Manual phone checks; Android devices were left untouched as instructed. |
| AC43 | PASS | See the quality gates table. |
| AC44, AC45 (scope, no new deps / app.json) | NOT TESTED | Untracked, uncommitted tree, so QA has no diff to check. Left for release review. |

### AC35 details
**Role picker:**
- Under "Vendor Management" the rows are, in DOM and visual order: Inspector (y 559), **Credit Investigation Location** (`role-ci-location`, y 603), Officer (y 647).
- The CI row is indented under the group like its siblings and is enabled for a Super Admin.
- Screenshot: `ac35-role-picker.png`.

**Activation after creating accounts:**
- **CI-only** account (`qa-ci-web-…`):
  - `activation-qr` is shown along with the link.
  - The intro is the Verifier-app text.
  - There is no `activation-no-app-qr`.
  - Screenshot: `ac35-activation-ci.png`.
- **Officer-only** account:
  - **No QR**, but the link is shown.
  - `activation-no-app-qr` reads "No app QR code: the CityPass app is for Inspector and Credit Investigation Location accounts. This link sets a web portal password."
  - Screenshot: `ac35-activation-officer.png`.
- **CI + Officer**:
  - The QR and the link are both shown.
  - The intro is the "both" text.
  - Screenshot: `ac35-activation-ci-officer.png`.

### AC36 details
**Sign-in:**
- `qa-ci` signs in with email and password and lands on **`/ci-location`**.
- The visible tabs are exactly **[tab-ci-location, tab-account]**.
- `ci-location-screen` shows "CI Location is available in the Android app."
- There is no viewfinder.

**Deep links (`/results`, `/`, `/result/scan-1`, `/vendor/scan-1`):**
- Each one ends on `/ci-location`.
- The viewfinder count is 0 and no callable runs.

**Account tab:**
- It shows "Credit Investigation Location" and "Signing out keeps nothing on this phone."

**Screenshots:** `app-web-ci-after-login.png`, `app-web-ci-typed-results.png`, `app-web-ci-account.png`.

## Bugs and observations
- **OBS-1 (cosmetic, backend message):** an inspector-only caller of `getVendorLocation` gets `PERMISSION_DENIED` with the message "This account is not authorized for the CityPass portal." The call comes from the app's CI Location flow, not the portal, so the wording is misleading if it is ever shown. The code is correct (AC39 passes).
- **OBS-2 (QA tooling):** `qa-scripts/seed-roles.mjs` writes generated passwords to `os.tmpdir()`, which on macOS is the per-user temp folder. The header comment says "and printed", but it only prints the file path. This run redirected it with `TMPDIR`. Not a product defect.
- No product defect was found in this feature's web criteria.

## Commands
- `TMPDIR=<scratchpad> node docs/features/ci-location-role/qa-scripts/seed-roles.mjs`
- `node role-ac35.cjs`
- `node role-ac18.cjs`
- `node app-roles.cjs`
- `node ac39-role.mjs CEB-VND-2026-3860`
