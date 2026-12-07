# Implementation notes: user-accounts-role-access

Implements `feature-plan.md` steps 1–35. The open questions use the plan defaults (Q1–Q7). Nothing was deployed or committed, and no EAS command was run. Only synthetic test data was used.

## Commands run (final results)

| Package | Command | Result |
| --- | --- | --- |
| `citypass-backend/functions` | `npm run build` | OK. The running dev Functions emulator (5001) reloaded and serves the 9 new callables. A probe of `listAccounts` returns `UNAUTHENTICATED`; `checkActivation` and `signInWithPin` return `INVALID_ARGUMENT`. |
| | `npm run lint` (tsc + tsc dev config) | OK |
| | `npm test` (unit) | **15 files, 268 tests passed** (also part of the emulator run below) |
| | `npm run test:emulator` | **18 files, 406 tests passed**: unit, rules and callables, on its own offset-port emulators. The dev emulators were not touched. |
| | CLI on the dev emulators (UA2) | A throwaway user `ua2-cli-check@example.test` with existing claims `{inspector, team}` → `--role admin` → claims `{inspector:true, team:"north", admin:true}`, `roles:["admin"]`, `active:true`. `--role superuser` exits 1 with "--role must be one of: officer, inspector, admin". The user was deleted afterwards. |
| `citypass-portal` | `npx jest` | **55 suites, 518 tests passed** |
| | `npx tsc --noEmit` | OK |
| | `npx expo lint` | OK (0 problems) |
| | `npx expo export --platform web --output-dir <scratch>` | OK. Exported to a scratch dir, so the repo `dist/` is untouched. |
| | `npx expo-doctor` | 19/20. The 1 failure is pre-existing patch drift (`expo ~58.1.0` etc.). `expo-clipboard` is not flagged. |
| `citypass` (Verifier) | `npx jest` | **38 suites, 398 tests passed** |
| | `npx tsc --noEmit` | OK |
| | `npx expo lint` | OK |
| | `npx expo-doctor` | 19/20. Same pre-existing patch drift. `expo-secure-store` is not flagged. |

Packages added:
- `citypass-portal`: `npx expo install expo-clipboard` → `~58.0.4`. The API was checked against the v58 docs (`setStringAsync(text, { android: { isSensitive: true } })`).
- `citypass`: `npx expo install expo-secure-store` → `~58.0.3`. `app.json` plugin: `["expo-secure-store", { "faceIDPermission": false }]`.

`android/` and `ios/` were not touched. The Verifier needs a new development build for the SecureStore native module.

