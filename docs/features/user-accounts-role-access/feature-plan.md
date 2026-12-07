# Feature plan: user-accounts-role-access

> **Amended.** See [Amendment A: Super Admin and Admin tiers](#amendment-a-super-admin-and-admin-tiers) at the end of this file. It adds the Super Admin and scoped Admin tiers, the BUG-1 fix, steps A1–A20 and criteria UA34–UA56. Original text that the amendment replaces is marked **[Superseded by Amendment A]** in place. The rest of the original plan still applies.

## Request
Admins create staff accounts in the portal and assign roles with checkboxes:

```
[ ] Vendor Management
    [ ] Inspector
    [ ] Officer
[ ] Street Sweepers
[ ] CCTO Personnel
```

When an admin creates an account (or regenerates its activation), the portal shows an activation QR code and a copyable link. On the web, the user opens the link and sets a password. In the CityPass Verifier app (the main case, for inspectors), the user scans the QR, creates a 6-digit PIN and confirms it, and the PIN replaces the password on that phone for daily sign-in. Activation QR codes and links expire.

User decisions (final, not open):
1. New `admin` role. It is a custom claim granted only through the CLI (`grant-officer --role admin`). Only admins see and use User Accounts. Every admin callable checks the role on the server. **[Superseded by Amendment A]** `admin` is now a scoped tier that a Super Admin can assign in the portal; the CLI grants the first `superAdmin`.
2. Street Sweepers and CCTO Personnel are stored and enforced on the server. These users sign in to a "No modules available yet" placeholder home. No other features for them.
3. An activation QR/link is single use and valid for 24 hours. The admin can regenerate it, which invalidates the old one. The server stores only a hash of the token.
4. Verifier: scan the activation QR, then create and confirm a 6-digit PIN. The PIN replaces the password on that device. Web: open the link and set a password. Web sign-in stays email + password.

Constraints: no deploys, no commits. Portal testing is web-first. There is no mobile simulator testing, so the Verifier part is verified by unit and component tests plus typecheck and lint. Firebase emulators are already running (Auth 9099, Firestore 8080, Functions 5001, Storage 9199).

## Open questions
Each has a default the developer implements unless the orchestrator or user says otherwise.

- **Q1. Should the Verifier ask for the PIN on every cold start?** Default: **no**. The session behaves as it does today: Firebase persistence keeps the user signed in until they sign out, and the PIN replaces the password only on the sign-in screen. A "lock on every launch" option is a small follow-up (on restore, sign out the persisted user when the device is enrolled).
- **Q2. What do inspector-only users see when they sign in to the web portal?** Today they get "not authorized". Default: they land on the "No modules available yet" placeholder home, the same as Street Sweepers and CCTO users. Inspector work stays in the Verifier.
- **Q3. Does one activation cover both web and mobile?** Default: **no**. A token is single use across both channels. If a user needs both a web password and a phone PIN, the admin regenerates after the first redemption. A user who set a password on the web can also sign in to the Verifier with email and password, as today.
- **Q4. Can a user have PINs on several phones?** Default: **one enrolled phone per account**. Redeeming a mobile activation revokes the account's other devices.
- **Q5. Desk and printer fields for officers created in the UI.** Default: not in the form. New accounts get the same defaults the CLI uses ("Market Admin Desk", "Fargo DTC1250e").
- **Q6. The email is already a Firebase Auth user (for example, made in the console) but has no `officers/{uid}` doc.** Default: `createAccount` adopts that Auth user (creates the doc, sets claims, issues an activation). If the doc already exists it returns `already-exists`.
- **Q7. Changing a PIN, or a self-service "forgot PIN".** Out of scope. A forgotten or locked PIN is recovered by an admin regenerating the activation.

## Architecture notes

### Reuses
- Backend: `callable()` wrapper (`src/lib/callable.ts`), `requireStaff` / `loadOfficer` (`src/lib/auth.ts`, `src/lib/firebase.ts`), `COLLECTIONS` (`src/lib/config.ts`), emulator test helpers (`test/emulator/helpers.ts`: `createUser`, `clientFor`, `errorCode`), the rules test harness (`test/emulator/rules.test.ts`).
- Portal: `@packages/ui/QrCode`, which renders on web and native with `qrcode` + `react-native-svg` and is already used for the ID card. No new QR library is needed. Also reused: `Checkbox` (it already supports `'mixed'` for the parent "Vendor Management" box), `Dialog`, `TextField`, `SearchField`, `Badge`, `Banner`, `Button`, the `PortalNavigator` shell (`SidebarNav`, `NavSheet`, `TopBar`, `OfficerFooter`), `Stack.Protected` guards in `RootNavigator.tsx`, the TanStack Query hooks pattern (`use-vendors.ts`), `callFunction` + `CallableContract` (`services/firebase/callables.ts`, `dto.ts`), and the jest fakes in `jest/fakes/`.
- Verifier (`citypass/`): `CameraView` / `useCameraPermissions` from `expo-camera`, as used in `Viewfinder.tsx`, plus `services/camera.ts` (`openAppSettings`). Also reused: `LoginScreen` / `LoginForm`, the `AuthService` contract plus `auth.firebase.ts`, `use-auth.tsx`, `RootNavigator.tsx` guards, `expo-device` (`modelName` for the device label), and `@packages/ui` (Button, TextField, Banner, Card).

### New
Backend (`citypass-backend/functions/src/`):
- `lib/roles.ts`: the role vocabulary and claim mapping.
- `lib/activation.ts`: token generation, hashing, expiry, URL format.
- `lib/pin.ts`: PIN rules, scrypt hash/verify, lockout transitions.
- `lib/password-policy.ts`.
- `accounts/`: the callables, plus `accounts/store.ts` for shared claim, doc and device updates.

Portal:
- Routes: `src/app/index.tsx` (role-based landing), `src/app/activate.tsx`, `(accounts)/`, `(home)/`.
- Screens: `src/screens/admin/UserAccounts/`, `src/screens/shared/Activate/`, `src/screens/shared/NoModules/`.
- Services: `services/accounts.ts` (contract) and `accounts.firebase.ts`.
- `hooks/use-accounts.ts`.
- Utils: `utils/roles.ts`, `utils/activation-link.ts`, `utils/password-policy.ts`.

Verifier:
- Routes: `(auth)/activate/index.tsx` (scan) and `(auth)/activate/pin.tsx` (create and confirm the PIN), plus `(home)/`.
- Screens: `screens/shared/Activate/`, `screens/shared/CreatePin/`, `screens/shared/NoModules/`, and a PIN mode in `screens/shared/Login/`.
- Services: `services/device-credential.ts` (+ `.web.ts`) and `services/activation.ts`.
- Utils: `utils/activation-link.ts`, `utils/pin.ts`.

### Data model (Firestore)
`officers/{uid}` stays the account document. Keeping it avoids a migration and keeps every existing guard and rule working. New fields are optional, so legacy docs stay valid.

```
officers/{uid} {
  name, email, desk, deskPrinter, active: boolean, createdAt,          // existing
  roles: AccountRole[],               // existing field; now the source of truth for display + server checks
  createdVia?: 'cli' | 'admin',       // missing = legacy CLI account
  createdBy?: uid, updatedAt?, updatedBy?,
  activatedAt?: Timestamp | null,     // first successful redemption (web or mobile)
  passwordSetAt?: Timestamp | null,
  activation?: { tokenHash: string, expiresAt: Timestamp, createdAt: Timestamp, createdBy: uid } | null,  // the one live token
  deactivatedAt?: Timestamp | null, deactivatedBy?: uid | null
}

activationTokens/{sha256Hex(token)} {   // doc ID = hash; the raw token is never stored
  uid, createdAt, createdBy, expiresAt (createdAt + 24 h),
  usedAt: Timestamp | null, usedVia: 'web' | 'mobile' | null,
  revokedAt: Timestamp | null          // set by regenerate / deactivate
}

staffDevices/{deviceId} {              // deviceId = random 128-bit, server-generated
  uid, label (device model, ≤ 80 chars), createdAt,
  secretHash: sha256Hex(deviceSecret), // deviceSecret = random 256-bit, server-generated, returned once
  pinHash: 'scrypt$N$r$p$<saltB64>$<hashB64>',
  failedAttempts: number, status: 'active' | 'locked' | 'revoked',
  lastSignInAt: Timestamp | null, revokedAt: Timestamp | null
}
```

Roles:
- `AccountRole = 'officer' | 'inspector' | 'streetSweeper' | 'ccto' | 'admin'`.
- Admins can assign `officer`, `inspector`, `streetSweeper` and `ccto`.
- `admin` is CLI-only. The callables never add or remove it and keep it unchanged on update.
- Each role is a boolean custom claim with the same key: `officer: true`, `inspector: true`, `streetSweeper: true`, `ccto: true`, `admin: true`. Claim updates merge with existing claims.

> **[Superseded by Amendment A]** for the first three bullets: `AccountRole` gains `superAdmin`; Super Admins assign every role including `admin` and `superAdmin`; scoped Admins assign only module roles they hold; `admin` is no longer CLI-only. See "A.2 Role model".

Derived status, computed on the server and returned in the DTO:
- `deactivated`: `active === false`.
- `pending`: `createdVia === 'admin'`, `activatedAt == null`, and a live, unexpired `activation`.
- `activation-expired`: `createdVia === 'admin'`, `activatedAt == null`, and no live `activation`, or an expired one.
- `active`: otherwise. Legacy CLI accounts with no `createdVia` count as active.

Token cleanup: expired `activationTokens` docs are harmless because the hash is useless without the token. A Firestore TTL policy on `expiresAt` is a follow-up deploy step and is not part of this feature.

### Mapping existing claims (no breaking change)
- Existing `officer: true` / `inspector: true` claims and `officers/{uid}` docs stay as they are. No migration script.
- `requireStaff(auth, allowed, loadOfficer)` keeps its contract: claim ∩ allowed must be non-empty and the doc must have `active: true`. One addition: when the doc has a `roles` array, the effective roles are claims ∩ doc roles. This makes role removal effective immediately, even before the ID token refreshes. Docs without `roles` (older test fixtures) fall back to claims only.
- Every existing callable keeps its allowed list: vendor callables stay officer-only, and `verifyPass` / `lookupPass` / `recordScanAction` stay officer-or-inspector. Street Sweeper, CCTO and admin-only users therefore get `permission-denied` on all vendor and scan callables.
- `getOfficerProfile` now accepts any active staff role and adds `roles: AccountRole[]` to its output. Portal sign-in uses it to route the user. The name stays the same for compatibility.
- `grant-officer` accepts `--role officer|inspector|admin`. It still merges claims and calls `arrayUnion` on `roles`.

### Activation token and link
- Token: 32 random bytes from `crypto.randomBytes`, base64url-encoded (43 chars). Stored only as `sha256Hex(token)`. Plain SHA-256 is enough because the token has 256 bits of entropy.
- Link and QR payload, both the same string: `<portal origin>/activate#token=<token>`.
  - The token goes in the URL **fragment**. Browsers never send the fragment to the hosting server (EAS Hosting logs) and never include it in `Referer`.
  - The portal builds the origin from `window.location.origin` on web.
  - The activation screen reads the fragment, then removes it with `history.replaceState`. **[Superseded by Amendment A, step A16]**: `history.replaceState` alone does not work, because Expo Router keeps the fragment as the route's `#` param and writes it back to the URL (BUG-1).
- The Verifier accepts any `http(s)` URL whose path is `/activate` and whose fragment has `token=<43 base64url chars>`. The host does not matter because the token is only ever redeemed against our backend.
- One live token per account. `regenerateActivation` revokes the previous token in the same transaction.
- Redemption is a transaction. It requires all of: the token doc exists, `usedAt == null`, `revokedAt == null`, `expiresAt > now`, `officers/{uid}.activation.tokenHash` equals the hash, and the account is active. It then sets `usedAt` / `usedVia` and clears `activation`.
- Errors never reveal which check failed. Unknown, used, revoked and expired tokens all return `failed-precondition` with `details.reason: 'activation-invalid'`, and the UI shows one message: "This activation link has expired or was already used. Ask your administrator for a new one."

### PIN design (Verifier)
Chosen design: **a device-bound secret plus a PIN that the server verifies**.

**Redeeming a mobile activation.** `redeemActivationMobile({ token, pin, deviceLabel })` does the following:
1. Checks the PIN rules.
2. Generates `deviceId` and a 256-bit `deviceSecret`.
3. Stores `sha256(deviceSecret)` and `scrypt(pin)` with a random 16-byte salt.
   - scrypt parameters: N = 2^14, r = 8, p = 1, 32-byte key, using `node:crypto`.
4. Revokes the account's other devices (Q4) and consumes the token.
5. Returns `{ uid, deviceId, deviceSecret, customToken, name, email, roles }` once.

The app stores `{ uid, deviceId, deviceSecret, name, email }` in `expo-secure-store` with `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. That value is not migrated by iOS backups, and the plugin's `configureAndroidBackup` (default `true`) keeps Android backups consistent. The app then calls `signInWithCustomToken`.

**Daily sign-in.** `signInWithPin({ deviceId, deviceSecret, pin })` is an unauthenticated callable. It runs in a transaction:
1. Loads the device and compares `sha256(deviceSecret)` with `timingSafeEqual`.
2. Requires `status === 'active'` and an active account.
3. Verifies the PIN with scrypt.
4. On success: sets `failedAttempts = 0` and `lastSignInAt`, and returns `{ customToken }` from `getAuth().createCustomToken(uid)`.
5. On failure: increments `failedAttempts`. At **5 consecutive failures** it sets `status: 'locked'`, and recovery needs an admin to regenerate the activation.

**Errors:**
- Wrong PIN: `permission-denied` with `{ reason: 'wrong-pin', attemptsLeft }`.
- Locked device: `failed-precondition` with `{ reason: 'device-locked' }`.
- Unknown or revoked device, bad secret, or deactivated account: `failed-precondition` with `{ reason: 'device-not-enrolled' }`. The app then deletes its stored credential and shows "This phone is no longer set up. Ask your administrator for a new activation QR."

**PIN rules,** the same on client and server:
- Exactly 6 ASCII digits.
- Not a single repeated digit (`000000`).
- Not an ascending or descending run (`123456`, `654321`, `012345`, …).

**Why this design and not the alternative.** The alternative is a device secret kept in `expo-secure-store` and unlocked locally by the PIN.
- **Local-only checking is weak.** If the app checks the PIN locally, or uses a PIN-derived key to encrypt the secret, anyone who extracts app storage on a rooted device can brute-force the 10^6 PINs offline in seconds. They can also skip the check entirely.
- **The server enforces the attempt limit.** Here the server limits PIN tries per device to 5, so an attacker holding the phone guesses right with probability 5 × 10⁻⁶.
- **Admins can revoke access.** Deactivating the account or regenerating the activation stops PIN sign-in at once, because every sign-in goes through the server.
- **The PIN alone is useless.** It does nothing without the 256-bit device secret, and that secret exists only on the phone. Someone with a Firestore dump could brute-force `pinHash` offline, but they would still lack the secret, which the server keeps only as a SHA-256 hash.

**Brute-force limits and residual risks:**
- 5 tries per enrollment, then the device is locked. There is no time-based unlock.
- No per-IP rate limit, because callables do not expose a reliable one. App Check stays a follow-up, as the README already notes.
- Instances are capped by `maxInstances: 10`.
- An attacker who has both the unlocked phone and the PIN has full access. This is inherent to PIN sign-in.
- The ID token stays valid for up to 1 hour after deactivation. This matches today's behavior. Deactivation also disables the Auth user and revokes refresh tokens.

### Web activation
- `checkActivation({ token })` is unauthenticated and read-only. It returns `{ name, emailMasked, email, roles, expiresAt }`.
  - The full email is returned because the user needs it to sign in. The token holder is the intended recipient.
- `redeemActivationWeb({ token, password })` does the following:
  1. Checks the password policy: 10–128 characters, at least one letter and one digit, not equal to the email or its local part.
  2. Calls `auth.updateUser(uid, { password, emailVerified: true, disabled: false })`.
  3. Sets `passwordSetAt`, and `activatedAt` if it is null.
  4. Consumes the token.
- The portal then calls `authService.signIn(email, password)` and routes the user by role.
- Redeeming a regenerated token on an already-activated account **resets** the password (web) or **re-enrolls** the phone (mobile). That is the recovery path.

### Portal routing (role-based)
- `src/app/index.tsx` replaces `(vendors)/index.tsx` and redirects by role:
  - signed out → `/login`
  - `landingPath(roles)` → `officer` → `/vendors`, else `admin` → `/accounts`, else `/home`
- `RootNavigator` guards, which nest `Stack.Protected` (check against the SDK 58 router docs):
  - `(auth)`: signed-out, `redirectTo="/"`.
  - `activate`: no guard. A signed-in visitor sees "Signed in as X. Sign out to activate another account."
  - Signed in, `redirectTo="/login"`:
    - `(vendors)`: guard `hasRole('officer')`, `redirectTo="/home"`.
    - `(accounts)`: guard `hasRole('admin')`, `redirectTo="/home"`.
    - `(home)` and `(settings)`: any role.
- The `PortalNavigator` shell becomes role-aware:
  - The sidebar and nav sheet show the Vendor Management module and its "Vendor Workflows" only for officers.
  - Admins get a new "Administration → User Accounts" item.
  - Street Sweepers and CCTO stay listed as "Coming soon".
  - `useVendorsQuery` is disabled unless the session has `officer`, so admin-only or limited users never trigger Firestore reads that would be denied.
  - The TopBar `section` is "User Accounts" on `/accounts` and "Home" on `/home`.

### Verifier routing (role-based)
- `(auth)`: signed out. It holds `login`, `activate/index` and `activate/pin`.
- Signed in:
  - `(scanner)`: guard `hasRole('inspector') || hasRole('officer')`, `redirectTo="/home"`.
  - `(home)`: any role. It shows the "No modules available yet" placeholder and a Sign out button.
- `auth.firebase.ts` no longer rejects users who lack a scanner claim. It rejects only users with no staff role at all (`not-authorized`).

### Callables (all `onCall`, region asia-southeast1, through `callable()`)

| Callable | Who | Input | Output / errors |
| --- | --- | --- | --- |
| `listAccounts` | admin | — | `{ accounts: AccountDto[] }`: every `officers` doc, sorted by name, max 1000. `AccountDto = { uid, name, email, roles, status, active, createdAt, activatedAt, activationExpiresAt, enrolledDevice: { label, lastSignInAt, status } \| null, createdVia }` |
| `createAccount` | admin | `{ name (2–80), email, roles: AssignableRole[] (≥ 1, no duplicates) }` | `{ account: AccountDto, activation: { token, expiresAt } }`. Creates a password-less Auth user (or adopts one, Q6), sets claims, writes the doc with `createdVia: 'admin'`, issues a token. Errors: `invalid-argument` with `fieldErrors`; `already-exists` (the doc exists) |
| `updateAccount` | admin | `{ uid, name?, roles? }` | `AccountDto`. Replaces assignable roles and keeps `admin` and unrelated claims. When a role is removed, calls `revokeRefreshTokens`. Errors: `not-found`; `invalid-argument` (no roles) |
| `setAccountActive` | admin | `{ uid, active }` | `AccountDto`. Deactivate: `active: false`, Auth `disabled: true`, `revokeRefreshTokens`, role claims stripped (roles kept in the doc), devices `revoked`, live token revoked. Reactivate: re-enables the user and re-applies claims from `doc.roles`. Errors: `failed-precondition` (an admin cannot deactivate their own account); `not-found` |
| `regenerateActivation` | admin | `{ uid }` | `{ account, activation: { token, expiresAt } }`. Revokes the previous token. Errors: `failed-precondition` (account deactivated); `not-found` |
| `checkActivation` | anyone | `{ token }` | `{ name, email, emailMasked, roles, expiresAt }`. Errors: `failed-precondition` `activation-invalid`; `invalid-argument` (bad token format) |
| `redeemActivationWeb` | anyone | `{ token, password }` | `{ email, roles }`. Errors: `invalid-argument` `fieldErrors.password`; `failed-precondition` `activation-invalid` |
| `redeemActivationMobile` | anyone | `{ token, pin, deviceLabel? }` | `{ uid, deviceId, deviceSecret, customToken, name, email, roles }`. Errors: `invalid-argument` `fieldErrors.pin`; `failed-precondition` `activation-invalid` |
| `signInWithPin` | anyone (holds the device secret) | `{ deviceId, deviceSecret, pin }` | `{ customToken }`. Errors: `permission-denied` `wrong-pin` + `attemptsLeft`; `failed-precondition` `device-locked` / `device-not-enrolled`; `invalid-argument` (malformed input) |
| `getOfficerProfile` (changed) | any active staff role | — | Existing fields + `roles` |

`requireAdmin(auth, loadOfficer)` is `requireStaff(auth, ['admin'], …)`. Every admin callable calls it first.

> **[Superseded by Amendment A]** for the "Who" column and the role semantics of the first five rows: the five account-management callables now call `requireAccountManager` and enforce the caller's scope. See "A.4 Callable changes".

### Firestore rules
- Add explicit `allow read, write: if false` blocks for `activationTokens/{hash}` and `staffDevices/{deviceId}`, documented in the header comment. The catch-all already denies them; the explicit blocks make the intent clear and testable.
- `officers/{uid}`: own-doc read is allowed for any staff claim (`officer`, `inspector`, `streetSweeper`, `ccto`, `admin`). Writes are still denied.
- `vendors` / `associations` stay readable only by active officers. Rules tests confirm that `inspector`-, `streetSweeper`-, `ccto`- and `admin`-only tokens are denied.
- Storage rules do not change. A test confirms the new roles cannot read `vendor-photos/**`.

## Affected areas
- **Screens.** Portal:
  - New `admin/UserAccounts` (list, search, create/edit dialog, activation panel, deactivate/reactivate).
  - New `shared/Activate` (web password set).
  - New `shared/NoModules`.

  Verifier:
  - New `shared/Activate` (scan QR or paste link).
  - New `shared/CreatePin` (create → confirm).
  - New `shared/NoModules`.
  - Changed `shared/Login` (PIN mode when the device is enrolled, plus an "Activate account" entry).
- **Components.** Portal:
  - `UserAccounts/RoleChecklist`: a parent tri-state checkbox with Inspector and Officer children, plus Street Sweepers and CCTO Personnel.
  - `UserAccounts/ActivationPanel`: QR (`@packages/ui/QrCode`, 240 px), link, Copy link, expiry, "shown once" note.
  - `UserAccounts/AccountRow` and `UserAccounts/AccountFormDialog`.

  Verifier:
  - `Activate/ActivationScanner`: a `CameraView` with QR-only scanning.
  - `CreatePin/PinPad` (shared with Login PIN mode): 6 dots, numeric entry.
- **Hooks / services / types.** Portal:
  - `Session.roles` and `services/auth.ts`.
  - `auth.firebase.ts`: the profile carries roles, and inspector-only users are no longer rejected.
  - `officer-profile.ts`.
  - `firebase/dto.ts`: account DTOs and the new contract entries.
  - New `services/accounts.ts` + `accounts.firebase.ts`, wired in `instances.ts` and `index.ts`.
  - New `hooks/use-accounts.ts`.
  - `use-vendors.ts` (role-gated `enabled`).
  - Utils: `roles.ts`, `activation-link.ts`, `password-policy.ts`.
  - A clipboard helper.

  Verifier:
  - `services/auth.ts`: `AccountRole`, `signInWithPin`, `activateWithPin`.
  - `auth.firebase.ts`: custom token sign-in.
  - New `device-credential.ts` / `.web.ts` and `activation.ts`.
  - `firebase/dto.ts`.
  - `use-auth.tsx`: `enrolled`, `pinSignIn`, `activate`.
  - Utils: `activation-link.ts`, `pin.ts`.
- **Navigation.** Portal: root `index.tsx` landing, guards in `RootNavigator.tsx`, role-aware `SidebarNav`, `NavSheet` and `TopBar`, plus new route groups `(accounts)` and `(home)` and the `activate` route. Verifier: guards in `RootNavigator.tsx`, `(auth)/activate/*`, `(home)`.
- **APIs.** Nine new callables (see the table above), a changed `getOfficerProfile`, a changed `requireStaff`, a new `requireAdmin`, Firestore rules, and `grant-officer --role admin`.

## Dependencies and risks
- **Packages:**
  - Verifier: `npx expo install expo-secure-store` (SDK 58, 58.0.x, the same version the portal already has). Add the `["expo-secure-store", { "faceIDPermission": false }]` plugin to `citypass/app.json`. Biometric `requireAuthentication` is not used.
  - Portal: `npx expo install expo-clipboard` for "Copy link". **Before using it, check the API against `https://docs.expo.dev/versions/v58.0.0/sdk/clipboard/`.** It is not installed, so it was not verified locally.
  - No new QR library: the portal reuses `@packages/ui/QrCode` (`qrcode` + `react-native-svg`, web-compatible).
  - Backend: none. `node:crypto` provides `randomBytes`, `scrypt`, `createHash` and `timingSafeEqual`, and `firebase-admin` provides `createCustomToken`.
- **Expo API verification.** This planner had no web access, so the versioned docs pages could not be fetched. The APIs below were checked against the **installed SDK 58 packages' type definitions**:
  - `expo-secure-store@58.0.3`:
    - functions: `getItemAsync`, `setItemAsync`, `deleteItemAsync`, `isAvailableAsync` (true on Android/iOS only)
    - options: `keychainAccessible`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; keys may contain only alphanumerics, `.`, `-` and `_`
    - plugin props: `faceIDPermission`, `configureAndroidBackup`
  - `expo-camera@58`: `CameraView` `barcodeScannerSettings` / `onBarcodeScanned`, and `useCameraPermissions`, as already used in `Viewfinder.tsx`.
  - `expo-device`: `modelName: string | null`.

  Per `AGENTS.md`, the developer must still read:
  - `https://docs.expo.dev/versions/v58.0.0/sdk/securestore/`
  - `https://docs.expo.dev/versions/v58.0.0/sdk/camera/`
  - `https://docs.expo.dev/versions/v58.0.0/sdk/clipboard/`
  - the Expo Router protected-routes page (nested `Stack.Protected` + `redirectTo`), from `https://docs.expo.dev/llms.txt`

  They must also record in the PR notes any difference from this plan.
- **Native / dev build needed.** Yes, for the Verifier, because it adds the `expo-secure-store` native module. It needs an EAS development build or `npx expo run:android`. Not exercised in this cycle: there is no mobile simulator testing. The portal needs none (`expo-clipboard` is in Expo Go and works on web).
- **Risks:**
  - **Custom tokens in production.** `createCustomToken` in deployed 2nd-gen functions signs through the IAM `signBlob` API. The runtime service account needs `roles/iam.serviceAccountTokenCreator` on itself, and the IAM Service Account Credentials API must be enabled. This is a deploy-time step, so document it in the README. The emulator signs without IAM.
  - **Unauthenticated callables.** `checkActivation`, `redeemActivation*` and `signInWithPin` are public. They are safe because of token entropy (2^256) and the per-device lockout, but there is no App Check and no IP rate limit (follow-up). Error messages must not reveal whether an account or token exists.
  - **Breaking current users.** Guarded by these acceptance criteria: existing officer portal sign-in, existing inspector scanner sign-in, and all existing backend unit, emulator and portal tests must pass unchanged, except where the plan changes them on purpose (Q2).
  - **Stale claims.** ID tokens cache claims for up to 1 hour. Mitigations: the doc-roles intersection in `requireStaff`, plus `revokeRefreshTokens` on role removal and deactivation. Storage rules still trust claims for up to 1 hour after deactivation, which is existing behavior.
  - **One-time token display.** The token can be shown only in the create or regenerate response, because only its hash is stored. Closing the panel loses it, and the admin must regenerate. The UI must say so.
  - **Fragment handling on web.** `web.output: "single"` serves `/activate` through the SPA fallback. The screen must read `window.location.hash` in a `.web.ts` helper, never during render on the server. Native portal builds show "Open this link in a browser" (web-first).
  - **Verifier web build.** `SecureStore.isAvailableAsync()` returns false on web. PIN activation shows "PIN sign-in is available in the Android app". Email and password stay available.
  - **SecureStore loss.** Clearing app data or uninstalling deletes the credential. The user then needs a new activation, and the Login PIN mode falls back to the normal form.
  - **Concurrency.** Two redemptions of the same token, or parallel wrong PINs, must use Firestore transactions so single use and the attempt counter stay exact.
  - **Performance.** The account list is small (hundreds). Fetch it once and filter on the client; no pagination. Do not render the QR inside list rows, only in the activation panel.
  - **Offline.** All flows need the network. Show the existing network error copy ("Could not reach the server…"). PIN sign-in offline fails clearly, and the attempt is not counted.
  - **Accessibility.**
    - The parent checkbox exposes `aria-checked="mixed"` when exactly one child is checked.
    - The QR has the accessibility label "Activation QR code for <name>".
    - PIN dots have a text alternative ("3 of 6 digits entered").
    - Error banners use `role="alert"`.

## Implementation steps

### Backend (`citypass-backend/functions/`)
1. **Roles + guard.** Add `src/lib/roles.ts`:
   - `ACCOUNT_ROLES`, `ASSIGNABLE_ROLES`
   - `claimsFromRoles(roles, existingClaims)`, which keeps `admin` and unrelated keys
   - `rolesFromClaims`

   Generalize `src/lib/auth.ts`:
   - `StaffRole` → `AccountRole`
   - claims ∩ doc roles, when `roles` exists
   - add `requireAdmin`

   Extend `test/unit/auth.test.ts` and add `test/unit/roles.test.ts`. Existing tests still pass.
2. **CLI.** `scripts/grant-officer.ts`: accept `--role admin`. Update the usage comment and README "Grant an officer or inspector" (add an admin example).
3. **Types + config.**
   - `src/lib/config.ts`: add `COLLECTIONS.activationTokens` and `COLLECTIONS.staffDevices`, plus `ACTIVATION_TTL_MS = 24h` and `MAX_PIN_ATTEMPTS = 5`.
   - `src/lib/types.ts`: `AccountDoc` fields, `ActivationTokenDoc`, `StaffDeviceDoc`, `AccountDto`, `AccountStatus`, `toAccountDto`, and the activation and PIN DTOs.
4. **Activation lib.** `src/lib/activation.ts`:
   - `newActivationToken()`, `hashToken()`, `isTokenFormat()`
   - `activationState(doc, account, now)`: returns `ok` or `invalid`
   - `accountStatus(doc, now)`

   Unit tests in `test/unit/activation.test.ts`: format, hash stability, expiry boundary at exactly 24 h, used/revoked/mismatched hash, and status derivation for legacy, pending, expired, active and deactivated accounts.
5. **PIN + password lib.**
   - `src/lib/pin.ts`: `validatePin`, `hashPin` / `verifyPin` (scrypt, encoded string), `hashDeviceSecret`, `secretMatches` (timingSafeEqual), and `afterFailedAttempt(device)` → `{ failedAttempts, status }`.
   - `src/lib/password-policy.ts`.
   - Unit tests: weak PINs rejected, a hash round-trip, wrong PIN fails, the 5th failure locks, a success resets the count, and the password rules.
6. **Admin callables.** Add `src/accounts/store.ts`, with `syncClaims`, `issueActivation(tx, uid, by)` (revokes the previous token), and `revokeDevices(uid)`. Then add:
   - `list-accounts.ts`
   - `create-account.ts`
   - `update-account.ts`
   - `set-account-active.ts`
   - `regenerate-activation.ts`

   Each calls `requireAdmin`. Input is validated with `fieldErrors`, like `validation.ts`.
7. **Web activation callables.** `check-activation.ts` and `redeem-activation-web.ts`, each with a transaction for single use.
8. **Mobile activation + PIN sign-in.** `redeem-activation-mobile.ts` and `sign-in-with-pin.ts`. They use transactions, revoke other devices, call `createCustomToken`, and lock out after 5 failures.
9. **Profile.** `officers/get-officer-profile.ts`: allow any active staff role and return `roles`. Update `OfficerProfileDto`.
10. **Exports.** Export all new callables from `src/index.ts`.
11. **Rules.** Update `firestore.rules` (explicit denies; own-doc read for any staff claim). Extend `test/emulator/rules.test.ts`:
    - new collections denied to everyone, including admin
    - new-role tokens denied on `vendors` / `associations`
    - Storage `vendor-photos` denied for `streetSweeper` / `ccto` / `admin`-only tokens
12. **Emulator callable tests.** Add `test/emulator/accounts.test.ts`, and extend `helpers.ts`: `Claims` gains the new keys, plus a `roles` option on the officer doc. Cover every acceptance criterion marked "(emulator test)" below. To test expiry, backdate `expiresAt` with the Admin SDK; do not add a clock override to production code.
13. **README.** Data model, Authorization (roles table and claim mapping), the new callable rows, the activation link format, the PIN design and limits, and the deploy note on IAM `signBlob`.

### Portal (`citypass-portal/`)
14. **Auth session roles.**
    - `services/auth.ts`: `AccountRole` and `Session.roles`.
    - `services/firebase/dto.ts`: `OfficerProfileDto.roles`, account DTOs, and the contract entries for all new callables.
    - `auth.firebase.ts`: roles taken from the profile; any role is accepted.
    - `officer-profile.ts`.
    - `jest/fakes/auth.ts` + `data.ts`: fake users per role (officer, admin-only, officer+admin, streetSweeper, inspector-only), all synthetic.
15. **Utils.**
    - `utils/roles.ts`: `hasRole`, `landingPath`, `ROLE_LABELS`, `roleTreeState(roles)` → parent `true | false | 'mixed'`, `toggleVendorParent`.
    - `utils/activation-link.ts`: `buildActivationUrl(origin, token)`, `parseActivationFragment(hash)`.
    - `utils/password-policy.ts`, mirroring the backend.
    - Unit tests for each.
16. **Routing.**
    - Add `src/app/index.tsx` (landing redirect) and delete `src/app/(vendors)/index.tsx`.
    - Add `(home)/_layout.tsx` + `(home)/home.tsx`, `(accounts)/_layout.tsx` + `(accounts)/accounts.tsx`, and `src/app/activate.tsx`.
    - Nest the guards in `RootNavigator.tsx`, and change the signed-out redirect to `/`.
    - Update `jest/app-routes.tsx`.
    - Route files only import from `src/screens/` or `src/navigations/`.
17. **Role-aware shell.**
    - `SidebarNav.tsx` and `NavSheet.tsx`: show the vendor module and workflows only for officers; add an "Administration" group with "User Accounts" (icon `manage-accounts`, or an existing `Icon` name) for admins.
    - `use-vendors.ts`: `enabled` is role-gated.
    - `TopBar.tsx`: section labels.
    - `OfficerFooter`: show the role label when there is no desk.
18. **Accounts service + hooks.**
    - `services/accounts.ts`: the contract, with `AccountsError` codes `invalid-input`, `already-exists`, `not-found`, `not-allowed`, `activation-invalid`, `network` and `unknown`.
    - `services/accounts.firebase.ts`.
    - Wire both in `instances.ts` and `index.ts`.
    - `jest/fakes/accounts.ts` and the `jest.setup.tsx` wiring.
    - `hooks/use-accounts.ts`: `useAccountsQuery`, `useCreateAccount`, `useUpdateAccount`, `useSetAccountActive`, `useRegenerateActivation`, and `useCheckActivation` / `useRedeemActivationWeb`.
19. **Clipboard.** `npx expo install expo-clipboard`, after checking the v58 docs. Add a `services/clipboard.ts` wrapper. Its fake records copied text.
20. **User Accounts list.** `screens/admin/UserAccounts/UserAccountsScreen.tsx`:
    - Header "User Accounts" with a "New account" button.
    - `SearchField` filtering by name or email.
    - Rows or cards showing name, email, role badges, a status pill (Pending activation / Activation expired / Active / Deactivated), and the enrolled device label.
    - Row actions: Edit, Regenerate activation, Deactivate or Reactivate.
    - Loading, empty ("No accounts yet") and error (retry) states.
    - Responsive from 320 to 1440 px with no horizontal overflow.
21. **Account form dialog.** `AccountFormDialog` + `RoleChecklist`:
    - Full name and Email fields (email is read-only when editing).
    - The role tree with a tri-state parent.
    - Inline field errors, both client-side and from server `fieldErrors`.
    - Save. Create then switches the dialog to the activation panel.
22. **Activation panel.** `ActivationPanel`:
    - The QR (`QrCode`, 240 px).
    - The link text, selectable and monospace.
    - A "Copy link" button with "Copied" feedback.
    - "Valid until <date time, Asia/Manila>" and "Single use. This link is shown only now; regenerate to get a new one."
    - Regenerate opens a confirm dialog first ("The current link will stop working.").
    - Deactivate opens a confirm dialog first.
23. **Activation route.** `screens/shared/Activate/ActivateScreen.tsx` + `read-activation-hash.web.ts` / `.ts`.
    - It reads the fragment, strips it from the URL, and calls `checkActivation`.
    - It shows the name, email and roles, then Password and Confirm password fields with the policy hints.
    - Submit calls `redeemActivationWeb`, then `signIn`, then routes to the landing path.
    - States: loading, invalid/expired, signed in as someone else, network error, and success.
24. **Placeholder home.** `screens/shared/NoModules/NoModulesScreen.tsx`: "No modules available yet", the account name and role, and a note to contact the administrator.
25. **Portal tests** (Jest + `expo-router/testing-library`): see the acceptance criteria. Update `auth-guard.test.tsx`, where `/` now resolves through the root index. Add `navigations/__tests__/role-routing.test.tsx`, `screens/admin/UserAccounts/__tests__/*`, `screens/shared/Activate/__tests__/*`, and utils tests.

### Verifier (`citypass/`)
26. **Secure store dependency.** `npx expo install expo-secure-store`. Add the plugin entry to `app.json`.
27. **Device credential service.**
    - `services/device-credential.ts`: `isSupported`, `load`, `save`, `clear`. Key `citypass.device.v1`, JSON value, `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
    - `.web.ts`: unsupported, returns null.
    - `jest/fakes/device-credential.ts`: in-memory.
28. **Auth service.**
    - `services/auth.ts`: `AccountRole` (5 roles), `ROLE_LABELS` extended, `rolesFromClaims` extended, `PinAuthError` reasons.
    - `services/activation.ts`: callables `checkActivation`, `redeemActivationMobile`, `signInWithPin`.
    - `auth.firebase.ts`:
      - accept any staff role
      - `activateWithPin(token, pin)`: redeem, then save the credential, then `signInWithCustomToken`
      - `signInWithPin(pin)`: load the credential, call the callable, then `signInWithCustomToken`; on `device-not-enrolled`, clear the credential
    - `firebase/dto.ts` contract.
    - `use-auth.tsx`: expose `enrolledAccount` (`{ name, email } | null`), `pinSignIn`, `activate`, `forgetDevice`.
29. **Utils.** `utils/activation-link.ts` (`parseActivationText(text)` → token or null) and `utils/pin.ts` (`validatePin`, mirroring the backend). Unit tests for both.
30. **Activation scan screen** (`(auth)/activate/index.tsx` → `screens/shared/Activate/ActivateScreen.tsx`):
    - Camera permission states, reusing the `CAMERA_MESSAGES` wording.
    - `CameraView` with `barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`. Scanning is ignored while a check is running.
    - A "Paste activation link" text field as a fallback.
    - On a valid parse it calls `checkActivation`, then navigates to `activate/pin` with the token passed in memory (a state or context hook, **not** a URL param, so the token never enters navigation history).
    - A non-activation QR shows "This isn't a CityPass activation QR."
31. **Create and confirm PIN screen** (`(auth)/activate/pin.tsx` → `screens/shared/CreatePin/CreatePinScreen.tsx`):
    - Step 1 "Create a 6-digit PIN" → step 2 "Confirm your PIN".
    - A mismatch resets to step 1 with "PINs don't match. Try again."
    - A weak PIN is rejected at step 1 with the rule text.
    - On confirm it calls `activate(token, pin)` and lands by role.
    - Server `activation-invalid` shows the expired/used message with "Scan again".
    - Web or unsupported devices show the unsupported message.
32. **Login PIN mode.** `screens/shared/Login/`:
    - When `enrolledAccount` exists: show "Welcome back, <name>", the `PinPad`, and "Sign in".
    - Errors:
      - wrong PIN → "Incorrect PIN. <n> attempts left."
      - locked → "Too many wrong PINs. Ask your administrator for a new activation QR."
      - not enrolled → falls back to the email form with a notice
    - Links: "Use email and password instead", and "Remove this account from this phone" (clears the local credential after a confirm).
    - When not enrolled: the existing form plus an "Activate account" link to `/activate`.
33. **Role routing + placeholder.**
    - `RootNavigator.tsx`: nested guards for `(scanner)` (inspector or officer) and `(home)`.
    - Add `(home)/_layout.tsx` + `(home)/home.tsx` → `screens/shared/NoModules/` (with Sign out).
    - Update `jest/app-routes.tsx`.
34. **Verifier tests:** see the acceptance criteria. Add `services/__tests__/auth.firebase.pin.test.ts` (injected fakes for callables, `signInWithCustomToken` and the credential store), `screens/shared/CreatePin/__tests__/*`, `screens/shared/Activate/__tests__/*`, `screens/shared/Login/__tests__/LoginPin.test.tsx`, `navigations/__tests__/role-routing.test.tsx`, and utils tests. The existing `auth-guard.test.tsx` must still pass.

### Verification
35. **Run all checks.** See "Emulator verification" below. Nothing is deployed or committed.

## Emulator verification (manual, for the UI/QA engineer)
Emulators are already running with the default project `citypass-29c3b`. Run the CLI from `citypass-backend/functions/` with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`. Use the Functions emulator rebuilt after the backend steps (`npm run build`; restart `serve` if it does not hot-reload).

1. Create a synthetic user `qa-admin@example.test` in the Emulator Auth UI and set a password there. Run `npm run grant-officer -- --email qa-admin@example.test --role admin`, then again with `--role officer`. Create a second synthetic user `qa-adminonly@example.test` that gets only `--role admin`.
2. Start the portal on web (`EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 npx expo start --web`). Sign in as `qa-adminonly` → you land on `/accounts`, the sidebar shows "User Accounts", and there is no Vendor Management workflow. Sign in as `qa-admin` → you land on `/vendors`, and the sidebar shows both.
3. Create an account `QA Inspector`, `qa-inspector@example.test`, with only Inspector checked. The parent shows mixed. The activation panel shows the QR, the link and "Valid until …". Copy the link.
4. In the Emulator Firestore UI, confirm:
   - `officers/{uid}` has `roles: ['inspector']` and `createdVia: 'admin'`.
   - `activationTokens/{hash}` exists, and its ID is not the token in the link.
   - The token string appears nowhere in Firestore.

   In the Emulator Auth UI, confirm the user has the claim `{"inspector":true}` and no password.
5. Open the link in a private window → the activation page shows QA Inspector. Set a weak password → it is rejected inline. Set a valid one → you are signed in and land on `/home` ("No modules available yet"). Open the same link again → "expired or was already used".
6. As the admin, regenerate for QA Inspector. The old link (if unused) now fails, and the new one works.
7. Create `QA Sweeper` (Street Sweepers only) and activate on the web → `/home`. Calling `issueVendor` as this user (from the browser console via the portal's callable, or in the emulator test) returns `permission-denied`.
8. Deactivate QA Sweeper → the status shows Deactivated, the Auth user is disabled in the Emulator UI, and signing in fails.
9. Mobile path: the developer covers it in emulator tests (step 12):
   - `redeemActivationMobile` → `signInWithCustomToken` succeeds
   - `signInWithPin` succeeds with the right PIN
   - after 5 wrong PINs the device is locked
   - regenerate + redeem revokes the old device

   The Verifier UI is covered by Jest. Optionally, check the Verifier web build: open `/activate`, paste a link → the unsupported-PIN message appears.
10. Regression: an existing officer (from `.qa-officer.local`) still signs in to the portal and lands on `/vendors`. An existing inspector (`.qa-inspector.local`) still passes `verifyPass` / `lookupPass`.

> After Amendment A, steps 1–2 above describe pre-migration behavior. Use "A.9 Emulator verification for Amendment A" for the tiered setup.

## Acceptance criteria

### Backend
- **UA1 (unit + emulator test).** Given the existing claims, when a legacy `officer: true` user with an active doc calls `issueVendor`, and a legacy `inspector: true` user calls `verifyPass`, then both succeed exactly as before. Every pre-existing backend unit, rules and emulator test passes unchanged.
- **UA2 (CLI).** Given an existing Auth user, when `npm run grant-officer -- --email <e> --role admin` runs against the emulators, then the user's claims include `admin: true`, existing claims are preserved, `officers/{uid}.roles` contains `'admin'`, and `active` is `true`. An unknown `--role` value exits with an error. **[Amended by Amendment A, UA36]**: `superAdmin` becomes a valid `--role`, and `--role admin` also stamps `adminGrantedBy: 'cli'`.
- **UA3 (emulator test).** Given a non-admin caller (officer, inspector, streetSweeper or ccto), when it calls any of `listAccounts`, `createAccount`, `updateAccount`, `setAccountActive` or `regenerateActivation`, then the call fails with `permission-denied`. An unauthenticated caller gets `unauthenticated`. A deactivated admin gets `permission-denied`. *(Still holds. Amendment A adds the scope matrix for admin and super admin callers in UA38–UA42.)*
- **UA4 (emulator test).** Given an admin, when `createAccount({ name, email, roles: ['inspector','officer'] })` runs, then:
  - an Auth user exists with no password and claims `{ inspector: true, officer: true }`
  - `officers/{uid}` has those roles, `active: true` and `createdVia: 'admin'`
  - the response has a 43-character base64url `token` and `expiresAt` equal to now + 24 h (±1 min)
  - `activationTokens/{sha256(token)}` exists, and no Firestore document contains the raw token

  With `roles: []`, a bad email or a name shorter than 2 characters, the call fails with `invalid-argument` and `fieldErrors`. Creating the same email twice fails with `already-exists`. `roles: ['admin']` fails with `invalid-argument`. **[Last sentence superseded by Amendment A, UA39]**: a Super Admin may assign `admin` (with at least one module role) and `superAdmin`; a scoped Admin gets `permission-denied` (`out-of-scope`). The rest of UA4 still holds when the caller is a Super Admin.
- **UA5 (emulator test).** Given an account with `['officer']` whose doc also has `admin` and whose claims include an unrelated key, when an admin calls `updateAccount({ uid, roles: ['streetSweeper'] })`, then the claims become `{ streetSweeper: true, admin: true, <unrelated key> }` with no `officer`. Right after that, the user's next `issueVendor` call with the old ID token fails with `permission-denied`, because of the doc-roles intersection. **[Superseded by Amendment A, UA40 and UA43]**: `roles` in `updateAccount` is now the account's full role set. Tiers are no longer preserved implicitly: a scoped Admin cannot edit an account that has `admin`, and a Super Admin who omits `admin` removes it. The doc-roles intersection part (old ID token denied at once) is kept in UA43.
- **UA6 (emulator test).** Given an active account with an enrolled device and a live token, when `setAccountActive({ uid, active: false })` runs, then:
  - the doc has `active: false` and `deactivatedAt` set
  - the Auth user is `disabled`
  - role claims are removed and `doc.roles` is kept
  - the device `status` is `revoked` and the token has `revokedAt` set
  - `signInWithPin` and token redemption both fail

  Reactivating re-enables the user and restores the claims from `doc.roles`. An admin deactivating themselves fails with `failed-precondition`.
- **UA7 (emulator test).** Given a live token T1, when an admin calls `regenerateActivation`, then a new token T2 is returned, T1 redemption fails with `failed-precondition` (`activation-invalid`), and T2 redemption succeeds. On a deactivated account, regenerate fails with `failed-precondition`.
- **UA8 (emulator test).** Given a token, when it is redeemed once (web), then a second redemption of the same token, by web or mobile, fails with `activation-invalid`. Given a token whose `expiresAt` has been backdated to the past, `checkActivation` and both redeem callables fail with `activation-invalid`. The error message is the same for unknown, used, revoked and expired tokens.
- **UA9 (emulator test).** Given a valid token, when `redeemActivationWeb({ token, password: 'short' })` runs, then it fails with `invalid-argument` and `fieldErrors.password`, and the token stays unused. With a valid password it returns `{ email, roles }`, and the client SDK's `signInWithEmailAndPassword(email, password)` against the Auth emulator then succeeds. `activatedAt` and `passwordSetAt` are set.
- **UA10 (emulator test).** Given a valid token, when `redeemActivationMobile({ token, pin: '111111' })` or `pin: '123456'` runs, then it fails with `invalid-argument`. With `pin: '480215'` it returns `deviceId`, a `deviceSecret` (43 base64url characters) and a `customToken`, and `signInWithCustomToken(customToken)` succeeds. `staffDevices/{deviceId}` stores `secretHash` and `pinHash` (prefix `scrypt$`), and the raw secret and PIN appear nowhere. Any earlier device of that account becomes `revoked`.
- **UA11 (emulator test).** Given an enrolled device, then:
  - `signInWithPin` with the correct PIN returns a `customToken` that signs in as that uid
  - 4 wrong PINs return `permission-denied` with `attemptsLeft` 4, 3, 2, 1
  - the 5th wrong PIN returns `failed-precondition` `device-locked`
  - after that, even the correct PIN fails with `device-locked`
  - a correct PIN after fewer than 5 failures resets `failedAttempts` to 0
  - a wrong `deviceSecret` or an unknown `deviceId` returns `failed-precondition` `device-not-enrolled` and does not change `failedAttempts`
- **UA12 (emulator test).** Given streetSweeper-only, ccto-only and admin-only users, when they call `issueVendor`, `verifyPass` or `lookupPass`, then all fail with `permission-denied`. `getOfficerProfile` succeeds for each and returns the correct `roles`.
- **UA13 (rules test).** Given any client context (anonymous, officer, admin), reads and writes to `activationTokens/*` and `staffDevices/*` are denied. `streetSweeper`-, `ccto`-, `inspector`- and `admin`-only contexts cannot read `vendors/*` or `associations/*`. Storage `vendor-photos/**` reads are denied for `streetSweeper` / `ccto` / `admin`-only tokens. Every existing rules assertion still holds.
- **UA14 (code check).** PIN hashes use `crypto.scrypt` with a random salt of at least 16 bytes. Device-secret comparison uses `crypto.timingSafeEqual`. Tokens and secrets come from `crypto.randomBytes`. No raw token, PIN, password or device secret is logged (grep `logger.` in `src/accounts/`).

### Portal (web)
- **UA15 (component test).** Given each fake session, when the user opens `/`, then they land as follows:
  - officer → `/vendors`
  - officer+admin → `/vendors`
  - admin-only → `/accounts`
  - streetSweeper-only, ccto-only and inspector-only → `/home`, showing "No modules available yet"

  Signed out → `/login`.
- **UA16 (component test).** Given an officer without admin, when they navigate to `/accounts`, then they are redirected to `/home` and no User Accounts navigation item is rendered. Given an admin-only user, `/vendors` redirects to `/home`, the sidebar has no "Registration & Issuance" item, and the vendor list query never runs (the fake vendor service `list` is not called).
- **UA17 (component test).** Given the create dialog, then:
  - all checkboxes start unchecked and Save shows "Select at least one role"
  - checking Inspector alone makes the "Vendor Management" parent `aria-checked="mixed"`
  - checking the parent checks both Inspector and Officer
  - unchecking the parent clears both
  - Street Sweepers and CCTO Personnel toggle on their own
  - no Admin checkbox exists **[Superseded by Amendment A, UA47–UA49]**: the dialog has an "Administration" group (Admin, and Super Admin for Super Admin viewers). The other bullets still hold for a Super Admin viewer.
- **UA18 (component test).** Given a valid create submission, when the fake service resolves, then the dialog shows the activation panel with:
  - a QR whose payload is `<origin>/activate#token=<token>` and whose accessible name is "Activation QR code for <name>"
  - the same link as text
  - "Valid until …"
  - the "shown only now" note

  Pressing "Copy link" calls the clipboard service with exactly that URL and shows "Copied". The new account appears in the list with status "Pending activation".
- **UA19 (component test).** Given a server `already-exists` or `invalid-argument` `fieldErrors.email`, when the user saves, then the error shows inline under Email, the dialog stays open, and the entered values are kept.
- **UA20 (component test).** Given an account row, when the admin presses "Regenerate activation", then a confirm dialog says the current link will stop working. Confirming shows a new activation panel, and cancelling calls nothing. "Deactivate" also asks for confirmation, after which the row shows "Deactivated" and offers "Reactivate". The admin's own row has no Deactivate action.
- **UA21 (component test).** Given the list, when the user types in search, then rows filter by name or email, case-insensitive. Loading, empty ("No accounts yet") and error-with-retry states render.
- **UA22 (component + unit test).** Given `/activate#token=<valid>`, then:
  - the screen shows the account name, email and roles
  - the fragment is removed from the URL (`history.replaceState` called) **[Superseded by Amendment A, UA54]**: "removed" now means removed from the real browser URL and from the router's `#` param after the router settles, not only that `history.replaceState` was called (BUG-1).
  - mismatched passwords show "Passwords don't match"
  - a policy violation shows the rule
  - a valid submit calls `redeemActivationWeb`, then `signIn`, and lands by role

  Given an invalid, used or expired token, it shows "This activation link has expired or was already used. Ask your administrator for a new one." and no password form. Given no token, it shows the same message. Given a signed-in visitor, it shows "Signed in as <name>" with a Sign out button.
- **UA23 (browser check, web).** At 320, 375 and 1440 px, `/accounts`, the dialog, the activation panel and `/activate` have no horizontal overflow, and the QR stays fully visible. In both light and dark mode the QR is dark-on-white, as `QrCode` guarantees.
- **UA24 (regression).** Every existing portal Jest test passes, with updated expectations only for the `/` landing change. Officer sign-in still lands on `/vendors` with the printer badge.

### Verifier (Jest, typecheck and lint; no device run this cycle)
- **UA25 (unit test).** `parseActivationText` returns the token for `https://any.host/activate#token=<43 base64url chars>` and `http://localhost:8081/activate#token=…`. It returns null for a vendor `CP1.…` token, a URL with another path, `?token=` instead of a fragment, a token with the wrong length, and plain text. `validatePin` accepts `480215` and rejects `12345`, `1234567`, `12a456`, `000000`, `123456`, `654321` and `012345`.
- **UA26 (component test).** Given the activation screen with camera permission granted (camera fake), when a valid activation QR is scanned, then `checkActivation` is called once (repeated scans while it runs are ignored) and the app navigates to the PIN step. The token does not appear in the route params or pathname. A vendor QR shows "This isn't a CityPass activation QR." Pasting a valid link works the same as scanning.
- **UA27 (component test).** On the PIN screen:
  - entering `123456` shows the weak-PIN rule and stays on step 1
  - entering `480215` then `480216` shows "PINs don't match. Try again." and returns to step 1
  - entering `480215` twice calls `activate(token, '480215')`; on success the credential fake holds `{ uid, deviceId, deviceSecret }` and an inspector lands on the Scanner tab while a streetSweeper lands on `/home`
  - a server `activation-invalid` shows the expired/used message with "Scan again"
- **UA28 (unit test).** For `auth.firebase.ts` with injected fakes:
  - `activateWithPin` saves the credential **before** calling `signInWithCustomToken`, and saves nothing if redemption fails
  - `signInWithPin` sends `{ deviceId, deviceSecret, pin }` from the store
  - `device-not-enrolled` clears the stored credential
  - `wrong-pin` surfaces `attemptsLeft`
  - users with only `streetSweeper` / `ccto` claims get a session (not `not-authorized`), and users with no staff claim are still rejected
- **UA29 (component test).** Given a stored credential, when the login screen opens, then it shows "Welcome back, <name>" and a PIN pad instead of the email form. A wrong PIN shows "Incorrect PIN. 3 attempts left." A locked device shows the "Too many wrong PINs…" message. "Use email and password instead" shows the existing form. "Remove this account from this phone" (after confirming) clears the credential. Without a credential, the existing form shows plus an "Activate account" link.
- **UA30 (code check).** The credential is stored only through `expo-secure-store` (`setItemAsync` with `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), never in AsyncStorage. `app.json` includes the `expo-secure-store` plugin. The web variant reports unsupported. The PIN is never stored on the device.
- **UA31 (component test).** Given a streetSweeper session, `/` redirects to `/home` ("No modules available yet", with Sign out), and the Scanner tabs are unreachable. Given an inspector session, the existing scanner routes behave as before. Every existing Verifier Jest test passes.

### Quality gates
- **UA32.** Checks pass with synthetic test data only:
  - backend, from `citypass-backend/functions/`: `npm run build`, `npm run lint`, `npm test`, `npm run test:emulator`
  - portal, from `citypass-portal/`: `npm test`, `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform web` succeeds
  - Verifier, from `citypass/`: `npm test`, `npx tsc --noEmit`, `npx expo lint`
  - `npx expo-doctor` reports no new dependency problems in either app
- **UA33.** Nothing is deployed and nothing is committed. No secrets or real personal data are added to the repo.

## Expected changed files

### citypass-backend
- `citypass-backend/firestore.rules`
- `citypass-backend/README.md`
- `citypass-backend/functions/scripts/grant-officer.ts`
- `citypass-backend/functions/src/index.ts`
- `citypass-backend/functions/src/lib/auth.ts`
- `citypass-backend/functions/src/lib/config.ts`
- `citypass-backend/functions/src/lib/types.ts`
- `citypass-backend/functions/src/lib/roles.ts` (new)
- `citypass-backend/functions/src/lib/activation.ts` (new)
- `citypass-backend/functions/src/lib/pin.ts` (new)
- `citypass-backend/functions/src/lib/password-policy.ts` (new)
- `citypass-backend/functions/src/officers/get-officer-profile.ts`
- `citypass-backend/functions/src/accounts/store.ts` (new)
- `citypass-backend/functions/src/accounts/list-accounts.ts` (new)
- `citypass-backend/functions/src/accounts/create-account.ts` (new)
- `citypass-backend/functions/src/accounts/update-account.ts` (new)
- `citypass-backend/functions/src/accounts/set-account-active.ts` (new)
- `citypass-backend/functions/src/accounts/regenerate-activation.ts` (new)
- `citypass-backend/functions/src/accounts/check-activation.ts` (new)
- `citypass-backend/functions/src/accounts/redeem-activation-web.ts` (new)
- `citypass-backend/functions/src/accounts/redeem-activation-mobile.ts` (new)
- `citypass-backend/functions/src/accounts/sign-in-with-pin.ts` (new)
- `citypass-backend/functions/test/unit/auth.test.ts`
- `citypass-backend/functions/test/unit/roles.test.ts` (new)
- `citypass-backend/functions/test/unit/activation.test.ts` (new)
- `citypass-backend/functions/test/unit/pin.test.ts` (new)
- `citypass-backend/functions/test/unit/password-policy.test.ts` (new)
- `citypass-backend/functions/test/emulator/helpers.ts`
- `citypass-backend/functions/test/emulator/rules.test.ts`
- `citypass-backend/functions/test/emulator/accounts.test.ts` (new)

### citypass-portal
- `citypass-portal/package.json`, `package-lock.json` (expo-clipboard)
- `citypass-portal/src/app/index.tsx` (new)
- `citypass-portal/src/app/(vendors)/index.tsx` (deleted)
- `citypass-portal/src/app/activate.tsx` (new)
- `citypass-portal/src/app/(accounts)/_layout.tsx`, `(accounts)/accounts.tsx` (new)
- `citypass-portal/src/app/(home)/_layout.tsx`, `(home)/home.tsx` (new)
- `citypass-portal/src/navigations/RootNavigators/RootNavigator.tsx`
- `citypass-portal/src/navigations/PortalNavigator/PortalNavigator.tsx`
- `citypass-portal/src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx` (+ `styles.ts`)
- `citypass-portal/src/navigations/PortalNavigator/NavSheet/NavSheet.tsx`
- `citypass-portal/src/navigations/PortalNavigator/TopBar/TopBar.tsx`
- `citypass-portal/src/navigations/PortalNavigator/OfficerFooter/OfficerFooter.tsx`
- `citypass-portal/src/services/auth.ts`, `auth.firebase.ts`, `officer-profile.ts`, `instances.ts`, `index.ts`
- `citypass-portal/src/services/firebase/dto.ts`
- `citypass-portal/src/services/accounts.ts`, `accounts.firebase.ts`, `clipboard.ts` (new)
- `citypass-portal/src/hooks/use-accounts.ts` (new), `use-vendors.ts`
- `citypass-portal/src/utils/roles.ts`, `activation-link.ts`, `password-policy.ts` (new)
- `citypass-portal/src/screens/admin/UserAccounts/` (new: `UserAccountsScreen.tsx`, `AccountRow/`, `AccountFormDialog/`, `RoleChecklist/`, `ActivationPanel/`, `styles.ts`, `index.ts`, `__tests__/`)
- `citypass-portal/src/screens/shared/Activate/` (new: `ActivateScreen.tsx`, `read-activation-hash.ts`, `read-activation-hash.web.ts`, `styles.ts`, `index.ts`, `__tests__/`)
- `citypass-portal/src/screens/shared/NoModules/` (new)
- `citypass-portal/src/navigations/__tests__/auth-guard.test.tsx`, `role-routing.test.tsx` (new)
- `citypass-portal/src/utils/__tests__/roles.test.ts`, `activation-link.test.ts`, `password-policy.test.ts` (new)
- `citypass-portal/jest/app-routes.tsx`, `jest/fakes/auth.ts`, `jest/fakes/data.ts`, `jest/fakes/index.ts`, `jest/fakes/accounts.ts` (new), `jest.setup.tsx`

### citypass (Verifier)
- `citypass/package.json`, `package-lock.json` (expo-secure-store), `citypass/app.json`
- `citypass/src/app/(auth)/activate/index.tsx`, `(auth)/activate/pin.tsx` (new)
- `citypass/src/app/(home)/_layout.tsx`, `(home)/home.tsx` (new)
- `citypass/src/navigations/RootNavigators/RootNavigator.tsx`
- `citypass/src/services/auth.ts`, `auth.firebase.ts`, `instances.ts`, `index.ts`
- `citypass/src/services/firebase/dto.ts`
- `citypass/src/services/device-credential.ts`, `device-credential.web.ts`, `activation.ts` (new)
- `citypass/src/hooks/use-auth.tsx`
- `citypass/src/utils/activation-link.ts`, `pin.ts` (new)
- `citypass/src/screens/shared/Login/LoginScreen.tsx`, `LoginForm/LoginForm.tsx`, `PinSignIn/` (new)
- `citypass/src/screens/shared/Activate/` (new: `ActivateScreen.tsx`, `ActivationScanner/`, `use-activation-draft.ts`, `__tests__/`)
- `citypass/src/screens/shared/CreatePin/` (new: `CreatePinScreen.tsx`, `PinPad/`, `__tests__/`)
- `citypass/src/screens/shared/NoModules/` (new)
- `citypass/src/navigations/__tests__/role-routing.test.tsx` (new)
- `citypass/src/services/__tests__/auth.firebase.pin.test.ts` (new)
- `citypass/src/utils/__tests__/activation-link.test.ts`, `pin.test.ts` (new)
- `citypass/jest/app-routes.tsx`, `jest/fakes/auth.ts`, `jest/fakes/index.ts`, `jest/fakes/device-credential.ts` (new), `jest.setup.tsx`

### Docs
- `citypass-portal/docs/features/user-accounts-role-access/feature-plan.md` (this file)

---

# Amendment A: Super Admin and Admin tiers

**Status:** planned, not implemented. The base feature (steps 1–35) is implemented as described in `implementation-notes.md`. This amendment builds on that code. Steps are numbered A1–A20 and criteria UA34–UA56. Constraints are unchanged: no deploys, no commits, synthetic data only, web-first portal testing, and the Verifier is checked with Jest, typecheck and lint.

## A.1 Request

Split account administration into two tiers:
- **Super Admin** (`superAdmin`). Has every module and manages every account. Can create and assign Admins and Super Admins. The first one is granted through the CLI (`npm run grant-officer -- --email <e> --role superAdmin`). After that, Super Admins tick "Super Admin" in the portal. Existing CLI-granted `admin` users become Super Admins.
- **Admin** (`admin`). An assignable checkbox. An Admin has only the modules ticked for them. They manage accounts only inside those modules, and they cannot grant, edit or deactivate Admins or Super Admins. The server enforces this in every account callable, and the portal hides or disables what is out of scope.

Also fix BUG-1 from `ui-test-report.md`: the `#token=` fragment stays in the browser URL after `/activate` loads.

User decisions (final):
1. Super Admin has all modules (Vendor Management Inspector + Officer, Street Sweepers, CCTO Personnel) plus account management. They see and manage all accounts, can assign Admin and Super Admin, and the first one is CLI-granted. Existing CLI `admin` users must become Super Admin.
2. An Admin's scope is their own module roles. They can create and edit only accounts whose roles are a subset of those roles, they see only those accounts, and they cannot grant Admin or Super Admin or edit or deactivate Admins or Super Admins. This is enforced server-side in `listAccounts`, `createAccount`, `updateAccount`, `setAccountActive` and `regenerateActivation`.
3. A Super Admin passes every existing role check (`issueVendor`, `verifyPass`, `lookupPass`, and the vendor Firestore and Storage rules). Mechanism: see A.3.
4. The checkbox tree gains an "Administration" group with Admin and Super Admin. Super Admin is visible only to Super Admins. Ticking Super Admin checks and disables every other box.

## A.2 Role model

```
MODULE_ROLES  = ['officer', 'inspector', 'streetSweeper', 'ccto']   // today's ASSIGNABLE_ROLES
TIER_ROLES    = ['admin', 'superAdmin']
ACCOUNT_ROLES = [...MODULE_ROLES, ...TIER_ROLES]                    // AccountRole gains 'superAdmin'
```

- **Effective roles** of a caller are the same as today: claims ∩ `officers/{uid}.roles` (claims only for docs without `roles`).
- **Invariant (expansion).** An account whose roles include `superAdmin` always holds **every** role in `ACCOUNT_ROLES`, in both its doc `roles` and its custom claims (except while deactivated, when it holds no role claims, as today). `expandRoles(roles)` in `lib/roles.ts` returns `ACCOUNT_ROLES` when `superAdmin` is present, and otherwise returns `roles` normalized. Every path that writes roles calls it: `createAccount`, `updateAccount`, reactivation in `setAccountActive`, `grant-officer`, and the migration script.
- **Admin tier.** `admin` without `superAdmin` is a scoped Admin. An Admin must hold at least one module role, or they would manage nothing (A3 validation).
- **Caller scope** (`lib/account-scope.ts`, pure):
  ```ts
  type AccountScope =
    | { tier: 'super' }
    | { tier: 'admin'; modules: ModuleRole[] };     // modules = effective roles ∩ MODULE_ROLES

  scopeOf(effectiveRoles): AccountScope | null       // null = not an account manager
  canManage(scope, targetRoles): boolean
  canGrant(scope, requestedRoles): boolean
  ```
  - `super` can manage and grant everything.
  - `admin` can manage a target only when **all** of these hold: the target has no `admin` and no `superAdmin`; the target has at least one module role (legacy docs with no roles are Super Admin only); and every module role of the target is in `scope.modules`. A request is grantable only under the same rules.
- **Audit fields** (optional, on `officers/{uid}`): `adminGrantedBy?: uid | 'cli' | 'migration'` and `adminGrantedAt?: Timestamp`. They are set whenever `admin` or `superAdmin` is newly added. The migration script uses them to tell legacy CLI admins from Admins granted after this amendment (A.5).

## A.3 Recommendation: claim expansion at grant time

**Decision: expand claims at grant time.** A Super Admin account stores every role, in both the claims and the doc. Do not teach the server, the rules and the apps to treat `superAdmin` as an implicit "all roles".

Reasons:
1. **`requireStaff` stays the same.** Its check is claims ∩ allowed ∩ doc roles. With expansion, a Super Admin has `officer` and `inspector` in both claims and doc, so `issueVendor`, `verifyPass`, `lookupPass`, `recordScanAction` and the rest pass with no code change. The alternative needs a `superAdmin` bypass inside `requireStaff`, checked against both claims and doc. That would change the contract behind about 12 callables, and the `roles` it returns would no longer be a plain intersection.
2. **The rules stay the same.** Firestore `isActiveOfficer()` checks the `officer` claim and `'officer' in doc.roles`. Storage `isOfficer()` / `isInspector()` check claims only. The alternative adds `|| superAdmin` in four places, including a Firestore `get()` inside the Storage rules if the doc-roles intersection is kept there. Expansion needs no functional rules change. Tests prove it (UA45).
3. **Verifier and portal routing stay the same.** The Verifier's `canScan` reads claims (`inspector` / `officer`). The portal's `hasRole('officer')`, `hasRole('admin')`, `landingPath`, the `Stack.Protected` guards and `useVendorsQuery` gating all read the role list. With expansion, a Super Admin lands on `/vendors`, sees User Accounts and gets the Scanner, with no routing change. The alternative touches every one of these checks in two apps, and missing one fails silently.
4. **Revocation stays the same.** Deactivation strips all role claims, which now includes `superAdmin`. Demotion rewrites claims and doc roles, revokes refresh tokens, and the doc intersection denies the old ID token at once.

Costs, and how to handle them:
- **A future module role** (for example a new module key) does not reach existing Super Admins automatically. Mitigation: `expandRoles` derives from `ACCOUNT_ROLES`, so new grants include the new role, and the migration script's `--reexpand` pass (A.5) backfills existing Super Admins. The README states that this pass must be run whenever a role is added. A unit test iterates `ACCOUNT_ROLES`, so it covers any new role automatically.
- **The invariant could drift** through a manual console edit. Mitigation: one `expandRoles` used on every write path; a code-check criterion (UA46); and a rules and emulator test that a token with only `superAdmin: true` gets **no** module access (UA44, UA45). That makes "expanded or nothing" the explicit, tested contract.
- **Display noise** (6 badges). The portal and Verifier collapse a Super Admin's roles to one "Super Admin" label (`displayRoles`).
- **Claim size.** 6 booleans are far under the 1000-byte custom-claims limit.

## A.4 Callable changes

New guard in `lib/auth.ts`:

```ts
requireAccountManager(auth, loadOfficer): Promise<CallerContext & { scope: AccountScope }>
```

It calls `requireStaff(auth, ACCOUNT_ROLES, loadOfficer)` to get the caller's full effective roles, then `scopeOf(roles)`. It throws `permission-denied` (the existing "not authorized" message) when the scope is null. `requireAdmin` is kept as an alias, or it is removed if nothing else uses it.

Out-of-scope error: `permission-denied`, message `"You can't manage this account."`, `details: { reason: 'out-of-scope' }`. The same error is used for every scope denial, so it does not reveal which rule failed. A denied call makes **no** write and has no Auth side effect.

| Callable | Super Admin | Admin (scope = own modules) |
| --- | --- | --- |
| `listAccounts` | All docs (as today), including itself and legacy docs without `roles`. | Only docs where `canManage(scope, doc.roles)` holds. The filter runs on the server. The Admin's own doc is not listed, because it has `admin`. |
| `createAccount` | Any grantable roles. `superAdmin` is expanded. `admin` needs at least one module role. | `canGrant(scope, roles)` must hold, or `out-of-scope`. This check runs **before** `authUserFor`, so no Auth user is created or adopted on denial. |
| `updateAccount` | Any target. New roles are expanded. Cannot remove its **own** `superAdmin` or `admin` (`failed-precondition`, "You can't remove your own administration access."). | The target must be manageable (read inside the transaction), and the new roles must be grantable. A name-only update still needs a manageable target. |
| `setAccountActive` | Any target except deactivating itself (as today). | The target must be manageable, for both deactivate and reactivate. |
| `regenerateActivation` | Any target. | The target must be manageable. |

Semantics changes, which replace the base plan's "keeps `admin`" behavior:
- `roles` in `createAccount` / `updateAccount` is the account's **full** role set from `ACCOUNT_ROLES`. `parseCreateAccount` / `parseUpdateAccount` accept `admin` and `superAdmin` (scope is checked separately) and return `expandRoles(...)`. `mergeAssignedRoles` and the "keep admin" branch of `claimsFromRoles` are removed. Claims are written with `claimsForAccount(expandRoles(roles), existing)`, which replaces every staff role claim and keeps unrelated keys.
- **Revoke on removal.** `updateAccount` calls `revokeRefreshTokens` when **any** role is removed, including `admin` and `superAdmin` (today `admin` is excluded).
- **Audit.** Newly adding `admin` or `superAdmin` sets `adminGrantedBy: caller.uid` and `adminGrantedAt`.
- **Adoption (Q6).** When `createAccount` adopts an existing Auth user, it now **replaces** all staff role claims with the requested set. Leftover `admin` claims are not kept.
- **Always at least one Super Admin.** Only a Super Admin can demote or deactivate a Super Admin, and nobody can demote or deactivate themselves. So the calling Super Admin always remains, and there can never be zero active Super Admins through the callables.

`getOfficerProfile` needs no logic change. It returns effective roles, which now include `superAdmin` because `ACCOUNT_ROLES` includes it. `checkActivation`, `redeemActivationWeb` and `redeemActivationMobile` return doc roles, which are already expanded.

## A.5 Migration: legacy CLI admins become Super Admins

**Choice: an explicit, idempotent script with dry-run by default**, plus the new CLI role. No read-time special case for legacy docs. A special case would make "admin" mean two things depending on doc age.

- `grant-officer --role superAdmin`:
  - sets the claims to existing claims plus every role in `ACCOUNT_ROLES` set to `true`
  - writes doc `roles: arrayUnion(...ACCOUNT_ROLES)`, `active: true`, `adminGrantedBy: 'cli'`, `adminGrantedAt`
  - this is the bootstrap path for the first Super Admin on a fresh project

  `--role admin` stays valid: it grants a scoped Admin and also stamps `adminGrantedBy: 'cli'`. The CLI prints a warning when the user then has no module role.
- New `scripts/migrate-admin-tiers.ts` (`npm run migrate-admin-tiers -- [--apply] [--project <id>] [--live]`):
  - **Promote pass.** Candidates are `officers` docs whose `roles` contain `admin` but not `superAdmin` and that have **no** `adminGrantedBy`. Before this amendment `admin` could only come from the CLI, and every grant after it stamps `adminGrantedBy`, so this set is exactly the legacy CLI admins. Reruns never promote an Admin made later.
  - **Re-expand pass** (always runs): docs with `superAdmin` that lack any role in `ACCOUNT_ROLES`.
  - **Dry run** (default) prints uid, email, current roles and the planned roles, and writes nothing. `--apply` writes:
    - doc `roles = ACCOUNT_ROLES`, `adminGrantedBy: 'migration'`, `adminGrantedAt`, `updatedAt`
    - for **active** accounts only: claims via `claimsForAccount(ACCOUNT_ROLES, existing)`
    - deactivated accounts get the doc change only, and their claims stay empty
  - Same emulator/`--live` safety as `grant-officer` (both emulator env vars or neither; LIVE needs `--live`). Never takes a password.
  - Users must sign out and in again (or the portal force-refreshes) to pick up the new claims.
- **Before the migration runs**, a legacy admin is treated as a scoped Admin of its own module roles. For example, `qa-adminonly` sees an empty list and `qa-admin` (officer + admin) manages officer-only accounts. This fails safe: privileges get narrower, never wider. The README deploy steps put "run `migrate-admin-tiers --apply`" next to the functions deploy.

## A.6 Portal changes

- **Types.**
  - `AccountRole` gains `'superAdmin'`.
  - `AssignableRole` (`Exclude<AccountRole,'admin'>`) is replaced by `ModuleRole` (the four modules) and `GrantableRole = AccountRole`.
  - The `createAccount` / `updateAccount` contract entries take `roles: GrantableRole[]`.
  - `ROLE_LABELS.superAdmin = 'Super Admin'`.
  - New `displayRoles(roles)`: `['superAdmin']` when the roles include `superAdmin`, otherwise the roles. It is used for badges in `AccountRow`, the Activate screen and `OfficerFooter`.
- **`utils/account-scope.ts`** mirrors the backend `scopeOf` / `canManage` / `canGrant`, computed from `session.roles`. It is display-only; the server stays authoritative.
- **`RoleChecklist`** takes `scope: AccountScope`, `lockTiers?: boolean` (the viewer's own row), and `value: GrantableRole[]`. The tree:
  ```
  Administration
      [ ] Super Admin      (rendered only when scope.tier === 'super')
      [ ] Admin            (disabled for scoped Admins, hint "Only a Super Admin can grant Admin")
  [ ] Vendor Management
      [ ] Inspector
      [ ] Officer
  [ ] Street Sweepers
  [ ] CCTO Personnel
  ```
  - **Ticking Super Admin** checks every other box and disables them, with the caption "Super Admins have every module and can manage all accounts." **Unticking** re-enables the boxes and restores the selection from before the tick in this dialog session. For an account loaded as Super Admin, every box stays checked.
  - **Out-of-scope modules** (scoped Admin viewer): the box is disabled and unchecked, with the hint "Not in your access". The "Vendor Management" parent toggles only its enabled children. It is disabled when neither child is enabled. Its tri-state value still reflects both children.
  - **`lockTiers`** (a Super Admin editing their own row): Super Admin and Admin are disabled, with the hint "You can't change your own administration access."
  - Disabled boxes expose `aria-disabled`.
- **`AccountFormDialog`** passes the scope. Validation (`utils/account-form.ts`):
  - at least one role
  - Admin without a module role → "Select at least one module for this admin"
  - the save payload is `expandRoles`-equivalent: all roles when Super Admin is ticked
- **`UserAccountsScreen` / `AccountRow`:**
  - Badges use `displayRoles`.
  - The viewer's own row keeps "no Deactivate" and opens Edit with `lockTiers`.
  - "New account" is disabled, with the hint "You have no modules to assign", when the scope has no grantable role.
  - The list is what the server returns. There is no client-side scope filtering beyond search.
- **`accounts.firebase.ts`:** `permission-denied` with `reason: 'out-of-scope'` maps to `AccountsError('not-allowed', "You can't manage this account.")`. Other `permission-denied` errors keep "Only administrators can manage user accounts." The dialog shows the error in its banner and keeps its values.
- **Routing:** no code change (A.3). The criteria cover it.
- **Jest fakes:** `jest/fakes/accounts.ts` enforces the same scope rules, using the portal `account-scope` util, and filters `list` by the signed-in fake session. `jest/fakes/auth.ts` / `data.ts` add the synthetic sessions `superAdmin` (expanded), `adminVendor` (admin + officer + inspector) and `adminSweeper` (admin + streetSweeper).

## A.7 BUG-1: activation token stays in the URL

**Root cause** (verified in the installed `expo-router` SDK 58 source, not from memory):
- Expo Router parses the URL fragment into the focused route's `#` param (`node_modules/expo-router/build/fork/getStateFromPath-forks.js`, `parseQueryParams`: `params['#'] = hash.slice(1)`).
- It appends that param back on every state-to-URL sync (`build/fork/getPathFromState.js`: `if (allParams['#']) path += '#' + allParams['#']`).
- `read-activation-hash.web.ts` strips `window.location.hash` with `history.replaceState`, but the router's navigation state still holds `'#': 'token=<token>'`. The router's next URL write (initial linking commit, re-render, focus) puts the fragment back.
- So the token also sits in navigation state, and in `useLocalSearchParams()['#']`.
- The existing unit test stubs `window.history` and never mounts the router, which is why it passed.

**Fix (step A16):**
- Keep reading the token once into module memory, as today. Then clear it **in the router**: call `router.setParams({ '#': undefined })` from an effect on `ActivateScreen` once a fragment token was captured. If that does not drop the param in v58, use `router.replace('/activate')`. The cached token survives the remount because it is module state.
- Keep `history.replaceState` for the first paint.
- The screen must not read the token from `useLocalSearchParams`.
- Before choosing, the developer checks `router.setParams` semantics in the v58 Expo Router docs (`https://docs.expo.dev/versions/v58.0.0/sdk/router/`, linked from `https://docs.expo.dev/llms.txt`). They record the result in the implementation notes. The planner verified only the installed source, because there was no web access.

**Required reproduction test** (it must fail on the current code before the fix; the developer records the red run in the notes):
- `src/screens/shared/Activate/__tests__/activate-fragment.router.test.tsx` renders the **real** router with `renderRouter(appRoutes(), { initialUrl: '/activate#token=<T>' })`. It does not mock `read-activation-hash`; it uses the real web module with jsdom's real `window.location` / `history`, via `@jest-environment jsdom` or a `jest-expo/web` project, whichever the installed `jest-expo` supports. After the screen settles and after a later re-render (typing in the password field), it asserts:
  1. the router state has no `#` param (`screen.getSearchParams()`, or a probe reading `useGlobalSearchParams()`, has no `'#'` key)
  2. the router's current path (`screen.getPathnameWithParams()`, or `getPathFromState` of the root state) contains no `token=`
  3. `window.location.href` does not contain `#token=`
  4. `checkActivation` (fake) was still called once with `<T>`
- If the jsdom variant cannot drive the router's web history in Jest, assertions 1, 2 and 4 are still mandatory (they reproduce the root cause), and assertion 3 moves to the browser check in UA54.

## A.8 Verifier changes

- `services/auth.ts`: `AccountRole` and `ACCOUNT_ROLES` gain `superAdmin`, `ROLE_LABELS.superAdmin = 'Super Admin'`, and `rolesFromClaims` picks it up. Labels collapse through a `displayRoles` helper (the same rule as the portal).
- **Routing has no code change.** An expanded Super Admin has `inspector` and `officer` claims, so `canScan` is true and they get the Scanner. A scoped Admin is routed by their module roles: admin + inspector or officer → Scanner; admin + streetSweeper or ccto only → `/home`. A token with only `superAdmin: true` (not expanded) gets `/home`. That is the intended "no implicit power" behavior, and the server denies scan callables for it anyway.
- PIN activation and sign-in for Super Admins need no change.

## A.9 Emulator verification for Amendment A (manual, for the UI/QA engineer)

Same environment as above. Use synthetic `@example.test` users only.
1. `npm run build` in `citypass-backend/functions/`.
2. `npm run migrate-admin-tiers` (dry run): it lists `qa-admin` and `qa-adminonly` as promote candidates and writes nothing. Then run `--apply`. Firestore shows both with all 6 roles and `adminGrantedBy: 'migration'`, and the Auth claims show all 6 as `true`. A second `--apply` reports nothing to do.
3. Sign in as `qa-adminonly` (now a Super Admin): you land on `/vendors`, and the sidebar has Vendor Workflows and User Accounts. In New account, the Administration group shows Super Admin and Admin. Tick Super Admin: every box is checked and disabled. Untick it: the earlier selection returns.
4. As the Super Admin, create `qa-admin-vendor@example.test` with Admin + Inspector + Officer, and `qa-admin-sweeper@example.test` with Admin + Street Sweepers. Activate both on the web.
5. Sign in as `qa-admin-vendor`: you land on `/vendors`. The list shows only accounts whose roles are within Inspector/Officer: no Street Sweeper, CCTO, Admin or Super Admin rows, and not their own row. In New account, Super Admin is absent, Admin is disabled, and Street Sweepers and CCTO are disabled.
6. Sign in as `qa-admin-sweeper`: you land on `/accounts`. Only Street-Sweeper-only accounts are listed, and the Vendor Management boxes are disabled.
7. BUG-1: open a fresh activation link signed out. Run `location.href` in the console right after load, after 4 s, and after typing in the password field. Each time it ends in `/activate` with no `#token=`.

## A.10 Open questions (defaults apply unless the orchestrator says otherwise)

- **AQ1. Does a scoped Admin see their own row?** Default: **no**. It has `admin`, so it is outside their scope, and they could not edit it anyway.
- **AQ2. Should a scoped Admin see the Admin checkbox at all?** Default: **shown and disabled**, with a hint. Decision 4 hides only Super Admin from non-Super Admins.
- **AQ3. Can a scoped Admin see legacy accounts with no `roles`?** Default: **no**. Only Super Admins can see them.
- **AQ4. Out-of-scope error code.** Default: `permission-denied` + `reason: 'out-of-scope'`. A `not-found` that hides existence is not used: uids are random, and `createAccount` already reveals a taken email with `already-exists`.
- **AQ5. Deploy order.** Backend, portal and migration ship together. An old cached portal bundle that sends `roles` without `admin` would demote an Admin under the new full-set semantics. Only Super Admins can do that, and the effect is visible. Noted as a deploy risk, with no compatibility shim.

## A.11 Affected areas

- **Backend:**
  - `lib/roles.ts` (vocabulary, `expandRoles`; the keep-admin helpers are removed)
  - new `lib/account-scope.ts`
  - `lib/auth.ts` (`requireAccountManager`)
  - `lib/types.ts` (`adminGrantedBy/At`)
  - `accounts/input.ts`, `list-accounts.ts`, `create-account.ts`, `update-account.ts`, `set-account-active.ts`, `regenerate-activation.ts`
  - `scripts/grant-officer.ts`, new `scripts/migrate-admin-tiers.ts`, `package.json` script
  - `firestore.rules` / `storage.rules`: header comments only
  - README
- **Portal:**
  - types (`services/auth.ts`, `firebase/dto.ts`, `services/accounts.ts`, `accounts.firebase.ts`)
  - `utils/roles.ts`, new `utils/account-scope.ts`, `utils/account-form.ts`
  - `RoleChecklist`, `AccountFormDialog`, `AccountRow`, `UserAccountsScreen`
  - `OfficerFooter` (labels)
  - `ActivateScreen` + `read-activation-hash.web.ts` (BUG-1, labels)
  - fakes and tests
- **Verifier:** `services/auth.ts` (roles, labels), any role-label consumer (`NoModules`, `Login` PIN welcome, if it shows roles), and tests.
- **Navigation:** no code change in either app. Behavior is asserted by tests.

## A.12 Dependencies and risks

- **Packages:** none. **Native / dev build:** no new native code.
- **Risks:**
  - **The expansion invariant drifts** through manual console edits. Mitigated by UA44/UA45 ("superAdmin alone grants nothing") and UA46 (a single write path).
  - **New module roles later** need `migrate-admin-tiers --apply` (the re-expand pass). Documented in the README.
  - **Stale caller claims.** An Admin whose modules shrank still holds old claims for up to 1 hour. The doc intersection in `requireStaff` makes scope follow the doc at once (UA43).
  - **Scope check race.** The target's roles are read inside the transaction that writes. The caller's scope is read just before. A concurrent demotion of the caller is honored on their next call, which is acceptable.
  - **BUG-1 fix.** It depends on Expo Router `#` param behavior. The required router-level test pins it, so a future SDK change is caught.
  - **Portal session after promotion.** A promoted user who is already signed in keeps their old session roles until they sign in again. The portal's existing force-refresh on `permission-denied` helps.

## A.13 Implementation steps

### Backend (`citypass-backend/functions/`)
- **A1. Role vocabulary.** In `src/lib/roles.ts`:
  - add `superAdmin`, `MODULE_ROLES`, `TIER_ROLES`, `GRANTABLE_ROLES` (= `ACCOUNT_ROLES`), `isGrantableRole`, `expandRoles`
  - remove `mergeAssignedRoles` and the keep-admin `claimsFromRoles` (callers move to `claimsForAccount(expandRoles(...))`)

  Update `test/unit/roles.test.ts` (UA34).
- **A2. Scope + guard.**
  - New `src/lib/account-scope.ts` (`AccountScope`, `scopeOf`, `canManage`, `canGrant`, `outOfScope()` HttpsError).
  - `src/lib/auth.ts`: `requireAccountManager`.
  - New `test/unit/account-scope.test.ts` (UA35), and extend `test/unit/auth.test.ts`.
- **A3. Input parsing.** `src/accounts/input.ts`:
  - roles are any `GrantableRole`, deduplicated and expanded
  - `admin` without a module role gives `fieldErrors.roles` "Select at least one module for this admin"
  - drop the `adminRole` message

  Update `test/unit/account-input.test.ts`.
- **A4. Types.** `src/lib/types.ts`: `AccountDoc.adminGrantedBy?`, `adminGrantedAt?`.
- **A5. `listAccounts` + `regenerateActivation`.** Switch to `requireAccountManager`. List filters by `canManage`. Regenerate checks `canManage` on the doc read inside the transaction.
- **A6. `createAccount`.** `requireAccountManager`, then `canGrant` **before** `authUserFor`. Write `expandRoles` roles, use `claimsForAccount`, and set the audit fields when a tier is added.
- **A7. `updateAccount`.**
  - Inside the transaction: `canManage(target)` and `canGrant(newRoles)`.
  - A caller removing their own tier → `failed-precondition`.
  - Roles are expanded. `removed` now includes tiers. Audit fields are set.
  - Claims go through `claimsForAccount`.
- **A8. `setAccountActive`.** `canManage` on the doc read inside the transaction, for both directions. Reactivation applies `claimsForAccount(expandRoles(doc.roles))`.
- **A9. CLI.**
  - `scripts/grant-officer.ts`: `--role officer|inspector|admin|superAdmin`; `superAdmin` expands claims and doc roles; tier grants stamp `adminGrantedBy: 'cli'`; warn when an admin has no module role. Update the usage comment.
- **A10. Migration script.** `scripts/migrate-admin-tiers.ts` plus a `package.json` script (A.5). It reuses `scripts/lib/args.ts` and `project.ts`.
- **A11. Rules.** No functional change to `firestore.rules` or `storage.rules`. Update the header comments to say a Super Admin has every role claim expanded and that `superAdmin` alone grants nothing. Extend `test/emulator/rules.test.ts` (UA45).
- **A12. Emulator tests.**
  - `test/emulator/helpers.ts`: `Claims.superAdmin`, and an `expandedSuperAdmin(uid)` fixture helper.
  - New `test/emulator/account-scope.test.ts` with the scope matrix (UA38–UA43).
  - Extend `test/emulator/accounts.test.ts` for the changed UA4/UA5 behavior.
  - Extend `test/emulator/callables.test.ts` for the super-admin pass-through and the "superAdmin alone" denial (UA44).
  - CLI and migration checks on throwaway emulator users (UA36, UA37).
- **A13. README.**
  - Authorization: roles table with Super Admin and Admin rows, the expansion rule, the scope rules, and that "`superAdmin` alone grants nothing".
  - Callable rows for the five account callables: who, scope, `out-of-scope`.
  - Data model: `adminGrantedBy/At`.
  - "Grant an officer, inspector or admin": `--role superAdmin`, which bootstraps the first Super Admin.
  - New "Migrate admin tiers" section: dry-run, `--apply`, rerun after adding a role.
  - Deploy step: run the migration with the functions deploy.

### Portal (`citypass-portal/`)
- **A14. Types + utils.**
  - `services/auth.ts`, `services/firebase/dto.ts`: `superAdmin`, `ModuleRole`, `GrantableRole`.
  - `utils/roles.ts`: label, `displayRoles`, module and tier lists; tree helpers take an `enabled` set.
  - New `utils/account-scope.ts`.
  - `utils/account-form.ts`: the admin-needs-module rule.
  - Unit tests.
- **A15. Checklist + dialog + list.**
  - `RoleChecklist`: the Administration group, the Super Admin implication with restore, scope disabling, `lockTiers`, hints.
  - `AccountFormDialog`: the scope prop and the expanded payload.
  - `AccountRow`: `displayRoles`.
  - `UserAccountsScreen`: compute the scope from the session, the own-row lock, the New account disabled state.
  - `accounts.firebase.ts`: the `out-of-scope` mapping.
  - `OfficerFooter` / `ActivateScreen`: `displayRoles`.
- **A16. BUG-1 fix.**
  - `ActivateScreen`: clear the router `#` param after capture (A.7).
  - `read-activation-hash.web.ts`: keep the in-memory token and the `replaceState`.
  - Add `__tests__/activate-fragment.router.test.tsx` and run it red before the fix. Keep `read-activation-hash.web.test.ts`.
- **A17. Fakes + component tests.**
  - `jest/fakes/accounts.ts` (scope-aware), `jest/fakes/auth.ts` / `data.ts` (the new sessions).
  - Tests: `RoleChecklist.scope.test.tsx`, `UserAccountsScreen.scope.test.tsx`, and an extended `role-routing.test.tsx`.
  - Existing tests change only where UA17 or UA22 are superseded.

### Verifier (`citypass/`)
- **A18. Roles.**
  - `services/auth.ts`: `superAdmin`, label, `rolesFromClaims`, `displayRoles`.
  - Update `services/__tests__/auth.test.ts`.
  - Extend `navigations/__tests__/role-routing.test.tsx` (UA55).

### Verification
- **A19. Run all checks** (UA56). This includes the emulator suite, both apps' Jest, tsc, lint, web export and expo-doctor.
- **A20. Update `implementation-notes.md`** with an "Amendment A" section: commands, the red-then-green BUG-1 run, the Expo Router docs check, and any deviations.

## A.14 Acceptance criteria (Amendment A)

### Backend
- **UA34 (unit test). Role expansion.**
  - `ACCOUNT_ROLES` includes `superAdmin`.
  - `expandRoles(['superAdmin'])` and `expandRoles(['superAdmin','ccto'])` both equal `ACCOUNT_ROLES`.
  - `expandRoles` is idempotent and leaves sets without `superAdmin` unchanged (normalized, deduplicated, stable order).
  - `claimsForAccount(expandRoles(['superAdmin']), { team: 'x', officer: false })` sets every role in `ACCOUNT_ROLES` to `true` and keeps `team`.
  - The test iterates `ACCOUNT_ROLES`, so a newly added role is covered without editing it.
- **UA35 (unit test). Scope truth table.** Given the scopes `super`, `adminVendor` (modules officer + inspector) and `adminSweeper` (modules streetSweeper), then `canManage` and `canGrant` return exactly:

  | Target / request roles | super | adminVendor | adminSweeper |
  | --- | --- | --- | --- |
  | `[inspector]` | yes | yes | no |
  | `[officer, inspector]` | yes | yes | no |
  | `[streetSweeper]` | yes | no | yes |
  | `[ccto]` | yes | no | no |
  | `[inspector, streetSweeper]` | yes | no | no |
  | `[admin, inspector]` | yes | no | no |
  | `ACCOUNT_ROLES` (super admin) | yes | no | no |
  | `[]` (legacy, no roles) | yes | no | no |

  `scopeOf` returns null for module-only roles, `{ tier: 'admin', modules }` for `admin` + modules, and `{ tier: 'super' }` whenever `superAdmin` is present.
- **UA36 (CLI, emulators). Super Admin grant.** Given a throwaway user with claims `{ inspector: true, team: 'north' }`:
  - `npm run grant-officer -- --email <e> --role superAdmin` sets every role in `ACCOUNT_ROLES` to `true` and keeps `team`
  - the doc `roles` contains all 6, with `active: true` and `adminGrantedBy: 'cli'`
  - `--role admin` on another user adds `admin` and stamps `adminGrantedBy: 'cli'`
  - `--role superadmin` (wrong case) exits 1 with a message listing `officer, inspector, admin, superAdmin`
- **UA37 (script, emulators). Migration.** Given:
  - L1: a legacy admin (claims `{ admin, officer }`, doc roles `['officer','admin']`, no `adminGrantedBy`)
  - L2: a deactivated legacy admin (no role claims, doc roles `['admin']`)
  - P: a post-amendment Admin (`adminGrantedBy: <uid>`)
  - S: a Super Admin missing `ccto`

  then:
  - the dry run lists L1, L2 and S, and Firestore and Auth are byte-for-byte unchanged
  - `--apply` gives L1 all 6 roles in doc and claims, and gives L2 all 6 doc roles but **no** claims
  - `--apply` leaves P untouched and gives S `ccto` in doc and claims
  - a second `--apply` changes nothing and reports 0 updates
  - without emulator env vars and without `--live`, the script exits 1
- **UA38 (emulator test). `listAccounts` scope.** Given fixtures `SA` (Super Admin, expanded), `AV` (admin + officer + inspector), `AS` (admin + streetSweeper), and targets `T_insp` [inspector], `T_offInsp` [officer, inspector], `T_sweep` [streetSweeper], `T_ccto` [ccto], `T_mixed` [inspector, streetSweeper], `T_admin` [admin, inspector], `T_super` (expanded), and `T_legacy` (no `roles`), then the returned uid sets are exactly:
  - `SA` → all fixtures, including `SA`, `AV`, `AS` and `T_legacy`
  - `AV` → `{T_insp, T_offInsp}`
  - `AS` → `{T_sweep}`
- **UA39 (emulator test). `createAccount` scope.**
  - `SA` succeeds with `[ccto]`, `[admin, streetSweeper]` (claims include `admin`, `adminGrantedBy = SA`) and `[superAdmin]` (doc roles and claims = all 6).
  - `SA` with `[admin]` alone fails with `invalid-argument`, `fieldErrors.roles`.
  - `AV` succeeds with `[inspector]` and `[officer, inspector]`.
  - `AV` with `[streetSweeper]`, `[inspector, ccto]`, `[admin, inspector]` or `[superAdmin]` fails with `permission-denied`, `details.reason: 'out-of-scope'`.
  - `AS` succeeds with `[streetSweeper]` and fails `out-of-scope` with `[ccto]`.
  - For every denied call, no Auth user exists for the email afterwards and no `officers` or `activationTokens` doc was written.
- **UA40 (emulator test). `updateAccount` scope.**
  - `AV` on `T_insp` → `[officer]` succeeds, and the claims become `{ officer: true }`.
  - `AV` on `T_insp` → `[streetSweeper]` or `[admin, inspector]` fails `out-of-scope`, and the doc and claims are unchanged.
  - `AV` on `T_sweep`, `T_admin` or `T_super`, even with a name-only change, fails `out-of-scope`.
  - `AS` on `T_sweep` → `[streetSweeper]` with a new name succeeds. `AS` on `T_insp` fails.
  - `SA` on `T_insp` → `[admin, inspector]` succeeds. `SA` on `T_super` → `[officer]` succeeds: the doc roles and claims are exactly officer, and the refresh tokens are revoked (`tokensValidAfterTime` advanced).
- **UA41 (emulator test). `setAccountActive` scope.**
  - `AV` deactivates and then reactivates `T_offInsp`. `AV` gets `out-of-scope` for both directions on `T_sweep`, `T_admin` and `T_super`.
  - `AS` deactivates `T_sweep` and gets `out-of-scope` on `T_insp`.
  - `SA` deactivates `T_super`, which strips all 6 claims, including `superAdmin`. Reactivating restores all 6.
  - `SA` deactivating itself still fails with `failed-precondition`.
- **UA42 (emulator test). `regenerateActivation` scope.**
  - `AV` regenerates for `T_insp`. `AV` gets `out-of-scope` for `T_sweep`, `T_admin` and `T_super`, and their live token docs are not revoked.
  - `AS` regenerates for `T_sweep` and gets `out-of-scope` for `T_insp`.
  - `SA` regenerates for every target.
- **UA43 (emulator test). Tier lifecycle and stale tokens.**
  - After `SA` grants `admin` + `streetSweeper` to a user U, U calls `listAccounts` with a refreshed token and gets the `AS`-shaped scope.
  - When `SA` then removes `admin` from U, U's next `listAccounts` call with the **old** ID token fails with `permission-denied`, and U's refresh tokens are revoked.
  - When `AV`'s doc loses `inspector` (an `SA` update), `AV`'s next call with the old token no longer lists `T_insp` and fails `out-of-scope` on it.
  - `SA` removing its own `superAdmin` or `admin` fails with `failed-precondition`, and nothing changes.
  - Every scope denial in UA38–UA43 has the same message, "You can't manage this account."
- **UA44 (emulator test). A Super Admin passes every role check; `superAdmin` alone passes none.**
  - An expanded `SA` succeeds on `issueVendor`, `updateVendor`, `peekNextVendorId`, `regenerateVendorQr`, `verifyPass`, `lookupPass` and `recordScanAction`.
  - `getOfficerProfile` returns all 6 roles.
  - A user with claims `{ superAdmin: true }` and doc roles `['superAdmin']` (not expanded) gets `permission-denied` on `issueVendor` and `verifyPass` and on every account callable.
  - All UA1–UA12 assertions still pass, except the superseded parts of UA4 and UA5.
- **UA45 (rules test).**
  - An expanded Super Admin context can read `vendors/*` and `associations/*`, can read `vendor-photos/**`, and can upload a valid photo.
  - It is still denied on `activationTokens/*` and `staffDevices/*`, and on writes to `officers/*`.
  - A `{ superAdmin: true }`-only context and an `admin` + `streetSweeper` context are denied on `vendors`, `associations` and `vendor-photos`.
  - An `admin` + `officer` context with an active doc can read `vendors`.
  - Every existing rules assertion holds, and `firestore.rules` / `storage.rules` differ only in comments.
- **UA46 (code check).**
  - Each of the five account callables calls `requireAccountManager`, and none calls `requireAdmin`.
  - In `create-account.ts`, the scope check comes before `authUserFor(`.
  - Every role write in `src/accounts/` and `scripts/` goes through `expandRoles`.
  - `grep -rn superAdmin functions/src` matches only `lib/roles.ts`, `lib/account-scope.ts`, `lib/types.ts` and `accounts/input.ts`. No callable or rule special-cases `superAdmin`.
  - No new `logger.` call logs a token, password or PIN.

### Portal (web)
- **UA47 (component test). Super Admin viewer.** Given the `superAdmin` session and the create dialog:
  - an "Administration" group shows "Super Admin" and "Admin" above "Vendor Management"
  - ticking Super Admin makes every other checkbox `aria-checked="true"` and `aria-disabled="true"`, and shows "Super Admins have every module and can manage all accounts."
  - after ticking Street Sweepers, then ticking and unticking Super Admin, only Street Sweepers is checked again
  - saving with Super Admin ticked calls the fake `create` with roles equal to all 6
  - the UA17 tree behaviors (tri-state parent, independent Street Sweepers and CCTO) still hold
- **UA48 (component test). Scoped Admin viewer.**
  - Given the `adminVendor` session: there is no "Super Admin" checkbox; "Admin" is disabled with "Only a Super Admin can grant Admin"; Street Sweepers and CCTO Personnel are disabled and unchecked with "Not in your access"; ticking "Vendor Management" checks Inspector and Officer.
  - Given the `adminSweeper` session: Vendor Management, Inspector, Officer and CCTO Personnel are disabled, the parent cannot be toggled, and Street Sweepers toggles.
- **UA49 (component test). Validation and own row.**
  - A Super Admin ticking only Admin and saving sees "Select at least one module for this admin", and `create` is not called.
  - Editing their own row, a Super Admin sees Super Admin and Admin disabled with "You can't change your own administration access.", the row has no Deactivate, and a name change saves.
- **UA50 (component test). List and errors.**
  - With the scope-aware fake, the `adminVendor` session's list shows only the in-scope fixtures (the UA38 sets), and the `superAdmin` session shows all of them.
  - A Super Admin row shows exactly one role badge, "Super Admin". An Admin row shows "Admin" plus its module badges.
  - A server `permission-denied` `out-of-scope` on save shows "You can't manage this account." in the dialog banner and keeps the entered values.
  - A session with an empty scope shows "New account" disabled with "You have no modules to assign".
- **UA51 (component test). Routing without code change.**
  - `superAdmin` session: lands on `/vendors`, and the sidebar shows Vendor Workflows and User Accounts.
  - `adminSweeper`: lands on `/accounts`, has no Vendor Workflows, `/vendors` redirects to `/home`, and the vendor list query never runs.
  - `adminVendor`: lands on `/vendors` with User Accounts.
  - A `{ superAdmin }`-only session (not expanded): `/accounts` redirects to `/home`.
  - UA15 and UA16 still pass.
- **UA52 (component test). Labels.**
  - The Activate screen shows a single "Super Admin" badge for a preview whose roles are all 6.
  - `OfficerFooter` shows "Super Admin" for that session.
- **UA53 (unit test). Error mapping.** `toAccountsError` maps `permission-denied` with `details.reason: 'out-of-scope'` to `not-allowed` with "You can't manage this account.", and any other `permission-denied` to the existing message.
- **UA54 (router test + browser check). BUG-1 fixed** (supersedes the `history.replaceState` bullet of UA22):
  - Given `renderRouter` with `initialUrl: '/activate#token=<T>'` and the real `read-activation-hash` web module, after the screen settles and after the user types in Password:
    - the router's search params have no `'#'` key
    - the router's current path contains no `token=`
    - the fake `checkActivation` was called once with `<T>`
    - where the environment drives the real browser history, `window.location.href` contains no `#token=`
  - The implementation notes record this test failing against the pre-fix code.
  - **Browser:** signed out, open a fresh link at `http://localhost:<port>/activate#token=…`. `location.href` ends in `/activate` with no fragment right after load, after 4 s, after typing in Password, and after a successful redeem and redirect. The rest of UA22 still passes.

### Verifier
- **UA55 (unit + component test).**
  - `rolesFromClaims` returns `superAdmin` when the claim is set, and `ROLE_LABELS.superAdmin` is "Super Admin".
  - Expanded Super Admin claims → `/` reaches the Scanner tabs.
  - `{ admin, streetSweeper }` → `/home` ("No modules available yet").
  - `{ admin, inspector }` → Scanner.
  - `{ superAdmin }` only → `/home`.
  - Every existing Verifier test passes.

### Quality gates
- **UA56.**
  - The UA32 checks all pass again in this cycle, including the new suites.
  - The migration and CLI checks (UA36, UA37) ran against throwaway emulator users, which were deleted afterwards.
  - `README.md` Authorization lists Super Admin and Admin, the expansion rule, the scope rules, `out-of-scope`, the `superAdmin` CLI role and the migration script.
  - UA33 still holds: no deploys, no commits, no real data or secrets.

## A.15 Expected changed files (Amendment A)

### citypass-backend
- `citypass-backend/README.md`
- `citypass-backend/firestore.rules` (comments only)
- `citypass-backend/storage.rules` (comments only)
- `citypass-backend/functions/package.json` (`migrate-admin-tiers` script)
- `citypass-backend/functions/scripts/grant-officer.ts`
- `citypass-backend/functions/scripts/migrate-admin-tiers.ts` (new)
- `citypass-backend/functions/src/lib/roles.ts`
- `citypass-backend/functions/src/lib/account-scope.ts` (new)
- `citypass-backend/functions/src/lib/auth.ts`
- `citypass-backend/functions/src/lib/types.ts`
- `citypass-backend/functions/src/accounts/input.ts`
- `citypass-backend/functions/src/accounts/list-accounts.ts`
- `citypass-backend/functions/src/accounts/create-account.ts`
- `citypass-backend/functions/src/accounts/update-account.ts`
- `citypass-backend/functions/src/accounts/set-account-active.ts`
- `citypass-backend/functions/src/accounts/regenerate-activation.ts`
- `citypass-backend/functions/src/accounts/store.ts` (only if the claim helpers move here)
- `citypass-backend/functions/test/unit/roles.test.ts`
- `citypass-backend/functions/test/unit/account-scope.test.ts` (new)
- `citypass-backend/functions/test/unit/auth.test.ts`
- `citypass-backend/functions/test/unit/account-input.test.ts`
- `citypass-backend/functions/test/emulator/helpers.ts`
- `citypass-backend/functions/test/emulator/account-scope.test.ts` (new)
- `citypass-backend/functions/test/emulator/accounts.test.ts`
- `citypass-backend/functions/test/emulator/callables.test.ts`
- `citypass-backend/functions/test/emulator/rules.test.ts`

### citypass-portal
- `citypass-portal/src/services/auth.ts`
- `citypass-portal/src/services/firebase/dto.ts`
- `citypass-portal/src/services/accounts.ts`
- `citypass-portal/src/services/accounts.firebase.ts`
- `citypass-portal/src/utils/roles.ts`
- `citypass-portal/src/utils/account-scope.ts` (new)
- `citypass-portal/src/utils/account-form.ts`
- `citypass-portal/src/screens/admin/UserAccounts/RoleChecklist/RoleChecklist.tsx` (+ `styles.ts`)
- `citypass-portal/src/screens/admin/UserAccounts/AccountFormDialog/AccountFormDialog.tsx`
- `citypass-portal/src/screens/admin/UserAccounts/AccountRow/AccountRow.tsx`
- `citypass-portal/src/screens/admin/UserAccounts/UserAccountsScreen.tsx`
- `citypass-portal/src/screens/admin/UserAccounts/__tests__/RoleChecklist.scope.test.tsx` (new)
- `citypass-portal/src/screens/admin/UserAccounts/__tests__/UserAccountsScreen.scope.test.tsx` (new)
- `citypass-portal/src/screens/admin/UserAccounts/__tests__/UserAccountsScreen.test.tsx`, `RoleChecklist.a11y.test.tsx` (UA17 supersession only)
- `citypass-portal/src/screens/shared/Activate/ActivateScreen.tsx`
- `citypass-portal/src/screens/shared/Activate/read-activation-hash.web.ts`
- `citypass-portal/src/screens/shared/Activate/__tests__/activate-fragment.router.test.tsx` (new)
- `citypass-portal/src/navigations/PortalNavigator/OfficerFooter/OfficerFooter.tsx`
- `citypass-portal/src/navigations/__tests__/role-routing.test.tsx`
- `citypass-portal/src/services/__tests__/accounts.firebase.test.ts`
- `citypass-portal/src/utils/__tests__/roles.test.ts`, `account-form.test.ts`, `account-scope.test.ts` (new)
- `citypass-portal/jest/fakes/accounts.ts`, `jest/fakes/auth.ts`, `jest/fakes/data.ts`
- `citypass-portal/package.json` (only if a `jest-expo/web` project or `jsdom` environment entry is needed for the BUG-1 test; no new dependency)

### citypass (Verifier)
- `citypass/src/services/auth.ts`
- `citypass/src/services/__tests__/auth.test.ts`
- `citypass/src/navigations/__tests__/role-routing.test.tsx`
- `citypass/jest/fakes/auth.ts`, `citypass/jest/fakes/data.ts` (Super Admin and scoped Admin sessions)
- Role-label consumers only if they render roles (for example `citypass/src/screens/shared/NoModules/`)

### Docs
- `citypass-portal/docs/features/user-accounts-role-access/feature-plan.md` (this amendment)
- `citypass-portal/docs/features/user-accounts-role-access/implementation-notes.md` (Amendment A section, step A20)
