# Feature plan: Credit Investigation Location role (`ciLocation`)

## Request
The user's request, verbatim:

> "Please also add vendor manangement role for Credit Investigation Location. In the app, if the role
> is only Credit Investigation Location, CI Location and Account Tab only shows. If Inspector,
> Scanner, Results, Account. If it has inspector and Credit Investigation Location All tabs shows. If
> neither of these, can't access the account or no qr code for activation."

In short: add a new account role, `ciLocation` ("Credit Investigation Location"), under Vendor
Management in the portal. Move the CI Location callables from `inspector` to `ciLocation`. In the
inspector app (`citypass/`), show tabs by role. An account with no app role can't sign in to the app
and gets no activation QR code.

This builds on the uncommitted `ci-location-verification` feature (and its Addendum A) and on
`ci-location-live-view` (and its Addendum B). Both are described in the sibling folders.

## Decisions given by the orchestrator (restated)
- **D1.** New account role `ciLocation`, labelled "Credit Investigation Location". It sits in the
  portal's Vendor Management group next to Inspector. `superAdmin` expands to include it. Admins
  grant and revoke it like any other role (claims plus `officers/{uid}.roles`, through
  `expandRoles` and `claimsForAccount`).
- **D2.** `getVendorLocation` and `setVerifiedLocation` require `ciLocation`. `inspector` alone no
  longer passes. `getVendorLocationPhoto` is unchanged (`officer`, portal).
- **D3.** App tabs:
  - `ciLocation` only: CI Location · Account.
  - `inspector` only: Scanner · Results · Account.
  - Both: Scanner · CI Location · Results · Account.
  - Hidden tabs and routes redirect safely. The CI screen's "for inspectors" gate becomes a
    `ciLocation` gate.
- **D3b.** The Street Sweepers module and the modules drawer keep their rules. A street-sweeper-only
  account works as it does now.
- **D4.** An account with no app role can't sign in to the app (PIN, activation redeem or
  email/password) and sees a clear message. The portal shows no activation QR for it. Portal-only
  accounts still sign in to the portal as before.
- **D5.** Existing data: no migration. Admins grant the new role.

## Exact access rule (answers D3b)
- **App roles** are `inspector`, `ciLocation` and `streetSweeper`. They are defined once per project:
  backend `APP_ROLES`, app `APP_ROLES` and portal `VERIFIER_ROLES`.
- **App sign-in:** allowed only when the account has at least one app role. Every other account is
  refused at sign-in. This includes officer-only, CCTO-only, admin-only and a bare `{superAdmin}`
  without expansion (see Q2).
- **Vendor Management module** (the `(scanner)` route group): `inspector` or `ciLocation`.
  - Inside it, the Scanner and Results tabs and the pushed `result/[scanId]` and `vendor/[scanId]`
    routes need `inspector`.
  - The CI Location tab needs `ciLocation`.
  - The Account tab is always shown.
- **Street Sweepers module:** `streetSweeper`. Unchanged.
- **Drawer:** shown only when the user has both modules. The rule is unchanged, but "Vendor
  Management" now means `inspector` or `ciLocation`.
- **Landing:**
  - `inspector` goes to `/` (Scanner).
  - Otherwise `ciLocation` goes to `/ci-location`.
  - Otherwise `streetSweeper` goes to `/sweepers`.
  - Otherwise `/home`. Sign-in now refuses these accounts, so this route is only a defensive
    fallback.

| Roles (app-relevant)            | App sign-in | Tabs / module                                  | Lands on       |
|---------------------------------|-------------|------------------------------------------------|----------------|
| ciLocation                      | yes         | CI Location · Account                          | `/ci-location` |
| inspector                       | yes         | Scanner · Results · Account                    | `/`            |
| inspector + ciLocation          | yes         | Scanner · CI Location · Results · Account      | `/`            |
| streetSweeper                   | yes         | Street Sweepers (unchanged)                    | `/sweepers`    |
| ciLocation + streetSweeper      | yes         | drawer: Vendor Mgmt (CI · Account) + Sweepers  | `/ci-location` |
| inspector + streetSweeper       | yes         | drawer: as today                               | `/`            |
| officer / ccto / admin only     | **no**      | refused: "no CityPass app role" message        | login          |
| expanded Super Admin            | yes         | all four tabs + Sweepers (drawer)              | `/`            |

## Open questions (each answered with a default; the user can overrule them)