Docs checked:
- v58 SecureStore: `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; `isAvailableAsync` is true on Android/iOS only; plugin props.
- v58 Clipboard.
- v58 Camera: `barcodeScannerSettings`, `onBarcodeScanned`, `useCameraPermissions`.
- v58 Device: `modelName`.
- Router "Protected routes": nested `Stack.Protected`, `redirectTo` from SDK 58, "the outermost failing guard decides the redirect".

## Files changed

### citypass-backend
- `firestore.rules`:
  - any staff claim can read its own `officers/{uid}`
  - explicit denies for `activationTokens`, `staffDevices`
  - `isActiveOfficer` also honors doc `roles` (see deviations)
- `README.md`: data model, roles table, new callables, activation link, PIN design, IAM `signBlob` deploy note, `--role admin`.
- `functions/scripts/grant-officer.ts`: `--role officer|inspector|admin`; an unknown value exits 1.
- `functions/src/index.ts`: exports the 9 new callables.
- `functions/src/lib/`:
  - changed: `auth.ts` (`AccountRole`, claims ∩ doc roles, `requireAdmin`), `config.ts`, `types.ts`
  - new: `roles.ts`, `activation.ts`, `pin.ts`, `password-policy.ts`
- `functions/src/officers/get-officer-profile.ts`: any staff role; returns `roles`.
- `functions/src/accounts/` (new):
  - `input.ts`, `store.ts`
  - `list-accounts.ts`, `create-account.ts`, `update-account.ts`, `set-account-active.ts`, `regenerate-activation.ts`
  - `check-activation.ts`, `redeem-activation-web.ts`, `redeem-activation-mobile.ts`, `sign-in-with-pin.ts`
- Tests:
  - `test/unit/auth.test.ts` (extended)
  - new: `test/unit/roles.test.ts`, `activation.test.ts`, `pin.test.ts`, `password-policy.test.ts`, `account-input.test.ts`
  - `test/emulator/helpers.ts`: new claim keys, a `roles` option, `clientWith` (custom token or password sign-in), `failure()`
  - `test/emulator/rules.test.ts` (UA13)
  - `test/emulator/accounts.test.ts` (new: UA1, UA3–UA12)
  - `test/emulator/callables.test.ts`: see "Intentional test changes" below

### citypass-portal
- `package.json`, `package-lock.json` (expo-clipboard), `jest.setup.tsx` (mocks for expo-clipboard and portal-origin).
- Routes:
  - new: `src/app/index.tsx`, `src/app/activate.tsx`, `src/app/(accounts)/_layout.tsx`, `src/app/(accounts)/accounts.tsx`, `src/app/(home)/_layout.tsx`, `src/app/(home)/home.tsx`
  - deleted: `src/app/(vendors)/index.tsx`
- Navigation:
  - `src/navigations/RootNavigators/RootNavigator.tsx` (nested guards)
  - `LandingRedirect.tsx` (new) and `index.ts`
  - `src/navigations/PortalNavigator/PortalNavigator.tsx` (`sectionFor`)
  - `SidebarNav/SidebarNav.tsx` (role-aware, Administration → User Accounts)
  - `OfficerFooter/OfficerFooter.tsx`
  - `TopBar` and `NavSheet` are unchanged: `NavSheet` renders `SidebarNav`, and `TopBar` gets the section from `PortalNavigator`.
- Services:
  - changed: `src/services/auth.ts`, `auth.firebase.ts`, `instances.ts`, `index.ts`, `firebase/dto.ts`
  - new: `accounts.ts`, `accounts.firebase.ts`, `clipboard.ts`, `portal-origin.ts`, `portal-origin.web.ts`
- Hooks: `src/hooks/use-accounts.ts` (new); `use-vendors.ts` (`useVendorsQuery` runs only for officers).
- Utils:
  - new: `src/utils/roles.ts`, `activation-link.ts`, `password-policy.ts`, `account-form.ts`, `account-search.ts`
  - `dates.ts`: `formatManilaDateTime`
- `packages/ui/src/Icon/icons.ts`: 8 new icons.
- Screens:
  - `src/screens/admin/UserAccounts/` (new): `UserAccountsScreen`, `AccountRow/`, `AccountFormDialog/`, `RoleChecklist/`, `ActivationPanel/`, `ConfirmDialog/`, `__tests__/`
  - `src/screens/shared/Activate/` (new): `ActivateScreen`, `read-activation-hash.ts`, `.web.ts`, `__tests__/`
  - `src/screens/shared/NoModules/` (new)
- Tests:
  - new: `src/navigations/__tests__/role-routing.test.tsx`
  - `src/utils/__tests__/`: `roles`, `activation-link`, `password-policy`, `account-form` (new)
  - `src/services/__tests__/accounts.firebase.test.ts` (new)
  - `auth.firebase.test.ts` (extended)
  - `src/screens/shared/Login/__tests__/LoginScreen.test.tsx` (type fix)
- Jest fakes: `jest/app-routes.tsx`, `jest/fakes/auth.ts`, `data.ts`, `index.ts`, `accounts.ts` (new).

### citypass (Verifier)
- `package.json`, `package-lock.json` (expo-secure-store), `app.json` (plugin).
- Routes:
  - `src/app/(auth)/activate/index.tsx`, `src/app/(auth)/activate/pin.tsx`
  - `src/app/(home)/_layout.tsx`, `src/app/(home)/home.tsx`
- Navigation:
  - `src/navigations/RootNavigators/RootNavigator.tsx`: nested guards; also waits for the enrolled-phone check
  - `src/navigations/HomeNavigator/` (new)
- Services:
  - changed: `src/services/auth.ts` (`AccountRole`, `PinAuthError`, extended `ROLE_LABELS` and `rolesFromClaims`), `auth.firebase.ts`, `instances.ts`, `index.ts`, `firebase/dto.ts`
  - new: `activation.ts`, `device-credential.ts`, `device-credential.web.ts`, `device-credential.types.ts`
- Hooks: `src/hooks/use-auth.tsx` (`enrolledAccount`, `pinSupported`, `pinSignIn`, `activate`, `forgetDevice`); `src/hooks/use-activation-draft.ts` (new).
- Utils: `src/utils/activation-link.ts`, `pin.ts`, `camera-state.ts` (moved; see deviations).
- Constants: `src/constants/camera-messages.ts` (moved).
- Components: `src/components/PinPad/` (new).
- Screens:
  - `src/screens/shared/Activate/` (new): `ActivateScreen`, `ActivationScanner/`
  - `src/screens/shared/CreatePin/` (new)
  - `src/screens/shared/NoModules/` (new)
  - `src/screens/shared/Login/`: `LoginScreen.tsx` (PIN mode, links), `PinSignIn/` (new), `styles.ts`, `index.ts`
- Scanner module: `src/screens/scanner/Scanner/Viewfinder/Viewfinder.tsx` and `camera-state.ts` now re-export the moved code. No behavior change.
- `packages/ui/src/Icon/icons.ts`: 4 new icons.
- Tests (new):
  - `src/services/__tests__/auth.firebase.pin.test.ts` (UA28), `device-credential.test.ts` (UA30)
  - `src/utils/__tests__/activation-link.test.ts`, `pin.test.ts` (UA25)
  - `src/screens/shared/Activate/__tests__/` (UA26), `CreatePin/__tests__/` (UA27), `Login/__tests__/LoginPin.test.tsx` (UA29)
  - `src/navigations/__tests__/role-routing.test.tsx` (UA31)
- Jest fakes: `jest/app-routes.tsx`, `jest/fakes/auth.ts` (fake PIN server, fake activation service), `data.ts`, `index.ts`, `device-credential.ts` (new).

## Intentional test changes (the plan changes these behaviors)
- **Backend `callables.test.ts`:** inspectors may now call `getOfficerProfile`, and the profile includes `roles`.
- **Portal `auth.firebase.test.ts`:** the session now has `roles`. A legacy profile without roles maps to `['officer']`.
- **Portal `LoginScreen.test.tsx`:** the fake `Session` object gains `roles`. This is a type change only.
- **Verifier `auth.firebase.test.ts`:** `{ admin: true }` is now a staff role, so the "no claim" case uses a non-staff claim.
- **Verifier `auth.test.ts`:** `rolesFromClaims` and `ROLE_LABELS` now include `streetSweeper`, `ccto` and `admin`.
- **Portal `auth-guard.test.tsx`** passes unchanged: `/` still resolves to `/login` or `/vendors`.

## Deviations and interpretations
1. **Regenerate does not revoke the enrolled phone.**
   - The plan says both "regenerating … stops PIN sign-in at once" and (Q3) "if a user needs both a web password and a phone PIN, the admin regenerates after the first redemption". Revoking on regenerate would break Q3, so Q3 wins.
   - Old phones are revoked when a *mobile* redemption enrolls a new phone (Q4) and on deactivation.
   - To cut off a lost phone immediately: deactivate, then reactivate and regenerate.
2. **Firestore rules hardening.** `isActiveOfficer()` also requires `'officer' in roles` when the officer doc has a `roles` array. This mirrors `requireStaff`, so a removed officer role also stops direct Firestore vendor reads before the ID token refreshes. Docs without `roles` behave as before. Covered by the rules test (`demoted` context).
3. **Shared pieces moved out of screen folders**, per `docs/project-structure.md` ("reused by two or more screens"):
   - `PinPad` is in `src/components/PinPad/`, not `CreatePin/PinPad`.
   - The activation draft is in `src/hooks/use-activation-draft.ts`, not `screens/shared/Activate/`.
   - `cameraState` and `CAMERA_MESSAGES` moved to `src/utils/camera-state.ts` and `src/constants/camera-messages.ts`, re-exported from the Viewfinder. This lets the shared Activate screen reuse them without importing from the scanner module.
4. **Portal `useCheckActivation` is an effect-based hook, not a TanStack query.** Signing out (which a signed-in visitor must do first) calls `queryClient.clear()`, which orphaned the in-flight check. This also keeps the raw token out of the query cache.
5. **The portal activation fragment is read through `useSyncExternalStore`** (`activationTokenSnapshot` / `subscribeActivationToken` in `read-activation-hash.web.ts`). The lint rule forbids `setState` in an effect. It also handles a link pasted into the same tab (`hashchange`). The fragment is still removed with `history.replaceState` on first read.
6. **The portal footer** shows the desk only for officers, and the role labels for everyone else. New accounts always get the default desk, so "show the role when there is no desk" would never apply.
7. **New `services/portal-origin(.web).ts`.**
   - Web uses `window.location.origin`.
   - Native portal builds read `EXPO_PUBLIC_PORTAL_ORIGIN`. Without it, the activation panel says to use the web portal.
8. **Small additions:**
   - Backend: `accounts/input.ts` (request parsing).
   - Portal: `utils/account-form.ts`, `utils/account-search.ts`, `formatManilaDateTime`.
   - Verifier: `device-credential.types.ts` (shared by the native and web variants).
9. **Verifier login.** "Activate account" and "Use PIN instead" sit under the card in `LoginScreen`; `LoginForm` is unchanged. PIN entry is an on-screen keypad with explicit Continue, Activate and Sign in buttons.
10. **Verifier error mapping.** The Functions SDK reports an offline fetch as `internal`, so PIN and activation errors map `internal` to the network message.
11. **Not done (follow-ups):**
    - Web redemption does not revoke the user's other sessions.
    - `redeemActivationMobile` hashes the PIN before checking the token: some scrypt CPU spent on bad tokens, capped by `maxInstances`.
    - No App Check or IP rate limit (as the plan says).
    - No Firestore TTL policy.
12. **Risk to watch.** The doc-roles intersection means an old account whose `officers/{uid}.roles` lacks a role it holds as a claim loses that role. `grant-officer` has always written `roles` with `arrayUnion`, so CLI-made accounts should be consistent.

## Ports
- Portal web dev server: **8091**. `.claude/launch.json` has `citypass-web` (`npx expo start --web --port 8091`) and `citypass-portal-clear` (the same with `--clear`), both with `cwd: citypass-portal`.
- Verifier web: **8092** (`citypass-scanner-web`, `cwd: citypass`).
- Emulators (already running, project `citypass-29c3b`): Auth 9099, Firestore 8080, Functions 5001, Storage 9199, Emulator UI 4000.

## How to test on the emulators

All data must be synthetic (`@example.test`). From `citypass-backend/functions/`:

```bash
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

