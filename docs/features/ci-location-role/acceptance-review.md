PASS

# Acceptance review: ci-location-role (Credit Investigation Location role)

Reviewer: Acceptance Criteria Reviewer (read-only). Date: 2026-12-15. I ran every check below myself in this cycle, one heavy suite at a time. I did not stop the emulators or Metro. All data was synthetic and stayed on localhost.

Verdict: **PASS**. Every [U], [C], [E] and [W] criterion is MET. AC40–AC42 [M] (Android) are **PENDING**, as instructed. Typecheck, lint and every suite pass. There is no critical or major security finding. OBS-1 is a cosmetic nit that the app never displays.

## Checks (this cycle)

| Project | Command | Result |
|---|---|---|
| citypass | `npx jest --ci` / `npx tsc --noEmit` / `npx expo lint` | 78/78 suites, 1093/1093 / exit 0 / exit 0 |
| citypass-portal | `npx jest --ci` / `npx tsc --noEmit` / `npx expo lint` | 130/130 suites, 1504/1504 / exit 0 / exit 0 |
| backend | `npm test` / `npm run lint` / `npm run build` | 828/828 / exit 0 / exit 0 |
| backend | `npm run test:emulator` | exit 0: 48 files, 1114/1114 |

## Security review
- **Callables:** `getVendorLocation` (`get-vendor-location.ts`) and `setVerifiedLocationFor` (`set-verified-location.ts`) call `requireStaff(..., ["ciLocation"], loadOfficer)` first, before any parse, read, geocode or write. `requireStaff` (`lib/auth.ts:38-55`) requires the claim, an active `officers/{uid}`, and the role still present in the doc's `roles`. The emulator `ci-location.test.ts:172-192` covers inspector-only, a stale claim, nothing written and no Storage object. `:142-170` covers officer-only, inactive, signed-out and Super Admin. The unit `set-verified-location.test.ts:157` shows inspector-only is refused before any geocode or transaction. `getVendorLocationPhoto` is unchanged (officer only); `ciLocation`-only is refused (emulator).
- **Rules:** `firestore.rules:24-33` adds `ciLocation` to `hasStaffClaim()`, which only grants reading one's own `officers/{uid}`. `vendors` still needs `isActiveOfficer()`. `storage.rules` adds `isCiLocation()` to `vendor-photos/**` read only. Writes stay officer-only and `ci-location-photos/**` stays closed. Tests: `rules.test.ts:180` (AC13) and `:291` (AC12).
- **Activation and PIN:** `checkActivation` refuses on `channel: "mobile"` only after the token is validated (`check-activation.ts:44-51`), and an unknown channel is `invalid-argument`. `redeemActivationMobile` checks the role before the transaction and again inside it (`:57,:65`), so nothing is written and the token stays usable on the web. `signInWithPin` checks the role only after a correct PIN (`sign-in-with-pin.ts:75-77`): the counter resets, `lastSignInAt` is not set and no token is minted. A wrong PIN still counts. Unit tests assert `tokensCreated === []` (`sign-in-with-pin.test.ts:92-108`, `redeem-activation-mobile.test.ts:122-133`). On the client, `buildSession` signs out and throws `no-app-role` (`auth.firebase.ts:104-110`), and `ActivationService.check` has the backstop (`activation.ts:79`).
- **Error mapping:** raw server text is never shown. `toPinAuthError` and `toCiLocationError` map codes to app strings.

## Criteria

| ID | Status | Evidence |
|---|---|---|
| AC1–AC3 | MET | `lib/roles.ts` (`ciLocation` appended, `APP_ROLES`, `hasAppRole`); `roles.test.ts`, `migrate-admin-tiers.test.ts` |
| AC4 | MET | emulator `accounts.test.ts:527` |
| AC5 | MET | emulator `account-scope.test.ts:324`; portal AC17 |
| AC6 | MET | emulator `ci-location.test.ts:142-192` (see Security) |
| AC7–AC10 | MET | emulator `accounts.test.ts:541,565,585,609`; unit `check-activation.test.ts:66-83` |
| AC11 | MET | unit tests assert that no custom token is created for `no-app-role` |
| AC12, AC13 | MET | `rules.test.ts:291`, `:180` |
| AC14, AC15, AC20 | MET | portal `roles.test.ts`, `account-scope.test.ts`, `activation-mode.test.ts` |
| AC16–AC18 | MET | `RoleChecklist.scope.test.tsx`, `RoleChecklist.a11y.test.tsx`, `UserAccountsScreen.test.tsx`; QA AC35 [W] |
| AC19 | MET | `ActivationPanel.test.tsx:235-265` (CI → QR; CI+officer → both; officer and admin+officer → note; Super Admin → no QR, no note) |
| AC21–AC23 | MET | app `auth.test.ts`, `auth.firebase.test.ts`, `auth.firebase.pin.test.ts` |
| AC24, AC25 | MET | `ActivateScreen.test.tsx`, `LoginPin.test.tsx` |
| AC26 | MET | `role-routing.test.tsx:38-50` (CCTO, admin-only and officer-only × 4 URLs → `/login` with the notice; persisted session cleared) |
| AC27–AC29 | MET | `ScannerTabs.test.tsx:50-80` (exact tab order per role) |
| AC30 | MET | `role-routing.test.tsx:73-89` (`/`, `/results`, `/result/scan-1`, `/vendor/scan-1` → `/ci-location`; no verify or record call) |
| AC31 | MET | `role-routing.test.tsx:91` |
| AC32 | MET | `modules-drawer.test.tsx:170` plus the unchanged sweeper tests |
| AC33 | MET | `CiLocationScreen.tsx:59,73` (`ci-no-role`); `CiLocationScreen.test.tsx:110-` |
| AC34 | MET | `AccountScreen.tsx:27-28`, `use-report-outbox.tsx:125`; `AccountScreen.test.tsx`, `use-report-outbox.test.tsx` |
| AC35–AC39 [W] | MET | ui-test-report (portal picker and QR/no-QR; app web CI-only, officer refused, inspector/both; `getVendorLocation` by role) |
| AC40–AC42 [M] | PENDING | Android manual checks |
| AC43 | MET | see Checks |
| AC44 | MET | no sweepers file was modified after this plan (`find -newer`) |
| AC45 | MET | the app and portal `package.json` files were last modified Dec 7; `citypass/app.json` was last modified Dec 15 00:14, before this plan (13:28) |

## QA items
- **OBS-1 (the refusal says "not authorized for the CityPass portal"): not blocking, nit.** The message is the shared `NOT_AUTHORIZED` in `citypass-backend/functions/src/lib/auth.ts:31`, which `verifyPass` and every staff callable also use. It predates this feature. The app never shows it: `citypass/src/services/ci-location.firebase.ts:55` maps `permission-denied` to `CiLocationError('not-authorized')`, which shows the app's own "This account is not authorized for the CityPass scanner." (`services/ci-location.ts:56`) and signs out (`hooks/use-ci-location.ts:93-94`). Optional fix: a neutral server text such as "This account is not authorized for this action."
- QA's OBS-2 (the seed script's password-file comment) is QA tooling, not product code.

## Defects
1. [nit] `citypass-backend/functions/src/lib/auth.ts:31`: OBS-1, as above. This does not block.
2. [nit] `citypass-backend/storage.rules:22-23`: "the storefront photo an / a CI Location account takes" (a word left over from the role rename). Expected fix: drop "an".

## Scope
- The trees are untracked, so I checked scope with `find -newer feature-plan.md`. The changed files match "Expected changed files", plus the shared ci-pending-status and Addendum B files that the plan names as overlaps.