- **Q1. Conflict in D4: "Regenerate activation unavailable" vs. portal-only accounts.**
  - The same activation token serves two purposes:
    - **web:** `redeemActivationWeb` uses it to set a portal password. Creating an account uses it,
      and so does every admin password reset.
    - **mobile:** `redeemActivationMobile` uses it for PIN enrollment.
  - For an officer-only or admin-only account, the link is the **only** way to set or reset the
    portal password (`ActivationPanel` "web" mode, `redeemActivationWeb` doc comment "the admin's
    recovery path").
  - Blocking `regenerateActivation`, or blocking `checkActivation` for every caller, would therefore
    break "portal-only accounts still sign in to the portal as before" for any new or reset account.
  - **Default (recommended): enforce on the app channel, not on the link.**
    - Portal: no QR code for accounts without an app role. This is already true in "web" mode and is
      now explained by a short note. "Regenerate activation" stays available, because it issues
      the web password link. Its confirm text already says "link" and not "QR".
    - Backend:
      - `redeemActivationMobile` and `signInWithPin` refuse accounts without an app role.
      - `checkActivation` refuses them when called with `channel: "mobile"`. The app sends this; the
        portal's web Activate screen sends nothing.
      - `regenerateActivation` is unchanged. Its response never contains a QR (the QR is the same
        link rendered by the portal), so there is nothing to withhold.
  - **Alternative B (only if the user confirms):**
    - Hide Regenerate and refuse `regenerateActivation` for accounts without an app role.
    - This also requires `createAccount` to stop issuing activations for them.
    - Consequence: new officer or admin accounts could never set a portal password. **Not
      recommended.**
- **Q2. Officer-only accounts in the app.**
  - Today, `SCANNER_ROLES = ['inspector','officer']`, so an officer-only account can use the
    Scanner in the app.
  - The request ("If neither of these, can't access") and D4 ("officer … without app roles" is
    portal-only) remove this.
  - **Default:** `officer` is no longer an app role, so officer-only accounts are refused in the app.
    An officer plus `ciLocation` gets CI Location · Account only.
  - The backend `verifyPass`, `lookupPass` and `recordScanAction` keep accepting `officer`
    (unchanged; the portal is not affected).
  - Officers who use the app today need `inspector` granted. This is listed under risks.
- **Q3. Key and order.**
  - The key is `ciLocation`, camelCase like `streetSweeper` and `superAdmin`.
  - Backend: it is **appended** to `MODULE_ROLES`, so `ACCOUNT_ROLES` becomes `officer, inspector,
    streetSweeper, ccto, ciLocation, admin, superAdmin`. This is additive, and the existing claim
    order is unchanged.
  - Portal checklist order: Inspector, Credit Investigation Location, Officer.
  - App badge order (`ACCOUNT_ROLES` in the app): right after `inspector`.
- **Q4. Scoped Admins.**
  - `ciLocation` is a module role, so the existing scope rules apply unchanged. An Admin may
    grant or manage it only when the Admin has `ciLocation` too.
  - **Default:** no special case. A Vendor Management Admin (`inspector` + `officer` + `admin`) can't
    manage CI accounts until a Super Admin gives that Admin `ciLocation`. This is listed under risks.
- **Q5. Existing data (D5).**
  - Inspectors who used CI Location lose it until an admin grants `ciLocation`. **No migration.**
  - **Super Admins are the exception.** `expandRoles` is applied only on writes, so existing Super
    Admin docs and claims lack `ciLocation`, and `requireStaff` never special-cases `superAdmin`.
    The existing, idempotent `npm run migrate-admin-tiers -- --apply` ("re-expand … run this again
    whenever a new role is added to ACCOUNT_ROLES") fixes them.
  - **Default:**
    - Document it as an operator step: first on the local emulators, then on staging or live with
      `--live`, run by the user and never by the pipeline.
    - No code change to that script.
  - See "Local test accounts" below.
- **Q6. Where the PIN check happens.**
  - **Default:** `signInWithPin` checks the app role only **after** a correct PIN. The counter
    resets as usual, but no token is issued and the reason is `no-app-role`.
  - So a wrong PIN still counts, and the role state is never revealed without the PIN.
  - The device is **not** revoked or cleared, because the role may be granted again. The app keeps
    its credential.
- **Q7. Role changes during a session.**
  - Tabs follow the ID token's claims.
  - **Default:** no live claim refresh.
    - A removal already revokes refresh tokens (`updateAccount`), and the next callable returns
      `permission-denied`, which signs the user out (existing behaviour).
    - An added role shows after the next sign-in or token refresh (≤ 1 h). This is documented.
- **Q8. Web build of the app.** A CI-only user on web sees the CI tab's existing web message ("CI
  Location is available in the Android app.") and Account. There is no change.
- **Q9. Older app builds.**
  - Builds from before this change don't know `ciLocation`, so `rolesFromClaims` drops it. A CI-only
    user on an old build is refused with the old "not authorized" text.
  - **Default:** ship the app and the backend together. This is noted as a risk.

## Architecture notes

### Backend (`citypass-backend/functions/src/`)
- **`lib/roles.ts`** (additive only):
  - `MODULE_ROLES = ["officer","inspector","streetSweeper","ccto","ciLocation"]`.
  - New `APP_ROLES = ["inspector","ciLocation","streetSweeper"] as const`.
  - New `hasAppRole(roles: readonly AccountRole[]): boolean`.
  - New `NO_APP_ROLE_MESSAGE = "This account can't use the CityPass app. Ask your administrator for the Inspector or Credit Investigation Location role."`.
  - New `NO_APP_ROLE_REASON = "no-app-role"` and `noAppRole(): HttpsError`, which returns
    `failed-precondition` with `{ reason }`. This one may live in `accounts/store.ts`, so that
    `roles.ts` stays free of `firebase-functions`.
  - `expandRoles`, `claimsForAccount`, `isGrantableRole` and `moduleRolesOf` pick up the new role
    through the arrays. No logic changes.
  - The header comment gains `ciLocation`.
- **`vendors/get-vendor-location.ts`:** `requireStaff(request.auth, ["ciLocation"], loadOfficer)`,
  plus its doc comment.
- **`vendors/set-verified-location.ts`:** the same one-token change at line 69, plus the header
  comment. **Overlap:** Addendum B is editing this file now (geocoder). The change is one argument;
  land it after Addendum B, or rebase onto it.
- **`vendors/get-vendor-location-photo.ts`:** unchanged (`officer`).
- **`accounts/check-activation.ts`:**
  - `parseToken` is unchanged.
  - New optional `channel` in the request: `"mobile" | "web"`, default `"web"`. Any other value
    gives `invalid-argument`.
  - When the channel is `"mobile"` and `!hasAppRole(normalizeRoles(account.roles))`, it throws
    `noAppRole()`. This happens after the token is validated, so an invalid token still gets the
    single `activation-invalid` error.
  - The web channel behaves exactly as now.
- **`accounts/redeem-activation-mobile.ts`:**
  - Inside the transaction, after `readRedeemableActivation`: `if
    (!hasAppRole(normalizeRoles(found.account.roles))) throw noAppRole()`.
  - The transaction aborts, so the token stays unused (it can still be used on the web) and no
    device is written.
- **`accounts/sign-in-with-pin.ts`:**
  - New outcome `{ kind: "no-app-role" }`, returned after a correct PIN when the account doc's
    roles have no app role.
  - `failedAttempts` resets to 0 and `lastSignInAt` is **not** set.
  - It maps to `failed-precondition` `{ reason: "no-app-role" }` with `NO_APP_ROLE_MESSAGE`.
  - A legacy doc without a `roles` array is treated as having no app role. Admin-created
    (activated) accounts always have `roles`.
- **`accounts/regenerate-activation.ts`:** no logic change (Q1). Its doc comment notes that the link
  serves web passwords for every account and PIN enrollment only for app-role accounts.
- **`firestore.rules`:** `hasStaffClaim()` adds `|| request.auth.token.get('ciLocation', false) ==
  true`, so a CI-only user may read their own `officers/{uid}`, like every other staff role. The
  header comments list `ciLocation`. This is additive.
- **`storage.rules`:**
  - New `isCiLocation()`.
  - `vendor-photos/**` read becomes `isOfficer() || isInspector() || isCiLocation()`.
  - Reason: `CiVendorPanel` shows the vendor photo via `getDownloadURL` (`VendorPhoto` →
    `scanService.photoUrl`), which a CI-only user is denied today.
  - Write and delete stay officer-only. `ci-location-photos/**` stays closed. This is additive.
- **`scripts/grant-officer.ts`:** `ROLES` gains `"ciLocation"`, with the usage text updated. This
  is additive, so local accounts can be granted the role from the command line.

### Portal (`citypass-portal/src/`)
- **`services/auth.ts`:**
  - `ModuleRole` adds `'ciLocation'`.
  - `MODULE_ROLES` appends it, in the backend order.
  - The header comment is updated.
- **`constants/modules.ts`:** `MODULE_ENABLED.ciLocation = true`. Required, because it is
  `Record<ModuleRole, boolean>`.
- **`utils/roles.ts`:**
  - `ROLE_LABELS.ciLocation = 'Credit Investigation Location'`.
  - `CHECKLIST_MODULES = ['inspector','ciLocation','officer','streetSweeper','ccto']`.
  - `VENDOR_ROLES = ['inspector','ciLocation','officer']`. The tri-state parent then covers three
    children with no logic change, because `roleTreeState` and `toggleVendorParent` are generic.
  - `moduleRolesOf` picks the role up through `CHECKLIST_MODULES`.
  - `landingPath` is unchanged: a CI-only portal user lands on `/home`, like an inspector-only
    user today.
- **`screens/admin/UserAccounts/RoleChecklist/RoleChecklist.tsx`:**
  - New `Row` "Credit Investigation Location" (`testID="role-ci-location"`) between Inspector and
    Officer under Vendor Management. It uses the same `disabled` and `hint` rules as Inspector
    (`moduleEnabled('ciLocation')`, `lockedBySuper`).
  - The doc comment is updated.
- **`utils/activation-mode.ts`:**
  - `VERIFIER_ROLES = ['inspector','ciLocation','streetSweeper']`.
  - New exported `hasAppRole(roles)`.
  - The mode rules are unchanged: a Super Admin stays `web`, CI only is `verifier`, and CI plus
    officer is `both`.
- **`screens/admin/UserAccounts/ActivationPanel/ActivationPanel.tsx`:**
  - In `web` mode **and** when `!hasAppRole(roles)`, a short info line `NO_APP_QR_TEXT` appears:
    "No app QR code: the CityPass app is for Inspector and Credit Investigation Location
    accounts. This link sets a web portal password." (`testID="activation-no-app-qr"`).
  - Super Admins hold app roles, so they don't get this line.
- **`screens/admin/UserAccounts/UserAccountsScreen.tsx`:** `regenerateMessage` is unchanged. It
  already says "link" for web mode. No new code is expected; only tests are added.
- The web `ActivateScreen` keeps calling `checkActivation` without a `channel`, so it is unchanged.

### Inspector app (`citypass/src/`)
- **`services/auth.ts`:**
  - `AccountRole` adds `'ciLocation'`. `ACCOUNT_ROLES` inserts it after `'inspector'`.
  - `ROLE_LABELS.ciLocation = 'Credit Investigation Location'`.
  - The header comment is updated.
  - New helpers, all pure:
    - `APP_ROLES = ['inspector','ciLocation','streetSweeper']`;
    - `canUseScanner(roles)` = `inspector`;
    - `canUseCiLocation(roles)` = `ciLocation`;
    - `canScan(roles)` is **redefined** as "has the Vendor Management module" = `inspector ||
      ciLocation`. Its name is kept because `screens/sweepers/RouteList/RouteListScreen.tsx`
      (read-only for us) uses it for `sweeperOnly`, and that meaning ("has the other module")
      stays correct. Its doc comment says so;
    - `SCANNER_ROLES` becomes `['inspector','ciLocation']` (the Vendor Management module roles). The
      `officer` entry is removed (Q2);
    - `hasAnyModule` is unchanged (`canScan || canSweep`), so it now equals "has an app role";
    - `vendorLandingPath(roles): '/' | '/ci-location'` returns `'/'` when `canUseScanner`, and
      `'/ci-location'` otherwise;
    - `landingPath`: `canUseScanner` → `'/'`; `canUseCiLocation` → `'/ci-location'`; `canSweep` →
      `'/sweepers'`; else `'/home'`. `LandingPath` adds `'/ci-location'`.
  - `AUTH_ERROR_MESSAGES`: new code `'no-app-role'`, with the text "This account can't use the
    CityPass app. Ask your administrator for the Inspector or Credit Investigation Location role."
    This is the same text as the backend's.
  - `PinErrorReason` adds `'no-app-role'` with the same text.
- **`services/auth.firebase.ts` `buildSession`:**
  - When `roles.length === 0 || !hasAnyModule(roles)`, it signs out and throws
    `AuthError('no-app-role')`.
  - Email/password sign-in, restore and `onSessionChange` all go through `buildSession`.
  - `signInWithToken` maps `AuthError('no-app-role')` to `PinAuthError('no-app-role')`.
  - The header comment is updated.
- **`hooks/use-auth.tsx`:** the restore notice also shows for `no-app-role`. Today only
  `not-authorized` is shown.
- **`services/activation.ts`:**
  - `checkActivation(token)` sends `{ token, channel: 'mobile' }`.
  - `toPinAuthError` maps `failed-precondition` with reason `no-app-role` to
    `PinAuthError('no-app-role')`.
  - `ActivationService.check` adds a client backstop: if the preview's roles have no app role, it
    throws `PinAuthError('no-app-role')`. This covers an older backend.
- **`services/firebase/dto.ts`:** `checkActivation.req` becomes `{ token: string; channel?: 'mobile'
  | 'web' }`. **Overlap:** `ci-pending-status` edits `VerifyPassDto` in this file. The lines are
  different.
- **Navigation:**
  - **`navigations/ScannerNavigator/ScannerTabs.tsx`:**
    - It reads `useAuth().session.user.roles`.
    - Each tab is wrapped in `Tabs.Protected`:
      - `index` and `results`: `guard={canUseScanner(roles)}`;
      - `ci-location`: `guard={canUseCiLocation(roles)}`;
      - `account` is not wrapped.
    - Every `redirectTo` is `vendorLandingPath(roles)`.
    - Order: Scanner · CI Location · Results · Account.
    - The doc comment is updated.
  - **`navigations/ScannerNavigator/ScannerStack.tsx`:** `result/[scanId]` and `vendor/[scanId]` are
    wrapped in `Stack.Protected guard={canUseScanner(roles)} redirectTo="/ci-location"`.
  - **`navigations/ModulesNavigator/ModulesDrawerContent.tsx`:** the Vendor Management item's
    `href` becomes `vendorLandingPath(roles)` instead of the fixed `'/'`. The visibility rule is
    unchanged.
  - `ModulesDrawer.tsx`, `MenuButton.tsx` and `RootNavigator.tsx` have **no code change**. Their
    `canScan`, `hasAnyModule` and `landingPath` calls pick up the new meaning.
- **`hooks/use-report-outbox.tsx`:** `scanner` uses `canUseScanner`, so it is inspector only. Scan
  reports need `inspector` or `officer` on the server, and a CI-only user never creates any.
- **`screens/scanner/Account/AccountScreen.tsx`:** the sign-out hint uses `canUseScanner`. A CI-only
  user gets "Signing out keeps nothing on this phone." This text is new:
  `CI_ONLY_SIGN_OUT_TEXT`. A sweeper user's text is unchanged.
- **`screens/scanner/CiLocation/CiLocationScreen.tsx`:**
  - `CI_NOT_INSPECTOR` is replaced by `CI_NO_ROLE = 'CI Location is for Credit Investigation
    Location accounts.'`, with `testID="ci-no-role"`.
  - The gate is `canUseCiLocation(roles)`.
  - The tab is already hidden for these users, so this is defence in depth.
  - **Overlap:** the doc comment and line 57 only. No `CiLocationFlow` change.

## Affected areas
- **Screens:**
  - App: `CiLocationScreen` (gate), `AccountScreen` (text).
  - Portal: `RoleChecklist`, `ActivationPanel`.
- **Components:** none new.
- **Hooks / services / types:**
  - Backend: `roles.ts`, the activation callables, the CI callables.
  - App: `services/auth.ts`, `auth.firebase.ts`, `activation.ts`, `firebase/dto.ts`,
    `use-auth.tsx`, `use-report-outbox.tsx`, and the jest fakes.
  - Portal: `services/auth.ts`, `constants/modules.ts`, `utils/roles.ts`,
    `utils/activation-mode.ts`.
- **Navigation:**
  - App: `ScannerTabs` (`Tabs.Protected`), `ScannerStack` (`Stack.Protected`),
    `ModulesDrawerContent` (href).
  - Portal: none.
- **APIs:**
  - `getVendorLocation` and `setVerifiedLocation` change role.
  - `checkActivation` gets an optional `channel`.
  - `redeemActivationMobile` and `signInWithPin` add a refusal.
  - `firestore.rules` and `storage.rules` get additive changes.
  - `regenerateActivation`, `createAccount`, `updateAccount` and `getVendorLocationPhoto` have no
    logic change.

## Dependencies and risks
- **Packages:** none new.
- **Native / dev build needed:** no. This is JavaScript only. No `app.json` change.
- **Expo API check:**
  - The plan relies on `Tabs.Protected` (from `expo-router/js-tabs`), `Stack.Protected` and
    `redirectTo`.
  - I had no docs-fetch tool in this session. I confirmed them against the **installed
    expo-router 58.0.32 typings**:
    - `build/layouts/TabsClient.d.ts:41 Protected`;
    - `build/views/Protected.d.ts`: `{ guard: boolean; redirectTo?: Href }`.
  - The app already uses `Stack.Protected` and `Drawer.Protected` the same way.
  - **Before coding, the developer must confirm against
    https://docs.expo.dev/versions/v58.0.0/ and https://docs.expo.dev/router/advanced/protected/,
    as `AGENTS.md` requires.** In particular, confirm that a protected-out tab is removed from the
    tab bar and that a deep link to it follows `redirectTo`.
- **Risks:**
  - *Loss of CI access at deploy (D5):* every inspector who uses CI Location today, and every
    existing Super Admin, loses it until `ciLocation` is granted. For Super Admins, that means
    rerunning `migrate-admin-tiers`. Mitigation: a release note with both steps.
  - *Officers lose the app Scanner (Q2):* officer-only accounts are refused in the app after this
    ships. Mitigation: grant `inspector` before release where needed. The refusal message names the
    roles to ask for.
  - *Scoped Admins (Q4):* a Vendor Management Admin can't create or edit CI accounts until given
    `ciLocation`. Accounts that already hold `ciLocation` drop out of that Admin's list, because of
    the existing "every module role in scope" rule.
  - *Old app builds (Q9):* CI-only users on a build from before this change are refused. Ship both
    together.
  - *Claims timing (Q7):* added roles appear after the next sign-in or token refresh.
  - *Rules change:* a CI-only user can now read `vendor-photos/**` (all vendors) and their own
    `officers/{uid}`. This matches inspectors; no write access is added.
  - *Concurrent work:*
    - `set-verified-location.ts`, `test/emulator/ci-location.test.ts` and
      `test/unit/set-verified-location.test.ts` are shared with **live-view Addendum B**.
    - `test/emulator/ci-location.test.ts` and `citypass/src/services/firebase/dto.ts` are shared with
      **ci-pending-status**.
    - `ci-pending-status` declares `firestore.rules` and `storage.rules` "not changed". This feature
      changes them, additively, so they don't conflict, but its scope-guard check must not be run
      against this diff.
    - Merge order: Addendum B, then ci-pending-status, then this feature, rebasing the small
      one-line role changes.
  - *Street sweepers:* no file under `citypass/src/app/(app)/sweepers`,
    `citypass/src/screens/sweepers`, `citypass-portal/src/screens/sweepers`,
    `citypass-portal/src/app/(app)/sweepers` or `citypass-backend/functions/src/sweepers` changes.
    `RouteListScreen`'s `!canScan` keeps its meaning.

### Local test accounts (impact)
- **Emulator test fixtures:**
  - `ci-location.test.ts` creates `ciinspector1` with `["inspector"]`. That fixture becomes
    `["inspector","ciLocation"]`, so its `verifyPass` cases still pass. New fixtures:
    `cionly1` (`["ciLocation"]`, succeeds) and `inspectoronly1` (`["inspector"]`, refused).
  - Super Admin fixtures use `ALL_ROLES = [...ACCOUNT_ROLES]`, so they pick the role up
    automatically.
  - `rules.test.ts` has a hard-coded `ALL` list, which gains `ciLocation`.
- **App Jest fakes (`jest/fakes/data.ts`):**
  - New `TEST_CI` (`['ciLocation']`) and `TEST_INSPECTOR_CI` (`['inspector','ciLocation']`).
  - `TEST_OFFICER` and `TEST_CCTO` remain, but are now refused at sign-in.
  - `FAKE_ACTIVATIONS` gains a CI-only token and an officer-only token.
- **QA seed scripts from the earlier features:**
  - `ci-location-verification/qa-scripts/seed-ci.mjs:50` and
    `ci-location-live-view/qa-scripts/seed-lv.mjs:64` set an explicit list (`officer, inspector,
    admin, superAdmin`) without `ciLocation`. Their QA account would be refused by the CI callables.
  - Both get `'ciLocation'` appended. This is a one-word additive change in docs-only scripts.
- **Local emulator data:**
  - Super Admins created earlier need `npm run migrate-admin-tiers -- --apply` with the emulator
    environment variables set.
  - Inspectors who test CI need `npm run grant-officer -- --email <e> --role ciLocation` on the
    emulators, or a grant from the portal.
  - The phone must sign out and in again.

## Implementation steps
Each step is one reviewable commit. The backend comes first.

1. **Backend roles.**
   - `lib/roles.ts`: append `ciLocation`; add `APP_ROLES`, `hasAppRole` and the no-app-role
     message and reason. Add `noAppRole()` in `accounts/store.ts`.
   - Unit tests: `roles.test.ts` (AC1–AC3).
   - Update the hard-coded role lists in the unit tests: `account-input`, `account-scope`,
     `migrate-admin-tiers` and `auth`, only where they list every role.
2. **Backend CI callables.**
   - `get-vendor-location.ts` and `set-verified-location.ts` move to `["ciLocation"]` (after
     Addendum B lands).
   - Update `test/unit/set-verified-location.test.ts` (claim `ciLocation: true`) and the fixtures
     and the new AC6 cases in `test/emulator/ci-location.test.ts`.
3. **Backend activation channel.**
   - `check-activation.ts` (`channel`), `redeem-activation-mobile.ts` and `sign-in-with-pin.ts`.
   - Doc comment in `regenerate-activation.ts`.
   - Unit tests: `redeem-activation-mobile.test.ts` and a new `check-activation.test.ts` for
     channel parsing.
   - Emulator tests: `accounts.test.ts` (AC7–AC11).
4. **Rules.** `firestore.rules` and `storage.rules`, additive. `rules.test.ts` (AC12–AC13).
5. **CLI.** `scripts/grant-officer.ts` `ROLES`. Then run `npm run build`, `npm run lint`,
   `npm test` and `npm run test:emulator`.
6. **Portal roles.**
   - `services/auth.ts`, `constants/modules.ts` and `utils/roles.ts`.
   - Tests: `utils/__tests__/roles.test.ts` and `account-scope` tests (AC14–AC15).
7. **Portal UI.**
   - The `RoleChecklist` row; `activation-mode.ts` (`VERIFIER_ROLES`, `hasAppRole`);
     `ActivationPanel` `NO_APP_QR_TEXT`.
   - Tests: `RoleChecklist.scope.test.tsx`, `UserAccountsScreen.test.tsx`,
     `ActivationPanel.test.tsx` and `activation-mode.test.ts` (AC16–AC20).
8. **App role helpers and sign-in.**
   - `services/auth.ts`, `auth.firebase.ts`, `activation.ts`, `firebase/dto.ts` and `use-auth.tsx`.
   - `jest/fakes/auth.ts`: `signIn`, `restoreSession`, `activateWithPin`, `signInWithPin` and `check`
     apply the app-role rule the same way.
   - `jest/fakes/data.ts`.
   - Tests: `auth.test.ts`, `auth.firebase.test.ts`, `auth.firebase.pin.test.ts` and
     `ActivateScreen.test.tsx` (AC21–AC26).
9. **App navigation.**
   - `ScannerTabs` (`Tabs.Protected`), `ScannerStack` (`Stack.Protected`) and
     `ModulesDrawerContent` (href).
   - `use-report-outbox.tsx`, `AccountScreen` and the `CiLocationScreen` gate.
   - Tests: `ScannerTabs.test.tsx`, `role-routing.test.tsx`, `modules-drawer.test.tsx`,
     `auth-guard.test.tsx` and `CiLocationScreen.test.tsx` (AC27–AC34).
10. **QA seed scripts.**
    - Append `'ciLocation'` in `seed-ci.mjs` and `seed-lv.mjs`.
    - Add `docs/features/ci-location-role/qa-scripts/seed-roles.mjs`. It creates synthetic emulator
      accounts:
      - `qa-ci@example.test` (`ciLocation`);
      - `qa-insp@example.test` (`inspector`);
      - `qa-both@example.test` (`inspector`, `ciLocation`);
      - `qa-officer@example.test` (`officer`);
      - `qa-ci-sweeper@example.test` (`ciLocation`, `streetSweeper`);
      - an expanded Super Admin.

      Emulator endpoints only.
11. **Checks.**
    - `citypass/` and `citypass-portal/`: `npx tsc --noEmit`, `npx expo lint` and `npx jest`.
    - Backend: build, lint, `npm test` and `npm run test:emulator`.
    - The web checks AC35–AC39, then the manual Android checks AC40–AC42.

## Acceptance criteria
Test levels:
- **[U]** unit: backend Vitest, app or portal Jest.
- **[C]** component or router test: RNTL or `expo-router/testing-library` with the in-memory fakes.
- **[E]** backend emulator test: `npm run test:emulator`, a `demo-` project, synthetic accounts and
  vendors.
- **[W]** web check: the portal on web, or the app's web build, against the local emulators, with
  synthetic data only.
- **[M]** manual check on an Android phone against the local emulators.

### Backend: roles
- **AC1 [U]**
  - `ACCOUNT_ROLES` equals `["officer","inspector","streetSweeper","ccto","ciLocation","admin","superAdmin"]`.
  - `isGrantableRole("ciLocation")` is true.
  - `moduleRolesOf(["ciLocation","admin"])` is `["ciLocation"]`.
- **AC2 [U]**
  - `expandRoles(["superAdmin"])` contains `ciLocation`.
  - `claimsForAccount(expandRoles(["superAdmin"]), { team: "x" })` has `ciLocation: true` and keeps
    `team`.
  - `withoutRoleClaims` removes `ciLocation`.
  - `migrate-admin-tiers` `planFor` returns `re-expand` for a Super Admin doc that lacks only
    `ciLocation`.
- **AC3 [U]**
  - `hasAppRole` is true for `["inspector"]`, `["ciLocation"]` and `["streetSweeper"]`.
  - It is false for `["officer"]`, `["ccto"]`, `["admin"]`, `["officer","admin"]`, `["superAdmin"]`
    (unexpanded) and `[]`.
- **AC4 [E]**
  - A Super Admin's `createAccount` with `roles: ["ciLocation"]` stores doc `roles:
    ["ciLocation"]` and claim `ciLocation: true`.
  - `updateAccount` removing it clears the claim and revokes refresh tokens. This is the existing
    removal rule.
- **AC5 [E]** Scoped Admins:
  - An Admin with modules `inspector` + `officer` gets `permission-denied` `out-of-scope` when
    granting `ciLocation`.
  - The same Admin with `ciLocation` added succeeds.
  - The `ciLocation` checklist row is disabled with "Not in your access" for the first Admin (see
    AC17).

### Backend: CI callables (D2)
- **AC6 [E]** `getVendorLocation` and `setVerifiedLocation`:
  - `["ciLocation"]` succeeds, and so do `["inspector","ciLocation"]` and an expanded Super Admin.
  - `["inspector"]` alone, `["officer"]`, an inactive `ciLocation` account, a doc whose `roles`
    no longer include `ciLocation` (claim still set) and a signed-out caller are refused with
    `permission-denied` / `unauthenticated`. Nothing is written and no Storage object is left.
  - `getVendorLocationPhoto` still succeeds for `officer` and is refused for `ciLocation`-only.
  - Every other existing `ci-location.test.ts` case passes with the updated fixtures.

### Backend: app-channel enforcement (D4, Q1)
- **AC7 [E]** `checkActivation` with a valid token for an `officer`-only account:
  - with no `channel` or `"web"`: it returns the preview as today;
  - with `channel: "mobile"`: it fails with `failed-precondition` `{ reason: "no-app-role" }`.
  - For a `ciLocation`-only account, `"mobile"` succeeds.
  - An invalid token gives `activation-invalid` on both channels.
  - `channel: "x"` gives `invalid-argument`.
- **AC8 [E]** `redeemActivationMobile` for an `officer`-only account fails with `no-app-role`:
  - no `staffDevices` doc is written;
  - the account's other devices are not revoked;
  - the token's `usedAt` stays null;
  - `redeemActivationWeb` with the same token then succeeds.

  For `ciLocation`-only it succeeds and returns `roles: ["ciLocation"]`.
- **AC9 [E]** `signInWithPin` on a phone enrolled while the account was `inspector`, after
  `updateAccount` changed the roles to `["officer"]`:
  - a correct PIN gives `failed-precondition` `{ reason: "no-app-role" }` and no custom token;
  - `failedAttempts` is 0 and the device stays `active`;
  - a wrong PIN still gives `wrong-pin` and counts.

  After `ciLocation` is granted again, the same PIN signs in.
- **AC10 [E]** `regenerateActivation` still works for an `officer`-only account and returns a token.
  For an `admin`-only account, the same token sets a web password.
- **AC11 [U]** `sign-in-with-pin` and `redeem-activation-mobile` never call `signInTokenFor` /
  `createCustomToken` for a `no-app-role` outcome. Checked with the injected or mocked Auth.

### Backend: rules
- **AC12 [E]** Storage: a `{ ciLocation: true }` token can `getDownloadURL` / `getMetadata` on
  `vendor-photos/{id}/seed.png`. It can't write or delete there, and it can't read
  `ci-location-photos/**`. Every existing storage rules test passes.
- **AC13 [E]** Firestore: a `ciLocation`-only user can read their own `officers/{uid}` and nothing
  else (not `vendors`, `associations` or another officer doc). Every existing rules test passes,
  with `ALL` including `ciLocation`.

### Portal
- **AC14 [U]**
  - `ROLE_LABELS.ciLocation === 'Credit Investigation Location'`.
  - `isRoleVisible('ciLocation')` is true.
  - `VENDOR_ROLES` equals `['inspector','ciLocation','officer']`.
  - `roleTreeState` is `'mixed'` for `['ciLocation']` and `true` for all three.
  - `toggleVendorParent([], true)` selects all three.
  - `expandRoles(['superAdmin'])` includes `ciLocation`.
- **AC15 [U]**
  - `scopeOf(['admin','inspector','officer'])` can't manage or grant `['ciLocation']` or
    `['inspector','ciLocation']`.
  - `scopeOf(['admin','inspector','ciLocation'])` can.
- **AC16 [C]**
  - Under "Vendor Management", the role checklist shows Inspector, Credit Investigation Location
    (`role-ci-location`) and Officer, in that order.
  - Ticking it adds `ciLocation` to the saved roles.
  - Ticking Super Admin checks and locks it.
  - Unticking Super Admin restores the earlier selection.
- **AC17 [C]**
  - For a scoped Admin without `ciLocation`, the row is disabled with "Not in your access".
  - For a Super Admin viewer, it is enabled.
- **AC18 [C]** An account row with `['ciLocation']` shows the badge "Credit Investigation Location".
  "No portal role" does not appear.
- **AC19 [C]** `ActivationPanel`:
  - `['ciLocation']` shows the QR code (`activation-qr`) with `VERIFIER_INTRO`.
  - `['ciLocation','officer']` shows the QR and `BOTH_INTRO`.
  - `['officer']` and `['admin','officer']` show **no** QR, the link, and `activation-no-app-qr`
    with "No app QR code: the CityPass app is for Inspector and Credit Investigation Location
    accounts. This link sets a web portal password."
  - An expanded Super Admin shows no QR and **no** `activation-no-app-qr` line.
- **AC20 [U]**
  - `activationModeFor(['ciLocation'])` is `'verifier'`.
  - `['ciLocation','officer']` is `'both'`.
  - `['officer']` is `'web'`.
  - The Super Admin set is `'web'`.
  - `hasAppRole` matches AC3.

### App: roles and sign-in
- **AC21 [U]** `services/auth.ts`:
  - `rolesFromClaims({ ciLocation: true })` is `['ciLocation']`.
  - `canUseScanner` is true only with `inspector`.
  - `canUseCiLocation` is true only with `ciLocation`.
  - `canScan` is true with `inspector` or `ciLocation`, and false for `['officer']`.
  - `hasAnyModule` is false for `['officer']`, `['ccto']`, `['admin']` and `['superAdmin']`, and
    true for `['ciLocation']` and `['streetSweeper']`.
  - `landingPath`:
    - `['ciLocation']` → `'/ci-location'`;
    - `['ciLocation','streetSweeper']` → `'/ci-location'`;
    - `['inspector','ciLocation']` → `'/'`;
    - `['streetSweeper']` → `'/sweepers'`;
    - all roles → `'/'`.
- **AC22 [U]** `auth.firebase.ts`:
  - Email/password sign-in for a user whose claims are only `officer` (or `ccto`, or `admin`) signs
    out of Firebase and rejects with `AuthError('no-app-role')` and the exact `NO_APP_ROLE` text.
  - `restoreSession` for such a persisted user rejects the same way.
  - `ciLocation`-only builds a session.
- **AC23 [U]**
  - `toPinAuthError` maps `failed-precondition` `{reason:'no-app-role'}` to
    `PinAuthError('no-app-role')`.
  - `createActivationApi.checkActivation` sends `{ token, channel: 'mobile' }`.
  - `ActivationService.check` rejects with `no-app-role` when the preview roles are `['officer']`,
    even when the server returned them (client backstop).
- **AC24 [C]** Activate screen:
  - Scanning an officer-only activation shows the `activate-error` banner with the no-app-role text.
  - The PIN step is not reached and `activateWithPin` is not called.
  - A CI-only activation reaches the PIN step and, after the PIN, lands on `/ci-location`.
- **AC25 [C]** PIN sign-in that fails with `no-app-role` shows the message on the PIN screen and keeps
  the enrolled credential. `enrolledAccount` is still set.
- **AC26 [C]**
  - The login form for an officer-only user shows the no-app-role message and stays on `/login`.
  - A previously persisted officer-only session restores to `/login` with that notice. The
    `/home` screen is never shown.

### App: tabs and routes (D3)
- **AC27 [C]** CI-only (`TEST_CI`):
  - The tab bar shows exactly `tab-ci-location` and `tab-account`, in that order.
  - `tab-scanner` and `tab-results` are absent.
  - Signing in lands on `/ci-location` with `ci-location-screen` shown.
- **AC28 [C]** Inspector-only:
  - The tab bar shows exactly `tab-scanner`, `tab-results` and `tab-account`, in that order.
  - It lands on `/` with the viewfinder.
- **AC29 [C]** Inspector plus CI, and an expanded Super Admin: the tabs are `tab-scanner`,
  `tab-ci-location`, `tab-results` and `tab-account`, in that order.
- **AC30 [C]** Deep links for CI-only:
  - `/`, `/results`, `/result/scan-1` and `/vendor/scan-1` each end on `/ci-location`.
  - No viewfinder from the Scanner tab mounts, and no scan or report call is made.
- **AC31 [C]** Deep links for inspector-only: `/ci-location` ends on `/`, and `ci-location-screen`
  never renders.
- **AC32 [C]** Street Sweepers (D3b):
  - A `streetSweeper`-only user still lands on `/sweepers` with no Vendor Management tabs. All
    existing role-routing and modules-drawer sweeper tests pass unchanged.
  - A `ciLocation`+`streetSweeper` user gets the drawer button. The drawer lists Vendor Management
    and Street Sweepers. "Vendor Management" navigates to `/ci-location`, which shows CI Location
    and Account only.
- **AC33 [C]**
  - `CiLocationScreen` rendered directly for a session without `ciLocation` shows `ci-no-role` ("CI
    Location is for Credit Investigation Location accounts.").
  - No camera and no `requestForegroundPermissionsAsync` happen.
  - With `ciLocation` (and no `inspector`), the full CI flow renders.
  - Every other existing `CiLocationScreen` test passes.
- **AC34 [C]**
  - The Account tab for CI-only shows the "Credit Investigation Location" badge and the CI-only
    sign-out text.
  - `ReportOutboxProvider` does not send for a CI-only session (`canUseScanner` false).

### Web checks (local emulators, synthetic accounts from `seed-roles.mjs`)
- **AC35 [W]** Portal at 1280 px:
  - User Accounts → New account shows Credit Investigation Location under Vendor Management, next
    to Inspector.
  - Creating `qa-ci` shows the activation QR.
  - Creating an officer-only account shows the link, no QR, and the no-app-QR note.
  - Screenshots are saved.
- **AC36 [W]** App web build:
  - `qa-ci` signs in with email and password and sees CI Location (the web message) and Account
    only.
  - Typing `/results` in the URL bar ends on `/ci-location`.
  - Screenshots are saved.
- **AC37 [W]** App web build: `qa-officer` signing in sees the no-app-role message and stays on
  `/login`.
- **AC38 [W]** App web build: `qa-insp` sees Scanner, Results and Account; `qa-both` sees all four.
- **AC39 [W]** A synthetic script calls `getVendorLocation` on the emulator: as `qa-insp` it gets
  `permission-denied`, and as `qa-ci` it succeeds.

### Manual (Android phone, local emulators)
- **AC40 [M]** Activate `qa-ci` by scanning its portal QR and creating a PIN. The app opens on CI
  Location with only CI Location and Account tabs. A full CI save works, including the vendor photo
  in the panel.
- **AC41 [M]** In the app's activation scanner, scan an officer-only account's link (shown as text
  or a QR from a test page). The no-app-role message appears, and the same link still sets a
  password in the portal afterwards.
- **AC42 [M]** On a phone enrolled as `qa-insp`, the portal adds `ciLocation`. After signing out and
  in with the PIN, all four tabs show. Removing `inspector` and signing in again shows CI Location
  and Account only.

### Quality gates and scope
- **AC43** These pass: `npx tsc --noEmit`, `npx expo lint` and `npx jest` in `citypass/` and
  `citypass-portal/`; `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator` in
  `citypass-backend/functions/`.
- **AC44** This feature's diff touches none of these:
  - `citypass/src/app/(app)/sweepers/**`;
  - `citypass/src/screens/sweepers/**`;
  - `citypass-portal/src/screens/sweepers/**`;
  - `citypass-portal/src/app/(app)/sweepers/**`;
  - `citypass-backend/functions/src/sweepers/**`.

  The changes to the shared role lists are additive. The only removal is `officer` from the app's
  `SCANNER_ROLES` (Q2).
- **AC45** No new dependency in any `package.json`, and no `app.json` change.

## Test plan
- **Backend unit (Vitest):**
  - `test/unit/roles.test.ts` (AC1–AC3).
  - `migrate-admin-tiers.test.ts` (AC2).
  - `redeem-activation-mobile.test.ts` and `check-activation.test.ts` (new) (AC7–AC8 parsing, AC11).
  - `set-verified-location.test.ts`: claim fixture.
  - The role lists in `account-input`, `account-scope` and `auth` tests, where they enumerate roles.
- **Backend emulator:**
  - `ci-location.test.ts` (AC6).
  - `accounts.test.ts` (AC4, AC7–AC10).
  - `account-scope.test.ts` (AC5).
  - `rules.test.ts` (AC12–AC13).
  - All with synthetic `demo-` data.
- **Portal Jest:**
  - `utils/__tests__/roles.test.ts`, `account-scope` tests and `activation-mode.test.ts` (AC14,
    AC15, AC20).
  - `RoleChecklist.scope.test.tsx`, `UserAccountsScreen.test.tsx` and `ActivationPanel.test.tsx`
    (AC16–AC19).
  - `hidden-modules.test.tsx` and `role-routing.test.tsx`, updated only if they enumerate modules.
- **App Jest:**
  - `services/__tests__/auth.test.ts` (AC21).
  - `auth.firebase.test.ts` and `auth.firebase.pin.test.ts` (AC22, AC23, AC25).
  - `ActivateScreen.test.tsx` (AC24).
  - `navigations/__tests__/role-routing.test.tsx` (AC26–AC31, rewritten for officer and CCTO
    refusal), `ScannerTabs.test.tsx` (AC27–AC29), `modules-drawer.test.tsx` (AC32) and
    `auth-guard.test.tsx`.
  - `CiLocationScreen.test.tsx` (AC33) and `AccountScreen` tests (AC34).
- **Web:** AC35–AC39, with screenshots and `seed-roles.mjs` in
  `docs/features/ci-location-role/`, using emulator endpoints only.
- **Manual:** AC40–AC42 on an Android development build with `adb reverse` to the emulators.

## Expected changed files

### Backend (`citypass-backend/`)
- `functions/src/lib/roles.ts`
- `functions/src/accounts/store.ts` (`noAppRole()`)
- `functions/src/accounts/check-activation.ts`
- `functions/src/accounts/redeem-activation-mobile.ts`
- `functions/src/accounts/sign-in-with-pin.ts`
- `functions/src/accounts/regenerate-activation.ts` (doc comment only)
- `functions/src/vendors/get-vendor-location.ts`
- `functions/src/vendors/set-verified-location.ts` (one argument + comment; **shared with Addendum B**)
- `firestore.rules` (additive)
- `storage.rules` (additive)
- `functions/scripts/grant-officer.ts` (`ROLES` additive)
- `functions/test/unit/roles.test.ts`
- `functions/test/unit/migrate-admin-tiers.test.ts`
- `functions/test/unit/redeem-activation-mobile.test.ts`
- `functions/test/unit/check-activation.test.ts` (new)
- `functions/test/unit/set-verified-location.test.ts` (**shared with Addendum B**)
- `functions/test/unit/account-input.test.ts`, `account-scope.test.ts`, `auth.test.ts` (only where
  they enumerate every role)
- `functions/test/emulator/ci-location.test.ts` (**shared with Addendum B and ci-pending-status**)
- `functions/test/emulator/accounts.test.ts`
- `functions/test/emulator/account-scope.test.ts`
- `functions/test/emulator/rules.test.ts`

### Inspector app (`citypass/`)
- `src/services/auth.ts`
- `src/services/auth.firebase.ts`
- `src/services/activation.ts`
- `src/services/firebase/dto.ts` (`checkActivation.req` only; **shared with ci-pending-status**)
- `src/hooks/use-auth.tsx`
- `src/hooks/use-report-outbox.tsx`
- `src/navigations/ScannerNavigator/ScannerTabs.tsx`
- `src/navigations/ScannerNavigator/ScannerStack.tsx`
- `src/navigations/ModulesNavigator/ModulesDrawerContent.tsx`
- `src/screens/scanner/CiLocation/CiLocationScreen.tsx` (gate only)
- `src/screens/scanner/Account/AccountScreen.tsx`
- `jest/fakes/auth.ts`, `jest/fakes/data.ts`
- Tests:
  - `src/services/__tests__/auth.test.ts`, `auth.firebase.test.ts`, `auth.firebase.pin.test.ts`;
  - `src/screens/shared/Activate/__tests__/ActivateScreen.test.tsx`;
  - `src/navigations/__tests__/role-routing.test.tsx`, `modules-drawer.test.tsx`,
    `auth-guard.test.tsx`;
  - `src/navigations/ScannerNavigator/__tests__/ScannerTabs.test.tsx`;
  - `src/screens/scanner/CiLocation/__tests__/CiLocationScreen.test.tsx`;
  - the Account screen test, if present.

### Portal (`citypass-portal/`)
- `src/services/auth.ts`
- `src/constants/modules.ts`
- `src/utils/roles.ts`
- `src/utils/activation-mode.ts`
- `src/screens/admin/UserAccounts/RoleChecklist/RoleChecklist.tsx`
- `src/screens/admin/UserAccounts/ActivationPanel/ActivationPanel.tsx`
- Tests:
  - `src/utils/__tests__/roles.test.ts`, `src/utils/__tests__/activation-mode.test.ts`, and the
    `account-scope` test;
  - `src/screens/admin/UserAccounts/__tests__/RoleChecklist.scope.test.tsx`,
    `UserAccountsScreen.test.tsx`, `ActivationPanel.test.tsx`;
  - `src/navigations/__tests__/hidden-modules.test.tsx` (only if it enumerates modules).
- Docs:
  - `docs/features/ci-location-role/feature-plan.md` (this file);
  - `docs/features/ci-location-role/qa-scripts/seed-roles.mjs` (new);
  - `docs/features/ci-location-verification/qa-scripts/seed-ci.mjs` and
    `docs/features/ci-location-live-view/qa-scripts/seed-lv.mjs` (append `'ciLocation'` only).

### Not changed (scope guard)
- Street Sweepers files in all three projects (AC44), including
  `citypass/src/screens/sweepers/RouteList/RouteListScreen.tsx`.
- `citypass/src/navigations/ModulesNavigator/ModulesDrawer.tsx`, `MenuButton.tsx` and
  `RootNavigators/RootNavigator.tsx`. Their behaviour changes only through the helpers.
- `citypass/src/app/(home)/**`, kept as a defensive fallback.
- Backend:
  - `vendors/get-vendor-location-photo.ts`, `verify-pass.ts`, `lookup-pass.ts`;
  - `scans/record-scan-action.ts`;
  - `accounts/create-account.ts`, `update-account.ts`, `redeem-activation-web.ts`;
  - `lib/account-scope.ts`, `lib/auth.ts`, `lib/types.ts`;
  - `scripts/migrate-admin-tiers.ts`.
- Portal:
  - `VendorEditPanel/**`, `LocationSourceBadge/**` and `VendorLocationDialog/**` (Addendum B and
    ci-pending-status);
  - `src/services/firebase/dto.ts`;
  - the web `ActivateScreen`.