1. **Rebuild the functions** after any backend change: `npm run build`. The running `serve` emulator hot-reloads `lib/`. This was already done for this change.
2. **Create admin users.** In the Emulator UI (http://127.0.0.1:4000/auth), add `qa-admin@example.test` and `qa-adminonly@example.test` and set passwords there. Then grant the roles:
   ```bash
   npm run grant-officer -- --email qa-admin@example.test --role admin
   npm run grant-officer -- --email qa-admin@example.test --role officer
   npm run grant-officer -- --email qa-adminonly@example.test --role admin
   ```
   - Claims merge, and `officers/{uid}.roles` gets the role (`arrayUnion`).
   - Users already signed in must sign out and in again to pick up a new claim.
   - The portal also force-refreshes the token once on `permission-denied`.
3. **Start the portal on web:** `cd citypass-portal && npx expo start --web --port 8091`. `.env.development.local` already sets `EXPO_PUBLIC_USE_FIREBASE_EMULATORS`.
   - `qa-adminonly` → `/accounts`, with only Administration → User Accounts and the "Coming soon" modules.
   - `qa-admin` → `/vendors`, with both Vendor Workflows and User Accounts.
4. **Create an account.** Click New account, then `QA Inspector`, `qa-inspector@example.test`, and tick Inspector only.
   - The parent "Vendor Management" shows mixed.
   - The activation panel shows the QR (240 px), the link `http://localhost:8091/activate#token=…`, Copy link, "Valid until … (Asia/Manila)" and the single-use note.
5. **Check the stored data.**
   - Emulator Firestore: `officers/{uid}` has `roles:['inspector']` and `createdVia:'admin'`.
   - `activationTokens/{sha256}` exists, and the token from the link appears nowhere in Firestore.
   - Emulator Auth: claims `{"inspector":true}` and no password provider.
6. **Activate on the web.** Open the link in a private window.
   - A weak password is rejected inline. A valid one (10+ characters, a letter and a digit) signs you in and lands on `/home` ("No modules available yet").
   - Reopening the link shows "This activation link has expired or was already used. Ask your administrator for a new one."
7. **Regenerate** as admin: the confirm dialog says "The current link will stop working." The old unused link fails; the new one works.
8. **Deactivate.** Deactivate the account (confirm first). The row shows Deactivated and Reactivate, the Auth user is disabled in the Emulator UI, and sign-in fails. The admin's own row has no Deactivate.
9. **Mobile/PIN path.** Covered by `npm run test:emulator` (`accounts.test.ts`, UA10/UA11) and by Verifier Jest tests. There is no device run in this cycle.
   - Optionally, on the Verifier web build (port 8092): `/activate`, paste a link, Continue → the PIN step shows "PIN sign-in is available in the Android app."
10. **Regression.** The existing officer (`functions/.qa-officer.local`) still lands on `/vendors` with the printer badge. The existing inspector (`.qa-inspector.local`) still passes `verifyPass` / `lookupPass`. The emulator test UA1 checks the same.

Deploy-time note (not done): PIN sign-in uses `createCustomToken`. In production, enable the IAM Service Account Credentials API and grant the functions' runtime service account `roles/iam.serviceAccountTokenCreator` on itself (see the backend README, Deploy step 6).

---

# Amendment A: Super Admin and Admin tiers (steps A1–A20, UA34–UA56)

Implements Amendment A of `feature-plan.md` with the plan defaults for AQ1–AQ5, plus the BUG-1 fix. Nothing was deployed or committed, and no EAS command was run. Only synthetic data was used. `android/` and `ios/` were not touched. No package was added.

## Commands run (final results, this cycle)

| Package | Command | Result |
| --- | --- | --- |
| `citypass-backend/functions` | `npm run build` | OK. The dev Functions emulator (5001) reloaded `lib/`; an unauthenticated `listAccounts` probe returns `UNAUTHENTICATED`. |
| | `npm run lint` | OK |
| | `npm test` | **17 files, 290 tests passed** |
| | `npm run test:emulator` | **21 files, 456 tests passed** (its own offset-port emulators, `demo-citypass`) |
| | UA36 + UA37 script (isolated emulators, see below) | All 19 checks passed (UA36 6, UA37 12, cleanup 1); throwaway users deleted |
| | UA36 on the dev emulators (throwaway `ua36dev-*` users) | All checks passed; users and docs deleted afterwards |
| | `npm run migrate-admin-tiers` (dry run only) on the dev emulators | Wrote nothing (before/after dump of `officers` + Auth users is byte-identical). Lists 3 promote candidates (see "For the orchestrator"). |
| `citypass-portal` | `npx jest` | **59 suites, 557 tests passed** (projects `native` + `web-router`) |
| | `npx tsc --noEmit` | OK |
| | `npx expo lint` | OK |
| | `npx expo export --platform web --output-dir <scratch>` | OK |
| | `npx expo-doctor` | 19/20, same existing patch drift (`expo ~58.1.0`) |
| `citypass` (Verifier) | `npx jest` | **38 suites, 404 tests passed** |
| | `npx tsc --noEmit` / `npx expo lint` | OK / OK |
| | `npx expo-doctor` | 19/20, same existing patch drift |

## BUG-1: docs check, red run, fix

**Expo docs checked** (fetched this cycle): `https://docs.expo.dev/llms.txt` → Router "Using URL parameters" (`router/reference/url-parameters.md`), "Testing configuration" and "Migrate SDK 57 to 58", plus `https://docs.expo.dev/versions/v58.0.0/sdk/router/`.
- "Hash support": Expo Router treats the hash as a special search param named `#`. It is read with `useLocalSearchParams` and changed with `router.setParams({ '#': … })`.
- `setParams` "updates the current route's query params" and pushes no history entry. The docs do not say how to *remove* a param.
- SDK 58 testing: `renderRouter` and the `testRouter` methods must be awaited.

**Installed source** (`expo-router@58.0.32`): `getStateFromPath-forks.js` sets `params['#'] = hash.slice(1)`. `getPathFromState.js` appends `#…` whenever `params['#']` is truthy. On web, `global-state/browserHistoryAdapter.js` writes `pushState`/`replaceState` with that path.

**Red run (before the fix).** `src/screens/shared/Activate/__tests__/activate-fragment.router.test.tsx` ran in the new `web-router` Jest project (`jest-expo/web`, jsdom), with the real `read-activation-hash.web.ts` and the router's real browser-history adapter. It failed at assertion 1:
```
Expected value: not "#"
Received array:     ["#"]        // Object.keys(routeInfo.params)
```
A diagnostic run on the same code showed the exact browser symptom: after `replaceState` stripped it, the router wrote the fragment back.
```
params: {"#":"token=fakeToken1xxx…"}, pathnameWithParams: "/activate#token=fakeToken1xxx…",
href: "http://localhost/activate#token=fakeToken1xxx…"
```
The red run was repeated with the final test file by disabling only the new hook call (`useClearRouterHash`). It failed the same way. With the call in place the test passes.

**What was tried and what was used:**
1. `router.setParams({ '#': undefined })` in an effect: **no effect at all**. The imperative router dispatches through the root container, and on first mount the screen's effect runs before its navigator has registered there, so the action is dropped (state unchanged).
2. The screen's `navigation.setParams({ '#': undefined })` dispatches, but `SET_PARAMS` **merges**, so a `'#': undefined` key is left behind (assertion 1 still fails; the URL itself is clean).
3. **Used:** `navigation.replaceParams(otherParams)` (`REPLACE_PARAMS`) from `useNavigation()` in `ActivateScreen` (`useClearRouterHash`). It runs once the fragment was captured into module memory and the router still has a `#` param. It reads only the param's presence; the token always comes from `read-activation-hash`. `history.replaceState` stays for the first paint. `router.replace('/activate')` was not needed.

The test asserts, after the screen settles and again after typing in Password:
- no `#` key in the router params
- no `token=` in `pathnameWithParams` or `unstable_globalHref`
- `window.location.href` has no `#token=`
- `checkActivation` was called once with the token

The real-browser check of UA54 (after 4 s, and after redeem and redirect) is left to QA; I had no browser here.

## Files changed (Amendment A)

### citypass-backend
- `README.md`:
  - layout
  - data model (`adminGrantedBy/At`)
  - Authorization: roles table with Super Admin and Admin, the expansion rule, "`superAdmin` alone grants nothing", the scope rules, `out-of-scope`
  - the five callable rows
  - "Grant … admin or Super Admin" (`--role superAdmin` bootstrap)
  - new "Migrate admin tiers" section
  - deploy step (run the migration with the functions deploy)
- `firestore.rules`, `storage.rules`: header comments only (diff is comment lines only).
- `functions/package.json`: `migrate-admin-tiers` script.
- `functions/scripts/grant-officer.ts`:
  - `--role officer|inspector|admin|superAdmin`
  - roles written through `expandRoles`
  - tier grants stamp `adminGrantedBy: 'cli'`
  - warns when an Admin has no module role
- `functions/scripts/migrate-admin-tiers.ts` (new): promote and re-expand passes; dry run by default, `--apply`, `--live`; exports the pure `planFor`.
- `functions/src/lib/`:
  - `roles.ts`: `MODULE_ROLES`, `TIER_ROLES`, `superAdmin`, `GRANTABLE_ROLES`, `expandRoles`, `moduleRolesOf`, `hasTier`. `ASSIGNABLE_ROLES`, `claimsFromRoles` and `mergeAssignedRoles` were removed.
  - `account-scope.ts` (new): `scopeOf`, `canManage`, `canGrant`, `outOfScope()`.
  - `auth.ts`: `requireAccountManager`. `requireAdmin` was removed (nothing used it).
  - `types.ts`: `adminGrantedBy`, `adminGrantedAt`.
- `functions/src/accounts/`:
  - `input.ts`: any grantable role, expanded; `adminNeedsModule`; the `adminRole` message was dropped.
  - `store.ts`: `tierAudit`.
  - `list-accounts.ts`, `create-account.ts` (scope check before `authUserFor`), `update-account.ts`, `set-account-active.ts`, `regenerate-activation.ts`.
- Tests:
  - unit: `roles.test.ts` (rewritten, UA34), `account-scope.test.ts` (new, UA35), `auth.test.ts`, `account-input.test.ts`, `migrate-admin-tiers.test.ts` (new)
  - emulator: `helpers.ts` (`ALL_ROLES`, `claimsOf`, `createStaff`, `expandedSuperAdmin`, `validAfter`)
  - emulator: `account-scope.test.ts` (new, UA38–UA43)
  - emulator: `accounts.test.ts` (admin1 is now an expanded Super Admin; UA5 rewritten for full-set semantics; adoption replaces leftover admin claims; legacy rename)
  - emulator: `callables.test.ts` (UA44), `rules.test.ts` (UA45)

### citypass-portal
- `package.json`: Jest split into `projects`.
  - `native`: the old config; it ignores `*.router.test.tsx`.
  - `web-router`: `jest-expo/web` for `*.router.test.tsx`, plus a mapper for `@react-native/assets-registry/registry`.
  - No new dependency.
- `jest/app-routes.tsx`: `webRouterRoutes()`, which keeps the real layouts and activate route and stubs the two vendor screens. Those screens' reanimated code does not load under `jest-expo/web`.
- `jest/react-dom-client.d.ts` (new): minimal test-only types for `react-dom/client` (`@types/react-dom` is not installed).
- Services:
  - `services/auth.ts`: `ModuleRole`, `TierRole`, `superAdmin`, `MODULE_ROLES`, `TIER_ROLES`
  - `services/firebase/dto.ts`: `GrantableRole` replaces `AssignableRole`
  - `services/accounts.ts`: `GrantableRole`, `OUT_OF_SCOPE_MESSAGE`
  - `services/accounts.firebase.ts`: the `out-of-scope` mapping (UA53)
- Utils:
  - `utils/roles.ts`: `superAdmin` label, `displayRoles`, `expandRoles`, `sortRoles`, `moduleRolesOf`; `toggleVendorParent` takes the enabled children. `assignableRoles` and `ASSIGNABLE_ROLES` were removed.
  - `utils/account-scope.ts` (new)
  - `utils/account-form.ts`: the admin-needs-module rule
- UserAccounts screens:
  - `RoleChecklist/RoleChecklist.tsx` and `styles.ts`: the Administration group, the Super Admin implication with restore, scope disabling, `lockTiers`, hints
  - `AccountFormDialog.tsx`: `scope`, `lockTiers`, expanded payload
  - `AccountRow.tsx`: `displayRoles`
  - `UserAccountsScreen.tsx` and `styles.ts`: scope from the session, own-row `lockTiers`, New account disabled with "You have no modules to assign"
- Other screens and navigation:
  - `screens/shared/Activate/ActivateScreen.tsx`: the BUG-1 fix (`useClearRouterHash`) and `displayRoles`
  - `screens/shared/NoModules/NoModulesScreen.tsx`: `displayRoles`
  - `navigations/PortalNavigator/OfficerFooter/OfficerFooter.tsx`: "Super Admin" instead of the desk for Super Admins (UA52)
- `packages/ui/src/Checkbox/Checkbox.tsx`, `packages/ui/src/SegmentedControl/a11y.ts`: `aria-disabled` on web.
- Fakes:
  - `jest/fakes/data.ts`: `ALL_ROLES`; sessions `superAdmin`, `adminVendor`, `adminSweeper`, `superAdminOnly`; account fixtures for the UA38 shapes
  - `jest/fakes/accounts.ts`: scope-aware, using the portal util; full-set roles; denials throw "You can't manage this account."
  - `jest/fakes/index.ts`: wires `__sessionRoles`
- Tests:
  - new: `screens/shared/Activate/__tests__/activate-fragment.router.test.tsx` (UA54), `screens/admin/UserAccounts/__tests__/RoleChecklist.scope.test.tsx` (UA47–UA49), `UserAccountsScreen.scope.test.tsx` (UA50), `utils/__tests__/account-scope.test.ts`
  - extended: `RoleChecklist.a11y.test.tsx` (`aria-disabled`), `navigations/__tests__/role-routing.test.tsx` (UA51, UA52 footer), `ActivateScreen.test.tsx` (UA52 badge), `services/__tests__/accounts.firebase.test.ts` (UA53), `utils/__tests__/roles.test.ts`, `account-form.test.ts`

### citypass (Verifier)
- `src/services/auth.ts`: `superAdmin` in `AccountRole` / `ACCOUNT_ROLES`, `ROLE_LABELS.superAdmin`, `displayRoles`.
- `src/screens/shared/NoModules/NoModulesScreen.tsx`, `src/screens/scanner/Account/AccountScreen.tsx`: badges through `displayRoles`.
- Tests: `src/services/__tests__/auth.test.ts`, `src/navigations/__tests__/role-routing.test.tsx` (UA55).

## Intentional test changes (behavior superseded by Amendment A)
- Backend `accounts.test.ts`:
  - `admin1` is now an expanded Super Admin, because an admin-only account manages nothing.
  - UA5 now expects omitting `admin` to remove it.
  - The "admin roles" case expects "Select at least one module for this admin".
- Backend `roles.test.ts` / `auth.test.ts`: tests of the removed helpers (`claimsFromRoles`, `mergeAssignedRoles`, `requireAdmin`) were replaced.
- Portal `UserAccountsScreen.test.tsx`:
  - signs in as the Super Admin (own row `superadmin-test-1`)
  - the UA17 "no Admin checkbox" line now asserts the Super Admin and Admin boxes (UA47)
- Portal `role-routing.test.tsx`:
  - the admin-only user now sees "No accounts yet" (empty scope)
  - officer+admin waits for an officer-only row
- Portal `roles.test.ts`: `assignableRoles` was removed. Verifier `auth.test.ts`: `ROLE_LABELS` includes `superAdmin`.

## Deviations and interpretations
1. **"Expanded or nothing" is enforced in `requireAccountManager`.** `scopeOf` follows UA35 literally (super whenever `superAdmin` is present). The first emulator run showed that a bare `{ superAdmin }` account still passed the account callables, which UA44 forbids. So `requireAccountManager` also requires `admin` among the effective roles, which an expanded Super Admin always has. A Super Admin that is only missing a module role (before the re-expand pass) keeps account management. The portal mirror's `scopeOf` applies the same rule.
2. **A rename no longer writes `roles`.** Before, `updateAccount` always wrote `roles`, so a name-only change on a legacy doc without `roles` wrote `roles: []`. The doc-roles intersection would then remove that user's access. This bug predates the amendment. Now `roles` is written only when roles are sent. Covered by the emulator test "a rename of a legacy doc without roles leaves roles unset".
3. **BUG-1:** `navigation.replaceParams` is used, not `router.setParams`. See above for why.
4. **The BUG-1 test uses `react-dom` in a `jest-expo/web` project, not `renderRouter`.** RNTL hardcodes native host component names, and its renderer rejects react-native-web DOM output ("Text strings must be rendered within a <Text>"). So the test renders the real `ExpoRoot` (wrapped in `Head.Provider`, as the web entry does) with `react-dom/client`. It reads router state through the same internals `renderRouter` uses (`navigationRef` + `getRouteInfoFromState`). Other details:
   - The vendor screens are stubbed.
   - `ResizeObserver` is stubbed in the test.
   - All four assertions run, including the real `window.location`.
5. **The migration `--apply` was not run on the dev emulator.** It scans every `officers` doc, so `--apply` would change the existing QA admins. The UA37 scenario (L1, L2, P, S, dry run identical, apply, rerun shows 0, no-env exit 1) ran on separate `firebase emulators:exec` emulators (`firebase.test.json` ports, project `demo-citypass`). The dev emulator got only throwaway-user CLI checks and a read-only dry run. The check script is outside the repo (session scratchpad).
6. **`grant-officer` writes `roles` as `expandRoles([...existing, role])`** instead of `arrayUnion`, so every role write goes through `expandRoles` (UA46).
7. **Small additions outside the expected file list:**
   - `aria-disabled` on the shared `Checkbox` (web)
   - `jest/react-dom-client.d.ts`
   - Verifier `AccountScreen` badges
   - portal `NoModulesScreen` badges
   - `migrate-admin-tiers.test.ts`
8. **Order:** the checklist keeps its order (modules as listed, then tiers), so the existing payload expectations hold. A ticked Super Admin sends `ACCOUNT_ROLES` order.
9. **Scope check order:** `not-found` is still checked before scope, so a scoped Admin can tell whether a uid exists. AQ4 accepts this.
10. **Footer:** a Super Admin holds `officer`, so the footer would show the desk. It shows "Super Admin" instead (UA52).

## For the orchestrator (QA)
- The dev-emulator dry run lists **3** promote candidates: `qa-admin`, `qa-adminonly` and a **third legacy CLI admin whose email is not `@example.test`** (existing dev data, not created here). `--apply` would promote it to Super Admin too. Decide before running it.
- No browser check was done here. UA54's browser part and UA47–UA51 visuals are for QA.

## How to test Amendment A on the emulators

From `citypass-backend/functions/`, with the dev emulators running:
```bash
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
npm run build    # already done; the running Functions emulator reloads lib/
```

**Make a Super Admin.** Create the user in the Emulator UI (http://127.0.0.1:4000/auth) with a password, then:
```bash
npm run grant-officer -- --email qa-super@example.test --role superAdmin
```
- Claims and `officers/{uid}.roles` get all six roles, and the doc gets `adminGrantedBy: 'cli'`.
- Sign in at http://localhost:8091: you land on `/vendors`, with Vendor Workflows and User Accounts.
- Later Super Admins can be made in the portal by ticking "Super Admin".

**Make a scoped Admin.**
- In the portal, as the Super Admin: New account → name and email → tick Admin plus its modules (for example Inspector and Officer) → activate the link on the web.
- Or with the CLI, for an existing Auth user:
  ```bash
  npm run grant-officer -- --email qa-admin-vendor@example.test --role admin
  npm run grant-officer -- --email qa-admin-vendor@example.test --role inspector
  npm run grant-officer -- --email qa-admin-vendor@example.test --role officer
  ```
  The CLI warns after `--role admin` while the user has no module role.
- The Admin sees only accounts whose roles are all within its modules (not its own row, not admins), and New account offers only those modules.

**Migrate legacy CLI admins** (see the README "Migrate admin tiers"):
```bash
npm run migrate-admin-tiers              # dry run: prints the candidates, writes nothing
npm run migrate-admin-tiers -- --apply   # writes; a second --apply reports 0 updates
```
- Promoted users must sign out and in again.
- On the dev emulators, read "For the orchestrator" first.

**BUG-1 (browser).** Signed out, open a fresh `http://localhost:8091/activate#token=…` link. Run `location.href` right after load, after 4 s, after typing in Password, and after redeem. Each time it should end in `/activate` (or the landing path) with no `#token=`.
