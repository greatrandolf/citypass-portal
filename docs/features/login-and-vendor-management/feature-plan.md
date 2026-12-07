# Feature plan: login-and-vendor-management

## Request
Replace the default Expo template with a CityPass Cebu officer portal: a branded login screen (mock auth behind a typed service), a protected portal shell (sidebar on wide screens, menu sheet on phones), and the "Vendor Registration & ID Issuance" screen from `ui-ux/vendor-management/code.html`. That screen has a validated registration form, a selectable batch queue, a live printable ID card with a real scannable QR code, XLS/CSV import, printing, and a vendor pass detail route. It runs on web (server output), iOS and Android. Firebase is out of scope. Auth and vendor data go behind swappable service interfaces backed by in-memory mocks with seed fixtures.

## Amendment C — Signed, scanner-verifiable QR (user request, 2026-11-25)
The separate `citypass/` app is the QR **scanner**: it must tell whether a pass is valid, expired, tampered with, revoked, or not registered. A plain-text QR can be forged, so:
- The backend signs every vendor pass: `qrToken = CP1.<base64url JSON {v:1,kid,t:'vendor',id,exp,iat}>.<base64url Ed25519 signature>` (private key in Firebase secret `QR_SIGNING_PRIVATE_KEY`; dev key in git-ignored `functions/.secret.local`). Stored on `vendors/{id}.qrToken`.
- Callable `verifyPass({token})` (claim `officer` or `inspector`) returns `valid | expired | tampered | not-registered | revoked | mismatch` + vendor summary, and logs to `scans/`. `regenerateVendorQr({vendorId})` reissues a token.
- **Portal (Phase B2):** the ID card QR encodes the vendor's `qrToken`. An unsaved draft has no token, so the preview shows the placeholder "QR is generated when the ID is issued" instead of a QR. Print HTML uses the same token.
- **AC22′ (replaces AC22):** For an issued vendor, the on-screen and printed QR decode to exactly its `qrToken`; `verifyPass` on that text returns `valid` (emulator test). Changing any character returns `tampered`. Drafts show the placeholder. QR stays black-on-white with a quiet zone.
- **AC51:** backend unit + emulator tests cover each `verifyPass` status and permission-denied for users without `officer`/`inspector`.
- Out of scope here: the scanner app itself (`citypass/`).

## Amendment B — Firebase backend in `citypass-backend/` (user request, 2026-11-25)
The user asked to implement the backend in `/Users/fullscale/Desktop/cp-agents/citypass-backend` on Firebase project `citypass-29c3b` (Firebase CLI is logged in and can see it; its Firestore location is not set yet, so Firestore has never been created). Vendor data moves from the in-memory mock to Firestore + Cloud Functions. This section wins over earlier text about vendor persistence (Open question 2, "Vendor data stays in memory").

**Phase B1 — backend only (`citypass-backend/`), can run while app QA is in progress:**
- `firebase.json`: add `firestore` (rules + indexes), `storage` (rules), and emulators `auth` 9099, `firestore` 8080, `storage` 9199, `functions` 5001, UI 4000, `singleProjectMode`.
- **Data model (Firestore):**
  - `officers/{uid}`: `{ name, email, desk, deskPrinter, active: boolean, createdAt }` — officer profile shown in the portal footer and printer badge.
  - `vendors/{vendorId}` (doc ID = `CEB-VND-YYYY-NNNN`): `{ id, fullName, fullNameKey (lower-cased, trimmed), sector, stall, stallKey, contactNumber, expiryDate (YYYY-MM-DD), photoPath (Storage path | null), issuedAt (Timestamp), issuedBy (uid), source: 'manual'|'import'|'seed', importName? }`.
  - `counters/vendor-{YYYY}`: `{ last: number }` — sequence per year.
- **Authorization:** only officers may use the portal. An officer = Firebase Auth user with custom claim `officer: true` AND an `officers/{uid}` doc with `active: true`. Provide an admin script `functions/scripts/grant-officer.ts` (npm script `grant-officer -- --email <email> [--name ...] [--desk ...] [--printer ...]`) that uses firebase-admin to set the claim and upsert the officer doc; it works against the emulators (env `FIRESTORE_EMULATOR_HOST`/`FIREBASE_AUTH_EMULATOR_HOST`) or the live project with Application Default Credentials. It must never take or store a password.
- **Cloud Functions (v2, region `asia-southeast1`, TypeScript, `onCall` with `enforceAppCheck: false`)** — each checks `request.auth` and the `officer` claim, validates input server-side (same rules as AC17: name 2–80 letters/space/.'-, sector in the 4 sectors, stall 1–20, PH mobile `09XXXXXXXXX`/`+639XXXXXXXXX` normalized, expiry real date strictly after today in Asia/Manila), and returns typed results / `HttpsError` codes (`unauthenticated`, `permission-denied`, `invalid-argument`, `already-exists` for duplicate name+sector+stall, `resource-exhausted` for sequence > 9999, `internal`):
  - `issueVendor(input)` → transaction: duplicate check on `fullNameKey+sector+stallKey`, increment `counters/vendor-{year}`, create vendor doc → returns the vendor.
  - `importVendors({ sourceName, rows: ImportRow[] })` → max 500 rows; validates each, skips invalid/duplicate rows with `{row, reason}`, issues IDs for valid rows in one or more transactions → `{ created, skipped, sourceName }`.
  - `setVendorPhoto({ vendorId, photoPath })` → verifies the vendor exists and the Storage object exists under `vendor-photos/{vendorId}/`, sets `photoPath`.
  - `getOfficerProfile()` → returns the caller's officer doc (or `permission-denied`).
  - `peekNextVendorId()` → returns the next ID for the current year (informational; the real ID is assigned in `issueVendor`).
  - Keep the existing `health` HTTP function.
- **Security rules:**
  - Firestore: officers (claim `officer == true`) can `read` `vendors/*` and their own `officers/{uid}`; **all client writes denied** (writes only through Functions/Admin). `counters/*` no client access.
  - Storage: officers can read `vendor-photos/**`; officers can write `vendor-photos/{vendorId}/{file}` only for `image/(jpeg|png)` under 2 MB. Everything else denied.
- **Indexes:** composite index if needed for the duplicate check query; vendors list ordered by `id`.
- **Seed:** `functions/scripts/seed-emulator.ts` loads the 4 reference vendors (AC25 data) into the **emulator only** (refuse to run unless `FIRESTORE_EMULATOR_HOST` is set).
- **Tests:** Jest (or the Firebase-recommended runner) in `functions/`: unit tests for validation/ID sequencing; rules tests with `@firebase/rules-unit-testing` and integration tests for the callables against the emulators (`firebase emulators:exec --only auth,firestore,storage,functions "npm test"`). Scripts: `build`, `lint` (tsc --noEmit), `test`, `test:emulator`.
- README: data model, how to run emulators, how to grant an officer, how to deploy (and that deploying Functions requires the Blaze plan and that Firestore must first be created in the console, region suggestion `asia-southeast1`).
- **No deploy.** Do not run `firebase deploy`, create the Firestore database, or change anything in the live project. The orchestrator asks the user first.

**Phase B2 — app integration (`citypass-portal/`), after the current QA pass:** `src/services/vendors.firebase.ts` implementing `VendorService` with Firestore reads (`vendors` ordered by id) and `httpsCallable` for writes (region `asia-southeast1`), photos uploaded to Storage then `setVendorPhoto`, and `photoUri` resolved via `getDownloadURL` (print HTML embeds a data URI fetched at print time). Officer profile from `getOfficerProfile` (replaces the default profile constant in Amendment A; a signed-in user without the officer claim sees "This account is not authorized for the CityPass portal." and is signed out). In development, connect to emulators when `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`. Map `HttpsError` codes to `VendorError` (`already-exists`→`duplicate`, `invalid-argument`→`validation`, `resource-exhausted`→`sequence-exhausted`, `not-found`→`not-found`, else `unknown`).

**New ACs:**
- **AC45:** In the emulators, a user without the officer claim gets `permission-denied` from every callable and cannot read `vendors`; an officer can.
- **AC46:** `issueVendor` assigns sequential IDs per year under concurrency (two parallel calls never get the same ID), rejects duplicates with `already-exists`, and rejects invalid input with `invalid-argument` (server-side validation matches AC17).
- **AC47:** `importVendors` returns created + skipped rows with reasons and rejects > 500 rows.
- **AC48:** Rules tests prove: no client writes to `vendors`/`officers`/`counters`; Storage accepts only officer image uploads ≤ 2 MB under `vendor-photos/`.
- **AC49:** `npm run build`, `npm run lint`, and `npm run test:emulator` pass in `citypass-backend/functions`; `firebase emulators:start` boots all configured emulators.
- **AC50 (Phase B2):** With emulators running and `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`, the portal signs in an emulator officer, lists seeded vendors from Firestore, issues a new vendor, uploads a photo, and imports a CSV — matching AC15–AC36 behavior.

## Amendment A — Firebase Authentication (user request, 2026-11-25) — supersedes mock auth
The user asked to switch login to **Firebase Authentication (email/password)** on project `citypass-29c3b`. Vendor data stays on the in-memory mock (unchanged). Where this section conflicts with anything below (Open question decisions, Architecture "Service boundary"/"Session persistence", AC2, AC4, AC6–AC8, AC10, AC11, AC42), **this section wins**.

**Config.** Firebase web config is in `citypass-portal/.env` as `EXPO_PUBLIC_FIREBASE_*` (public client identifiers, not secrets). Read them in `src/services/firebase/config.ts`; fail with a clear developer error if any is missing. Never hardcode them elsewhere. `citypass-backend/.firebaserc` default project is now `citypass-29c3b`. **No passwords or real user credentials anywhere in the repo** (code, fixtures, tests, docs).

**Implementation.**
- Install `firebase` (JS SDK, currently 13.x) with `npx expo install firebase`, plus whatever the Expo "Using Firebase" guide (JS SDK path) requires for React Native auth persistence (e.g. `@react-native-async-storage/async-storage` + `getReactNativePersistence`). Read https://docs.expo.dev/guides/using-firebase/ and the installed `firebase/auth` types before coding; follow any Metro config the guide requires.
- `src/services/firebase/app.ts`: single `initializeApp` (guard against re-init with `getApps()`). `src/services/firebase/auth.ts` (native) and `auth.web.ts` (web): `initializeAuth`/`getAuth` with the right persistence — native: React Native persistence on AsyncStorage; web: `browserLocalPersistence`. Must be SSR-safe for web `output: "server"` (no `window` access at import time on the server).
- `src/services/auth.firebase.ts` implements the existing `AuthService` contract: `signIn(email, password)` → `signInWithEmailAndPassword`; `signOut()` → `signOut(auth)`; `restoreSession()` resolves from the first `onAuthStateChanged` emission (wrap in a promise). Add `onSessionChange(listener)` to the `AuthService` interface so `AuthProvider` reacts to token expiry / sign-out in another tab; implement it in the mock too.
- `Session` comes from the Firebase user: `token` = ID token is NOT stored by the app (Firebase persists it); `officer` = `{ id: uid, name: displayName ?? email local-part, email, username: email, desk, deskPrinter }`. Desk and printer come from a default officer profile constant in `src/services/officer-profile.ts` ("Market Admin Desk", "Fargo DTC1250e") until profiles exist in Firestore. Remove the app's own 8-hour session store for the Firebase path (Firebase owns persistence/refresh); `session-storage(.web)` stays only for the mock.
- Error mapping (Firebase `error.code` → `AuthError`): `auth/invalid-credential`, `auth/wrong-password`, `auth/user-not-found`, `auth/invalid-email`, `auth/user-disabled` → `invalid-credentials` ("Incorrect email or password."; disabled may say "This account has been disabled."); `auth/too-many-requests` → new code `too-many-requests` ("Too many attempts. Wait a moment and try again."); `auth/network-request-failed` → `network`; anything else → `unknown`. Never show raw Firebase messages.
- `src/services/index.ts` exports the Firebase auth service by default. The mock stays for Jest and for an explicit opt-in `EXPO_PUBLIC_AUTH_MODE=mock` (documented in README) so the UI can be demoed offline. Under Jest, tests use the mock or mock `firebase/auth` at module level — no network calls in tests.
- Analytics from the pasted snippet: **not included** (getAnalytics is web-only and not needed for login). Note it in README as a follow-up.

**Login UI changes.** Field label becomes **"Email"** (keyboard type email, `autoComplete="email"`, `textContentType="username"`), validation: required ("Enter your email") and valid email ("Enter a valid email address"). Password `autoComplete="current-password"`. Remove the "username" wording everywhere. Error banner text per the mapping above.

**Revised ACs (replace originals):**
- **AC2′:** Login shows brand mark, "CityPass Cebu", "Cebu City Hall Portal", gold rule, labelled "Email" and "Password" fields, "Sign in" button.
- **AC4′:** Empty submit shows "Enter your email" / "Enter your password" and does not call `signIn`; a malformed email shows "Enter a valid email address".
- **AC6′:** Firebase invalid-credential errors show the alert banner "Incorrect email or password." (same message for unknown email and wrong password); the email is kept, the password cleared. Too-many-requests and network errors show their own messages.
- **AC7′:** A valid Firebase email/password account for project `citypass-29c3b` signs in and lands on `/vendors`, and the officer footer shows that user's display name (or email local-part) and "Market Admin Desk". No credentials exist in the repo (grep).
- **AC8′:** Reloading web / relaunching native keeps the user signed in via Firebase persistence with no login flash (restoring loader until the first auth-state emission). Signing out in one web tab signs out the other on its next auth-state event.
- **AC10′:** Sign out calls Firebase `signOut`, lands on `/login`, and back navigation does not return to portal content.
- **AC11′:** Screens/hooks import auth only from `@/services`; only `src/services/` files import `firebase/*` or `*.mock.ts`. Firebase config only via `EXPO_PUBLIC_FIREBASE_*`.
- **AC43 (new):** Unit tests cover the Firebase error-code mapping and `auth.firebase.ts` sign-in / sign-out / restore with `firebase/auth` mocked; existing login/router tests still pass.
- **AC44 (new):** Web SSR (`expo export --platform web`) and the iOS bundle still build; no `window`/`localStorage` access at module scope on the server.

**Manual check (user-run).** The real account password is not given to agents. QA/orchestrator verify the login against Firebase only by having the user type their credentials in the running app, or by checking the invalid-credential path with an obviously fake email.

## Structure revision (orchestrator, 2026-11-25) — supersedes file paths below
The user asked that this feature follow `/docs/project-structure.md` (repo root). Behavior, ACs AC1–AC42 and URLs are unchanged. Where a file path elsewhere in this plan conflicts with this section, **this section wins**.

**Role/route-group mapping.** The structure doc's `(commuters)`/`(drivers)` split is a template; CityPass portal users are city officers split by **accreditation module**. Mapping:
- `src/app/(auth)/` + `src/screens/shared/` — login (shared by every module).
- `src/app/(vendors)/` + `src/screens/vendors/` — Vendor Management. Future modules get `(street-sweepers)`/`screens/street-sweepers/` and `(ccto)`/`screens/ccto/`. Module screens never import from another module's `screens/` folder.

**Routes (thin: each file only imports and renders a screen or navigator):**
- `src/app/_layout.tsx` → renders `RootNavigator` from `src/navigations/RootNavigators/` (fonts, splash, providers, `Stack.Protected` guards, restoring loader).
- `src/app/(auth)/_layout.tsx`, `src/app/(auth)/login.tsx` → `@/screens/shared/Login` (URL `/login`).
- `src/app/(vendors)/_layout.tsx` → `PortalNavigator` from `src/navigations/PortalNavigator/` (sidebar / top app bar / nav sheet + `Slot`).
- `src/app/(vendors)/index.tsx` → `<Redirect href="/vendors" />` (URL `/`).
- `src/app/(vendors)/vendors/index.tsx` → `@/screens/vendors/VendorRegistration` (URL `/vendors`).
- `src/app/(vendors)/vendors/[id].tsx` → `@/screens/vendors/VendorPass` (URL `/vendors/[id]`).

**Folders and files:**
- `packages/ui/src/<Name>/{index.ts, styles.ts, <Name>.tsx}` for presentational primitives: `Button`, `Icon`, `TextField`, `SelectField`, `Checkbox`, `Badge`, `Card`, `Banner`, `BrandMark`, `InitialsAvatar`, `QrCode`. `packages/ui/tsconfig.json` extends `tsconfig.base.json`. Imports: `@packages/ui/Button`. Exception (documented): `packages/ui` may import design tokens only, via `@/constants/theme` and `@/hooks/use-theme`; nothing else from `src/`.
- `packages/responsive/src/` — `useBreakpoint` + breakpoint helpers (move `src/hooks/use-breakpoint.ts` here). Import `@packages/responsive`.
- `packages/tanstack/query/src/` (+ `tsconfig.json`) — `QueryProvider` and the shared `QueryClient` (`@tanstack/react-query`, install with `npx expo install`). Vendor data hooks use TanStack Query: `src/hooks/use-vendors.ts` (`useVendorsQuery`, `useVendorQuery(id)`, `useNextVendorIdQuery`, `useCreateVendor`, `useUpdateVendorPhoto`, `useImportVendors`), calling `@/services`. UI-only state (selection, preview source, import summary) stays in a small React context in `src/screens/vendors/VendorRegistration/` (or `src/hooks/use-vendor-selection.tsx` if both vendor screens need it). `packages/tanstack/ui` is not needed for this feature — do not create it.
- `src/screens/shared/Login/{index.ts, styles.ts, LoginScreen.tsx}` (+ screen-owned sub-components in that folder).
- `src/screens/vendors/VendorRegistration/{index.ts, styles.ts, VendorRegistrationScreen.tsx}` with screen-owned sub-component folders `RegistrationForm/`, `PhotoPickerRow/`, `BatchQueue/` (incl. row), `IdCardPreviewPanel/`, `ImportSummary/` — each `{index.ts, styles.ts, <Name>.tsx}`.
- `src/screens/vendors/VendorPass/{index.ts, styles.ts, VendorPassScreen.tsx}`.
- `src/components/IdCard/{index.ts, styles.ts, IdCard.tsx}` — used by both vendor screens. Keep `themed-text.tsx`, `themed-view.tsx`, `web-theme-sync(.web).tsx`.
- `src/navigations/RootNavigators/{index.ts, RootNavigator.tsx}`; `src/navigations/PortalNavigator/{index.ts, styles.ts, PortalNavigator.tsx, SidebarNav/, TopBar/, OfficerFooter/, NavSheet/}`.
- `src/hooks/` — `use-auth.tsx` (AuthProvider), `use-vendors.ts`, `use-vendor-form.ts`, `use-theme.ts`, `use-color-scheme(.web).ts`.
- `src/services/`, `src/utils/`, `src/types/` — as already written. Shared domain types may be re-exported from `src/types/`.
- Styles live in `styles.ts` next to the component (`StyleSheet.create`); only runtime-dependent values inline.
- Config: add `tsconfig.base.json` (strict + `paths`: `@/*`→`./src/*`, `@/assets/*`→`./assets/*`, `@packages/*`→`./packages/*/src`, plus `@packages/tanstack/query`→`./packages/tanstack/query/src`); root `tsconfig.json` extends `expo/tsconfig.base` and the base. Jest `moduleNameMapper` mirrors the aliases. Verify Metro resolves `@packages/*` on web and native (Expo tsconfig paths).
- Tests: `__tests__/` next to the code in `src/**` and `packages/**`, never under `src/app/`.

## Open questions
Each question has a working decision so implementation is not blocked. The orchestrator or product owner can override any of them.

1. **Printer badge.** The reference shows "Printer Ready: Fargo DTC1250e". The app cannot detect printers. Decision: show a static label from the officer fixture (`deskPrinter`). It is informational, not detected. Is real detection needed later?
2. **Vendor data persistence.** Decision: vendor data stays in memory and resets to the 4 seed vendors on reload. Only the session persists. Should mock vendors persist too (localStorage or SQLite)?
3. **Photo required for issuance?** Decision: optional. Vendors without a photo show "No photo", an Upload action, and an initials placeholder on the card. Confirm with the Market Administrator.
4. **Expiry date input.** Decision: a text field with `YYYY-MM-DD` format and validation on all platforms. There is no native date picker (`@react-native-community/datetimepicker` has no web support). Is a picker wanted later?
5. **XLS column template.** Decision: header row matched case-insensitively against `Full Name`, `Market/Sector`, `Stall`, `Contact Number`, `Expiry Date`. Please confirm against the real Google Sheet export.
6. **"Expiring soon" threshold.** Decision: 60 days or fewer from today (inclusive). Past dates are "Expired".
7. **SheetJS source.** The npm-registry `xlsx@0.18.5` is unmaintained and has known advisories (prototype pollution, ReDoS). Decision: install SheetJS 0.20.3 from the official SheetJS CDN tarball. Confirm this supply-chain source is acceptable. If not, the fallback is CSV-only import plus a "XLSX not supported yet — export as CSV" message.
8. **Street Sweepers / CCTO Personnel.** Decision: non-navigable sidebar items with a "Coming soon" tag. No routes.

## Expo / docs verification
The planner session had **no web access**, so `https://docs.expo.dev/versions/v58.0.0/` and `llms.txt` could not be fetched. These items were checked against the **installed SDK 58 packages** instead:
- `expo@~58.0.26`. `node_modules/expo/bundledNativeModules.json` lists these SDK-compatible versions: `expo-secure-store ~58.0.3`, `expo-image-picker ~58.0.10`, `expo-document-picker ~58.0.5`, `expo-file-system ~58.0.14`, `expo-print ~58.0.9`, `expo-sharing ~58.0.23`, `react-native-svg 15.16.0`, `jest-expo ~58.0.15`, `@expo/vector-icons ^15.0.2`, `expo-font ~58.0.12` (already installed).
- `expo-router@58.0.32`. `build/views/Protected.d.ts` exports `Protected` with props `{ guard: boolean; redirectTo?: Href; children }`, and `StackClient.d.ts` exposes `Stack.Protected`. `Redirect`, `Slot` and `useSegments` exist. `expo-router/testing-library` exports **async** `renderRouter(...)`, which returns a Promise.
- `expo-symbols@~58.0.5` (already installed). The `name` prop accepts `{ ios: SFSymbol, android: AndroidSymbol, web: AndroidSymbol }`. On web and Android it renders the Material Symbols font through `expo-font`. All icons the reference uses exist in `build/android/symbols.json`: `storefront`, `cleaning_services`, `badge`, `person_add`, `qr_code_2`, `account_balance`, `upload_file`, `download`, `add_a_photo`, `print`, `open_in_new`, `person`, `upload`, `logout`, `visibility_off`, `menu`, `close`, `check`, `lock`.

**Required before coding (developer):** read these pages and follow them where they differ from this plan:
- `https://docs.expo.dev/versions/v58.0.0/sdk/router/` (protected routes)
- `https://docs.expo.dev/versions/v58.0.0/sdk/securestore/`
- `https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/` (whether a permission request is needed for the library picker, `base64` option, config plugin)
- `https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/` (web `File` on assets)
- `https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/` (the `File` class API for reading bytes/base64)
- `https://docs.expo.dev/versions/v58.0.0/sdk/print/` (web behavior of `printAsync`, cancellation)
- `https://docs.expo.dev/versions/v58.0.0/sdk/sharing/`
- `https://docs.expo.dev/versions/v58.0.0/sdk/font/` and `https://docs.expo.dev/develop/user-interface/fonts/`
- `https://docs.expo.dev/develop/unit-testing/` (jest-expo setup)

## Architecture notes
- **Reuses:** `src/hooks/use-color-scheme(.web).ts` (unchanged). `src/hooks/use-theme.ts`, `src/components/themed-text.tsx` and `themed-view.tsx` are kept but retyped to the new tokens. `expo-symbols` (`SymbolView`) for icons. `expo-image` for photos. `react-native-safe-area-context`. `expo-splash-screen` (held until fonts load and the session is restored).
- **Removed (template):** `src/app/index.tsx`, `src/app/explore.tsx`, `src/components/app-tabs.tsx`, `app-tabs.web.tsx`, `animated-icon.tsx`, `animated-icon.web.tsx`, `animated-icon.module.css`, `hint-row.tsx`, `web-badge.tsx`, `external-link.tsx`, `ui/collapsible.tsx`. Image assets are left untouched.
- **Service boundary (swap point for Firebase later):**
  - `src/services/auth.ts`: types `Officer { id; name; desk; deskPrinter; username; email }` and `Session { token; officer; issuedAt; expiresAt }`; class `AuthError` with `code: 'invalid-credentials' | 'network' | 'unknown'`; interface `AuthService { signIn(identifier, password): Promise<Session>; signOut(): Promise<void>; restoreSession(): Promise<Session | null> }`.
  - `src/services/vendors.ts`: types `MarketSector` (union of the 4 sectors), `Vendor { id; fullName; sector; stall; contactNumber; expiryDate /* YYYY-MM-DD */; photoUri: string | null; issuedAt; source: 'seed' | 'manual' | 'import' }`, `NewVendorInput`, `ImportRow`, and `ImportResult { created: Vendor[]; skipped: { row: number; reason: string }[]; sourceName }`; class `VendorError` with `code: 'duplicate' | 'validation' | 'sequence-exhausted' | 'unknown'`; interface `VendorService { list(); get(id); peekNextId(now?); create(input); updatePhoto(id, uri); importRows(rows, sourceName) }`.
  - `src/services/auth.mock.ts` and `vendors.mock.ts`: in-memory implementations. They take a configurable latency (default 600 ms, 0 in tests) and a test-only `__failNext(error)` hook.
  - `src/services/index.ts`: exports the `authService` and `vendorService` singletons. This is the **only** file that imports the mocks. Screens and hooks import from `@/services` only.
  - `src/services/fixtures/officers.ts`: demo officer **Mateo Reyes**, desk "Market Admin Desk", printer "Fargo DTC1250e", username `mreyes`, email `mateo.reyes@cebucity.gov.ph`, password `CityPass2026!`. This file is mock-only. No UI file may import or display these values.
  - `src/services/fixtures/vendors.ts`: the 4 reference vendors (see AC22), all with `photoUri: null` because the reference photos are remote placeholder URLs.
- **Session persistence (decided: YES).** `src/services/session-storage.ts` (native, `expo-secure-store`) and `session-storage.web.ts` (`window.localStorage`, guarded by `typeof window !== 'undefined'` for SSR). Only the session JSON (mock token, officer, `expiresAt`) is stored, never the password. Sessions expire 8 hours after sign-in. An expired session is cleared on restore. Note for the Firebase swap: a real web build should use the Firebase SDK's own persistence or httpOnly cookies, not localStorage tokens.
- **State:** `src/hooks/use-auth.tsx` provides `AuthProvider` and `useAuth()` with `{ status: 'restoring' | 'signed-out' | 'signed-in', session, signIn, signOut }`. `src/hooks/use-vendors.tsx` provides `VendorsProvider` and `useVendors()` with `{ vendors, selectedIds, toggle, toggleAll, previewSource, setPreviewVendor, create, updatePhoto, importFile, importSummary }`. Use plain React context and reducer. No new state library.
- **Routing (expo-router, `Stack.Protected`):**
  ```
  src/app/_layout.tsx            fonts + splash hold, ThemeProvider, AuthProvider, VendorsProvider,
                                 <Stack screenOptions={{headerShown:false}}>
                                   <Stack.Protected guard={status==='signed-out'}> (auth) </Stack.Protected>
                                   <Stack.Protected guard={status==='signed-in'}> (portal) </Stack.Protected>
                                 While status==='restoring': render a full-screen branded loader
                                 (no login flash; SSR renders this state)
  src/app/(auth)/_layout.tsx     Stack, no header
  src/app/(auth)/login.tsx       login screen           -> URL /login
  src/app/(portal)/_layout.tsx   <PortalShell><Slot/></PortalShell>   (or Stack if transitions are wanted on native)
  src/app/(portal)/index.tsx     <Redirect href="/vendors" />          -> URL /
  src/app/(portal)/vendors/index.tsx   Registration & Issuance        -> /vendors
  src/app/(portal)/vendors/[id].tsx    Profile & QR Pass View         -> /vendors/CEB-VND-2026-0418
  ```
  If the guard redirect does not land on `/login` by default, use `redirectTo`. Typed routes are on (`experiments.typedRoutes`), so `Href` values must type-check.
- **Responsive breakpoints** (`Breakpoints` in theme, read with `useWindowDimensions` in `src/hooks/use-breakpoint.ts`):
  - `sidebar` is 1024 px. At this width and above, a fixed 256 px left sidebar shows. Below it, a top app bar shows the brand and a menu button that opens the same nav in a modal sheet.
  - `twoColumn` is 1200 px. At this width and above, the form and queue sit in the left column and the ID preview in the right (equal flex). Below it, the sections stack: form, then preview, then queue. The preview goes above the queue so phone users see live updates near the form.
  - `formTwoCol` is 640 px. At this width and above, form fields use the 2-column grid from the reference.
  - Page content max width is 1280 px. Below 640 px the batch queue renders as stacked row cards instead of a 5-column table, so there is no horizontal scroll.
- **ID card always renders with the light palette** (print-faithful). The surrounding panel follows the light or dark theme.
- **QR:** the pure-JS `qrcode` package. `QRCode.create(payload, { errorCorrectionLevel: 'M' })` returns a module matrix, which renders as one `react-native-svg` `<Path>` with a 4-module quiet zone, always black on white. `QRCode.toString(payload, { type: 'svg' })` produces the same QR as an SVG string for print HTML. Payload format: `CITYPASS|v1|VENDOR|<vendorId>|<YYYY-MM-DD>`.
- **Printing:**
  - `src/utils/id-card-html.ts` builds standalone HTML: a CR80 portrait card at `@page { size: 54mm 85.6mm; margin: 0 }`, one card per page, photo embedded as a data URI or initials, inline QR SVG, and a system-font fallback stack.
  - `src/services/print.ts` (native): `Print.printAsync({ html })`. For export, `Print.printToFileAsync({ html })` then `Sharing.shareAsync(uri, { mimeType: 'application/pdf' })`.
  - `src/services/print.web.ts`: writes the HTML into a hidden `<iframe>`, calls `iframe.contentWindow.print()`, then removes the iframe. Export on web opens the same dialog, where "Save as PDF" is available.
  - The user cancelling print or share is treated as a no-op, not an error.
- **Import:**
  - `src/services/xls-import.ts`: `DocumentPicker.getDocumentAsync({ type: [xlsx MIME, 'text/csv', 'application/vnd.ms-excel'], copyToCacheDirectory: true })`.
  - Bytes are read via the asset's `file` (web `File.arrayBuffer()`) or the `expo-file-system` `File` class (native).
  - SheetJS (`xlsx`) is loaded with dynamic `import('xlsx')` so it is not in the initial bundle or SSR path. It parses the first sheet with `cellDates: true`.
  - Each row is mapped and validated to an `ImportRow`, then sent to `vendorService.importRows`.
  - Limits: 5 MB and 500 rows. Anything larger is rejected with a message.
- **Photos:** `expo-image-picker` `launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true })`. The photo is stored as a `data:image/jpeg;base64,...` URI so it works in print HTML on every platform. Confirm option names against the v58 docs.
- **Fonts:** `@expo-google-fonts/wix-madefor-display` (600SemiBold, 700Bold), `@expo-google-fonts/radio-canada-big` (400, 500, 600, 700) and `@expo-google-fonts/red-hat-mono` (400, 500, 600), loaded with `useFonts` in the root layout. Typography tokens set a **weight-specific `fontFamily`** (for example `RadioCanadaBig_600SemiBold`) and do not rely on `fontWeight`, because Android does not synthesize weights for custom fonts.

## Design tokens (to put in `src/constants/theme.ts`)
- **`Colors.light` / `Colors.dark`** use camelCase M3 roles taken verbatim from the reference: `primary`, `onPrimary`, `primaryContainer`, `onPrimaryContainer`, `secondary`, `onSecondary`, `secondaryContainer`, `onSecondaryContainer`, `tertiary` (plus `on`/`container` variants), `error`, `onError`, `errorContainer`, `onErrorContainer`, `background`, `onBackground`, `surface`, `surfaceDim`, `surfaceBright`, `surfaceContainerLowest`, `surfaceContainerLow`, `surfaceContainer`, `surfaceContainerHigh`, `surfaceContainerHighest`, `onSurface`, `surfaceVariant`, `onSurfaceVariant`, `outline`, `outlineVariant`, `inverseSurface`, `inverseOnSurface`, `inversePrimary`.
  - Light examples: primary `#00274A`, secondaryContainer (gold) `#FEB64F`, surface `#F9F9FD`, outlineVariant `#C3C6D0`.
  - Dark examples: primary `#A2C9FF`, surface `#121317`, secondaryContainer `#C3841F`.
  - Status roles: light `success #166534`, `onSuccess #FFFFFF`, `successContainer #DCFCE7`, `onSuccessContainer #14532D`, `warning #92400E`, `onWarning #FFFFFF`, `warningContainer #FEF3C7`, `onWarningContainer #78350F`.
  - Dark status roles (derived, because the reference defines only one set): `success #86EFAC`, `successContainer #14532D`, `onSuccessContainer #DCFCE7`, `warning #FCD34D`, `warningContainer #78350F`, `onWarningContainer #FEF3C7`.
- **`Radius`:** `sm 4`, `md 8` (the reference DEFAULT), `lg 12`, `xl 16`, `xxl 24`, `full 9999`. The reference's Tailwind `rounded-md` (cards) is 12 and `rounded` (buttons and inputs) is 8.
- **`Spacing`:** `xs 4`, `sm 8`, `md 16`, `lg 24`, `xl 32`, `section 48`, `pageMargin 24`.
- **`Typography`:** `displayMd 36/44 -0.5 700`, `displayMdMobile 28/34 -0.25 700`, `headlineLg 28/36 -0.25 700`, `headlineMd 22/28 600`, `titleLg 18/24 600`, `titleMd 16/22 600`, `bodyLg 16/24 400`, `bodyMd 14/20 400`, `labelLg 14/20 0.1 600`, `labelMd 12/16 0.2 600`, `labelSm 11/14 0.3 500`, `monoMd 13/18 500`, `monoSm 11/16 0.2 500`. Display and headline use Wix Madefor Display. Title, body and label use Radio Canada Big. Mono uses Red Hat Mono.
- **`Motion`:** `stateChange 100`, `surfaceEnter 200`, `surfaceExit 150` (ms).
- **`Breakpoints`:** `formTwoCol 640`, `sidebar 1024`, `twoColumn 1200`. Also `MaxContentWidth 1280` and `SidebarWidth 256`.

## Affected areas
- **Screens:** `/login` (new). `/vendors` Registration & ID Issuance (new). `/vendors/[id]` Profile & QR Pass View (new). `/` redirects to `/vendors`. Template Home and Explore are removed.
- **Components:**
  - UI primitives in `src/components/ui/`: `icon`, `button`, `text-field`, `select-field`, `checkbox`, `badge`, `card`, `banner`, `brand-mark`, `initials-avatar`, `qr-code`.
  - Portal: `portal-shell`, `sidebar-nav`, `top-bar`, `officer-footer`.
  - Auth: `login-form`.
  - Vendors: `registration-form`, `photo-picker-row`, `batch-queue`, `batch-queue-row`, `id-card`, `id-card-preview-panel`, `import-summary`.
- **Hooks / services / types:** `use-auth`, `use-vendors`, `use-vendor-form`, `use-breakpoint`, `use-theme` (retyped). Services: `auth`, `auth.mock`, `vendors`, `vendors.mock`, `session-storage(.web)`, `print(.web)`, `pick-image`, `xls-import`, `index`, fixtures. Utils: `vendor-id`, `expiry`, `dates`, `qr-payload`, `validation`, `id-card-html`.
- **Navigation:** the template `Tabs` is replaced by a root `Stack` with `Stack.Protected` groups `(auth)` and `(portal)`. The portal shell is a custom sidebar or modal-sheet nav. No drawer library.
- **APIs:** none over the network. Everything goes through the `@/services` interfaces. No Cloud Functions changes. The `citypass-backend/` folder is untouched in this feature.

## Dependencies and risks
- **Packages** (install from `citypass-portal/`; there is no `bun.lock` and `package-lock.json` is present, so use `npx`):
  - `npx expo install expo-secure-store expo-image-picker expo-document-picker expo-file-system expo-print expo-sharing react-native-svg`
  - `npx expo install @expo-google-fonts/wix-madefor-display @expo-google-fonts/radio-canada-big @expo-google-fonts/red-hat-mono`. These are not in the bundled list, so `expo install` passes them to npm. Check that the packages exist and export the weights named above. Fallback: download the TTFs into `assets/fonts/` and load them with `useFonts` or the `expo-font` config plugin.
  - `npx expo install qrcode` and `npm install --save-dev @types/qrcode`. `qrcode` is pure JS and the same engine `react-native-qrcode-svg` uses. Fallback: `react-native-qrcode-svg`.
  - `npx expo install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`. If `expo install` refuses a tarball URL, use `npm install --save <url>` and note why. See open question 7.
  - Test tooling: `npx expo install jest-expo jest @types/jest @testing-library/react-native -- --save-dev`. Accept the `jest` version that matches the `jest-expo@~58` peer range. Check `@testing-library/react-native` peer deps against React 19.3. If it requires `react-test-renderer`, add `react-test-renderer@19.3.0` as a dev dependency.
  - **Not needed:** an icon package (`expo-symbols` is already installed and covers Material Symbols and SF Symbols), Firebase, drawer navigation, a date picker, or a state library.
- **Native / dev build needed: yes.** The new native modules (`expo-secure-store`, `expo-image-picker`, `expo-document-picker`, `expo-file-system`, `expo-print`, `expo-sharing`, `react-native-svg`) and the `app.json` plugin and permission changes need a fresh development build (`npx expo run:ios|android` or `npx eas-cli@latest build --profile development`). Maestro testing needs a dev build regardless.
- **`app.json` changes:**
  - Add the `expo-image-picker` plugin with a `photosPermission` string ("Allow CityPass to access your photos to attach vendor ID photos."). Disable camera and microphone permissions if the plugin supports that.
  - Add `expo-secure-store` to plugins if its docs require it.
  - Change splash `backgroundColor` and `android.adaptiveIcon.backgroundColor` to `#00274A`.
  - Change `name` to "CityPass Cebu". Keep `slug` and `scheme` unchanged.
- **Risks:**
  - **SSR (web `output: "server"`):** `localStorage`, `document`, `window.print` and the `xlsx` import must only run in effects or event handlers. The server render shows the "restoring" loader, so the server and client output for the initial state must match to avoid hydration warnings.
  - **Guard flash:** if `Stack.Protected` evaluates before restore finishes, the user could briefly see `/login`. Mitigation: render no navigator until `status !== 'restoring'`, and keep the splash up on native.
  - **Web print:** browsers differ on `@page size` support. Safari can ignore custom page sizes. Acceptance only requires the dialog to contain only the card or cards.
  - **iOS and Android print:** `printAsync` may reject when the user cancels. Treat that as a no-op. Android emulators may have no print service, so test PDF export with share.
  - **Base64 photos** raise memory use. Cap picker quality at 0.6 and the crop at 1:1. With 500 imported rows, photos are absent by default, so the risk is low.
  - **Long queues:** rows render inside the page `ScrollView`. Memoize rows and paginate at 50 per page with "Show more" so 500 rows do not block the JS thread.
  - **SheetJS size** (~1 MB) is lazy-loaded. Excel serial dates are handled with `cellDates`. Malformed files must show an error, not crash.
  - **Fonts:** if a Google Fonts package lacks a weight, typography falls back to the nearest available weight. On web, set `--font-*` CSS variables in `global.css` to the loaded family names.
  - **Demo credentials** are in a fixture. They must never ship with a real backend. Removing `auth.mock.ts` and the fixtures is part of the Firebase swap.
  - **Offline:** everything is local, so the feature works offline. No network-error UI is needed beyond the generic service error path (AC6, AC15).
  - **Platform differences:** `Select` uses a custom modal list on every platform. There is no native `<select>`, so the behavior is consistent. Web keyboard focus must be visible (outline in `primary`).

## Implementation steps
1. **Test tooling.** Install the jest-expo, jest, @types/jest and RNTL dev dependencies. Add `"test": "jest"` and `"jest": { "preset": "jest-expo" }` to `package.json`, plus a `jest.setup.ts` if RNTL matchers need it. Tests live in `src/**/__tests__/` and **never under `src/app/`**, because every file there is a route. Add one smoke test so `npm test` passes.
2. **Dependencies and config.** Run the `npx expo install` commands above. Update `app.json` (plugins, permission string, splash and adaptive-icon colors, name). Run `npx expo-doctor`.
3. **Theme tokens and fonts.**
   - Rewrite `src/constants/theme.ts` with `Colors`, `Radius`, `Spacing`, `Typography`, `Fonts`, `Motion` and `Breakpoints`.
   - Update `use-theme.ts`, `themed-text.tsx` (the `type` prop becomes a `Typography` key and `themeColor` becomes a `ColorRole`) and `themed-view.tsx`.
   - Add `use-breakpoint.ts`. Update `global.css` font variables.
   - Load fonts in the root layout and keep the splash up until they load.
4. **UI primitives** in `src/components/ui/`:
   - `Icon` maps one app icon name to `{ ios: SF Symbol, android/web: Material symbol }`.
   - `Button` has variants `primary | secondary | tonal | text`, plus `loading` and `disabled` states, an optional icon, and a minimum 44 px height.
   - `TextField` has a visible label, helper text, an error message with `accessibilityLiveRegion` or `role="alert"`, and an optional trailing action.
   - Also `SelectField` (modal list, `accessibilityRole="button"` with a value label), `Checkbox` (checked, unchecked, mixed), `Badge` (success, warning, error, numeric, neutral), `Card`, `Banner` (success or error, dismissible), `BrandMark` (SVG "CP" seal in primary with a gold ring) and `InitialsAvatar`.
   - Write component tests.
5. **Domain utilities** in `src/utils/`, with unit tests:
   - `vendor-id.ts`: `formatVendorId`, `parseVendorId`, `nextVendorId(existingIds, now)`.
   - `expiry.ts`: `getExpiryStatus(date, today)` returns `active | expiring-soon | expired` with a 60-day threshold.
   - `dates.ts`: `parseIsoDate`, and `formatDisplayDate` (deterministic "Nov 24, 2027" from its own month table, not `Intl`).
   - `qr-payload.ts`: `encodeVendorQr` and `decodeVendorQr`.
   - `validation.ts`: `validateLogin`, `validateVendorForm` and `normalizePhone`.
6. **Services and fixtures.** Add the interfaces and types in `auth.ts` and `vendors.ts`, the officer and vendor fixtures, `auth.mock.ts` (case-insensitive trimmed identifier matching username or email, case-sensitive password, generic error), `vendors.mock.ts` (create with ID sequencing, duplicate detection on name + sector + stall, `updatePhoto`, `importRows`), `session-storage(.web).ts` and `services/index.ts`. Write unit tests with latency 0.
7. **Auth state and route restructure.**
   - Add `AuthProvider` and `useAuth`.
   - Rewrite `src/app/_layout.tsx` with `Stack.Protected`. Create `(auth)/_layout.tsx`, a placeholder `(auth)/login.tsx`, `(portal)/_layout.tsx`, `(portal)/index.tsx` (Redirect) and a placeholder `(portal)/vendors/index.tsx`.
   - Delete the template routes and components.
   - Write routing tests with `renderRouter` from `expo-router/testing-library` (async).
8. **Login screen.** Build the full `LoginForm` (see AC1–AC7): brand mark, "CityPass Cebu" / "Cebu City Hall Portal", a gold accent rule, the "Officer sign in" heading, the fields, the show/hide toggle, validation, the loading state, the error banner, and submit on the keyboard return key. Use `KeyboardAvoidingView` and a `ScrollView` so small phones work. Write component tests.
9. **Portal shell.** Build `PortalShell`, `SidebarNav` (the 3 modules, with "Coming soon" tags on the placeholders, the Vendor Workflows sub-nav with active state, and `aria-current` on web), `OfficerFooter` (name, desk, a Sign out button) and `TopBar` (breadcrumb, Import and Export buttons wired in later steps). On narrow screens, add the app bar and a modal nav sheet with focus and close handling. Write tests.
10. **QR and ID card.** Build `QrCode` (react-native-svg), `IdCard` (light palette only) and `IdCardPreviewPanel` (title, "CR80 PVC Standard • 300 DPI", status pill, action buttons). Write a unit test that the QR matrix comes from the encoded payload.
11. **Vendors state and registration form.**
    - Add `VendorsProvider`, `use-vendor-form` (draft state, touched and errors, submit), `RegistrationForm`, `PhotoPickerRow` (Upload and Reset) and `pick-image.ts`.
    - Wire the live preview: a draft edit makes the draft the preview source.
    - Add the success, error and loading banners.
    - Build the `/vendors` screen layout (title, description, printer badge, responsive columns).
    - Write tests.
12. **Batch queue.** Build `BatchQueue` and `BatchQueueRow`. It needs a header count badge, select all (tri-state), per-row checkboxes, the "Print Selected (n)" button, and a table layout at 640 px and above or a card layout below. Rows show a photo or the "No photo" label with an Upload action, the ID with a QR icon, and the expiry with warning color plus an "Expiring soon" or "Expired" text label. "Preview" or a row press loads the vendor into the preview. Paginate at 50. Write tests.
13. **Print and export.** Build `id-card-html.ts`, `print.ts` and `print.web.ts`. Wire "Print ID Card", "Print Selected (n)" and "Export Print Batch". Both batch actions are disabled when n = 0. Handle cancellation. Write unit tests for the HTML builder (contains each vendor, one page per card, embedded QR SVG) and mock `expo-print` and `expo-sharing` in tests.
14. **XLS/CSV import.** Build `xls-import.ts` (pick, read, parse, map, validate) and wire "Import Google XLS". Show an `ImportSummary` banner (created count, skipped rows with reasons), set the queue subtitle to the imported filename, and add new vendors to the queue. Handle the size and row limits. Write unit tests for row mapping and validation with CSV fixtures.
15. **Pass view route.** Build `(portal)/vendors/[id].tsx`: a large ID card, a larger QR (at least 200 px), contact number, status, issued date, Print, and "Back to Registration". Unknown IDs show a "Vendor not found" state. The sidebar link "Profile & QR Pass View" goes to `/vendors/<current preview vendor id>`, defaulting to the first vendor. "Full Pass View" in the preview goes to the same route. Write tests.
16. **Polish and verification.** Check dark mode on every screen, accessibility labels, roles and focus order, and widths of 320, 375, 768, 1024, 1280 and 1440 px. Add `testID`s for Maestro where no role or label fits. Add a short "Demo credentials and swapping to Firebase" section to `citypass-portal/README.md`. Run `npx expo lint`, `npx tsc --noEmit`, `npm test` and `npx expo-doctor`, and fix any findings.

## Acceptance criteria

### Auth and routing
- **AC1:** Given a signed-out user, when they open any portal URL (`/`, `/vendors`, `/vendors/CEB-VND-2026-0418`) on web or launch the native app, then they land on the login screen, and the portal content is never rendered.
- **AC2:** Given the login screen, then it shows the brand mark, "CityPass Cebu", "Cebu City Hall Portal", a gold accent rule, a labelled "Email or username" field, a labelled "Password" field (masked by default), and a "Sign in" button. Each input is findable by `getByLabelText`. The screen uses only theme tokens (primary `#00274A` in light mode).
- **AC3:** Given the password field, when the user presses the visibility toggle (accessible name "Show password"), then the password becomes visible and the toggle's accessible name changes to "Hide password". Pressing it again masks the password.
- **AC4:** Given empty fields, when the user presses "Sign in", then inline errors "Enter your email or username" and "Enter your password" appear, and `authService.signIn` is not called. Given an identifier containing "@" that is not a valid email, then the error "Enter a valid email address" shows.
- **AC5:** Given valid input, when "Sign in" is pressed, then the button shows a loading indicator, is disabled, and announces "Signing in". A second press during loading does not call `signIn` again.
- **AC6:** Given wrong credentials, when sign-in completes, then a banner with role alert shows "Incorrect email/username or password." The identifier is kept and the password field is cleared. The message is the same whether the username or the password was wrong.
- **AC7:** Given the demo officer credentials from `src/services/fixtures/officers.ts` (username `mreyes` or email `mateo.reyes@cebucity.gov.ph`, case-insensitive with surrounding spaces trimmed, password `CityPass2026!`), when the user signs in, then they land on `/vendors`. The credentials appear in no file under `src/app/` or `src/components/` (checkable with grep).
- **AC8:** Given a signed-in user, when they reload the web page or kill and relaunch the native app within 8 hours, then they stay signed in on `/vendors` with no visible flash of the login screen. Given a stored session whose `expiresAt` has passed, then they land on `/login` and the stored session is deleted. Native storage uses `expo-secure-store`. Web storage uses `localStorage`. No password is ever stored (checkable in code).
- **AC9:** Given a signed-in user, when they open `/login`, then they are redirected to `/vendors`.
- **AC10:** Given a signed-in user, when they press "Sign out" in the officer footer (sidebar, or the nav sheet on phones), then the session is cleared from storage, they land on `/login`, and the browser or Android back action does not return to portal content.
- **AC11:** Screens and hooks import auth and vendor logic only from `@/services`. Only `src/services/index.ts` imports `*.mock.ts` files. The app contains no Firebase dependency or import (checkable with grep and `package.json`).

### Portal shell
- **AC12:** Given a window width of 1024 px or more, then a 256 px left sidebar shows the brand ("CityPass Cebu / Cebu City Hall Portal"), the "Accreditation Modules" list (Vendor Management active, highlighted in primary and marked as the current page; Street Sweepers and CCTO Personnel showing a "Coming soon" tag, disabled, and not navigating when pressed), the "Vendor Workflows" sub-nav ("Registration & Issuance" active on `/vendors`, "Profile & QR Pass View" active on `/vendors/[id]`), and the officer footer showing "Mateo Reyes", "Market Admin Desk" and a "Sign out" button.
- **AC13:** Given a width below 1024 px, then there is no persistent sidebar. A top app bar shows the brand and a menu button with accessible name "Open navigation menu". Pressing it opens a sheet with the same nav and officer footer. Selecting a destination or pressing "Close navigation menu" closes the sheet.
- **AC14:** Given `/vendors`, then the top bar shows the breadcrumb "Office of the City Market Administrator / Vendor Management System" and the buttons "Import Google XLS" and "Export Print Batch". The page shows the heading "Vendor Registration & ID Issuance", the description text, and a success badge "Printer Ready: Fargo DTC1250e" whose printer name comes from the signed-in officer's data, not hardcoded in UI.

### Registration form
- **AC15:** Given the registration card, then it shows the next vendor ID chip, which is `CEB-VND-2026-0422` with the 4 seed vendors when the current year is 2026. It also shows the 2x2 photo row ("Upload Photo", "Reset"), and labelled fields Vendor Full Name, Assigned Market / Sector (exactly the 4 options: Carbon Public Market — Dry Goods; Taboan Public Market — Dried Fish; Pasil Fish Market — Seafood; Colon Street Night Market), Stall / Zone Number, Contact Number and Accreditation Expiry Date (YYYY-MM-DD). It also shows the "Generate QR & Issue ID" button.
- **AC16:** Vendor IDs match `^CEB-VND-\d{4}-\d{4}$`. The sequence is the highest existing sequence for the current year plus 1, it restarts at 0001 in a new year, and creating past 9999 fails with a `sequence-exhausted` error (unit tested).
- **AC17:** Given invalid input, when "Generate QR & Issue ID" is pressed, then each invalid field shows an inline text error and no vendor is created. The rules (unit tested in `validateVendorForm`):
  - Name is required, 2–80 characters, letters, spaces and `.'-` only.
  - Sector is required.
  - Stall is required, 1–20 characters.
  - Contact must be a PH mobile number: `09XXXXXXXXX` or `+639XXXXXXXXX` after spaces and dashes are removed.
  - Expiry must be a real `YYYY-MM-DD` date strictly after today.
- **AC18:** Given valid input, when "Generate QR & Issue ID" is pressed, then the button shows loading and is disabled until the service resolves. On success:
  - A success banner shows "ID CEB-VND-2026-0422 issued to <name>."
  - The vendor appears in the batch queue and the count badge increases by 1.
  - The preview shows the new vendor.
  - The form resets with the ID chip advanced to `CEB-VND-2026-0423`.
- **AC19:** Given the service rejects (a duplicate name + sector + stall, or a simulated failure through `__failNext`), when the user submits, then an error banner shows. For duplicates the message is "A vendor with this name is already registered at this stall." Entered values are kept and the ID chip is unchanged.
- **AC20:** Given the photo row, when the user presses "Upload Photo" and picks an image, then the form thumbnail and the ID card preview both show it, cropped square. Cancelling the picker changes nothing. "Reset" removes the photo, and the form thumbnail and card return to the initials placeholder. No remote image URL is used anywhere in the app (checkable with grep for `http` in image sources).

### Live ID card preview
- **AC21:** Given the user edits the form, then the preview updates on each change: name (shows "Vendor Name" when empty), sector, stall ("Stall Unassigned" when empty), Vendor ID (the draft's next ID), and Valid Until in "Mon DD, YYYY" format ("—" when the date is invalid). The card shows the "CEBU CITY HALL" header, the "CityPass Accreditation" label, the "VENDOR" tag, the gold accent rule and the "Accredited Vendor" label.
- **AC22:** Given the preview shows a vendor or a draft with a valid expiry, then the QR code is a real QR whose decoded text equals `CITYPASS|v1|VENDOR|<vendorId>|<YYYY-MM-DD>`. This is unit tested through `encodeVendorQr` and `QRCode.create` input, and checked manually by scanning the on-screen QR with a phone camera on web and on one native platform. The QR is always dark modules on a white background with a quiet zone, including in dark mode. If the expiry is invalid, a placeholder "QR available once a valid expiry date is entered" replaces the QR.
- **AC23:** The status pill shows "Active" (success colors) when expiry is more than 60 days away, "Expiring Soon" (warning colors) when 0–60 days away, and "Expired" (error colors) when past, based on the device's current date. The ID card itself always renders with the light palette in both themes.
- **AC24:** "Full Pass View" in the preview navigates to `/vendors/<previewed vendor id>`. For an unsaved draft it is disabled, with an accessible hint "Issue the ID first".

### Batch queue
- **AC25:** Given first load, then "Google XLS Batch Queue" lists exactly the 4 seed vendors in ID order. Each row has a "No photo" label and an "Upload" action, because the seeds have no photos. The count badge shows 4 and no row is selected.
  - CEB-VND-2026-0418: Marisol Villanueva, Carbon Public Market — Dry Goods, Stall B-14, 2027-11-24
  - CEB-VND-2026-0419: Roberto Navarro, Taboan Public Market — Dried Fish, Stall A-08, 2027-11-24
  - CEB-VND-2026-0420: Elena Magbanua, Colon Street Night Market, Kiosk C-22, 2026-12-15
  - CEB-VND-2026-0421: Danilo Pangilinan, Pasil Fish Market — Seafood, Bay 09, 2027-11-24
- **AC26:** Given the queue, when the user toggles row checkboxes (accessible names "Select <name>"), then the button label shows "Print Selected (n)" with the right n. When n = 0, both "Print Selected (0)" and "Export Print Batch" are disabled. The "Select all rows" checkbox shows mixed state when some rows are selected. Pressing it selects all rows when not all are selected, and clears them when all are.
- **AC27:** Given a row whose expiry is 60 days or fewer away (Elena Magbanua, Dec 15, 2026, as of Nov 2026), then its expiry text uses the warning color and has an "Expiring soon" text label, so the state is not shown by color alone. Rows that have expired use the error color with an "Expired" label.
- **AC28:** Given the queue, when the user presses a row or its "Preview" action, then that row is highlighted (`accessibilityState.selected`) and the ID card preview shows that vendor's ID, name, sector, stall, expiry, photo or initials, status and QR. Toggling a checkbox does not change the preview. Editing the form afterwards switches the preview back to the draft.
- **AC29:** Given a "No photo" row, when the user presses "Upload" and picks an image, then the row shows the thumbnail and the "No photo" label is gone. The preview updates if it is showing that vendor.
- **AC30:** Given a width below 640 px, then queue rows render as stacked cards with all the same information and actions. At every width from 320 px to 1440 px, the page has no horizontal scroll (checked on web at 320, 375, 768, 1024, 1280 and 1440 px, and on a small phone simulator).
- **AC31:** Given more than 50 vendors in the queue, then 50 rows render, followed by a "Show more" button that reveals the next 50.

### Layout
- **AC32:** Given a width of 1200 px or more, then the registration form and batch queue are in the left column and the ID card preview is in the right column, side by side. Below 1200 px, the sections stack in the order form, then preview, then queue. At 640 px and above, form fields use the 2-column grid (name full-width).

### Print, export, import
- **AC33:** Given the preview, when the user presses "Print ID Card", then on web the browser print dialog opens with a document containing only the card (not the sidebar or form). On iOS and Android the system print UI opens through `expo-print`. Cancelling shows no error.
- **AC34:** Given n ≥ 1 selected rows, when the user presses "Print Selected (n)", then the print document contains exactly n cards, one per page. When the user presses "Export Print Batch", then on native a PDF of the n cards is generated and the share sheet opens, and on web the print dialog opens with those n cards so the user can save as PDF.
- **AC35:** Given "Import Google XLS", when the user picks a `.xlsx` or `.csv` file with the expected headers, then valid rows become vendors with newly sequenced IDs and are appended to the queue. The queue subtitle shows "Imported from <filename>". A summary banner shows "Imported X vendors. Skipped Y rows." and lists each skipped row number and reason. If the file has an unsupported type, is over 5 MB, has more than 500 rows, is unreadable, or is missing required headers, a clear error banner shows and no vendors are added. Cancelling the picker changes nothing.
- **AC36:** Import validation applies the same rules as AC17, row by row. Excel date cells and `YYYY-MM-DD` text both parse to the correct expiry (unit tested with a CSV fixture and an `.xlsx` fixture).

### Pass view
- **AC37:** Given `/vendors/CEB-VND-2026-0418` while signed in, then the pass view shows the ID card for Marisol Villanueva with a QR of at least 200 px encoding her payload, plus contact number, status, issued date, a "Print ID Card" button, and a "Back to Registration" link to `/vendors`. Given an unknown ID, then it shows "Vendor not found" and the back link.

### Cross-cutting
- **AC38:** Every interactive element has an accessibility role and a descriptive accessible name, has a touch target of at least 44×44, and shows visible focus on web keyboard navigation. Form errors are announced (live region or alert role).
- **AC39:** Every screen is legible in both light and dark mode, and all colors come from `Colors.light` or `Colors.dark` tokens. No hex literals exist outside `src/constants/theme.ts`, except the ID-card print HTML, which pulls from the light tokens (checkable with grep).
- **AC40:** Text uses the Typography tokens with Wix Madefor Display (display and headline), Radio Canada Big (title, body and label) and Red Hat Mono (IDs and mono). Fonts load before the splash hides.
- **AC41:** The template Home and Explore screens and the tab components are gone. No route shows Expo starter content.
- **AC42:** `npx expo lint`, `npx tsc --noEmit`, `npm test` and `npx expo-doctor` all pass. Unit tests cover `vendor-id`, `expiry`, `dates`, `qr-payload`, `validation`, `id-card-html`, `xls-import` mapping, `auth.mock`, `vendors.mock` and `session-storage`. Component and router tests cover the login form (AC3–AC7), the guard redirects (AC1, AC9, AC10), the registration form (AC17–AC19) and queue selection (AC26, AC28).

## Test plan
- **Unit (jest-expo):**
  - The utils and services from AC42.
  - Time-dependent tests inject `now`, `today` or use `jest.useFakeTimers().setSystemTime(new Date('2026-11-25'))`.
  - Mock `expo-secure-store`, `expo-image-picker`, `expo-document-picker`, `expo-file-system`, `expo-print` and `expo-sharing` at module level.
  - Set mock service latency to 0.
- **Component (RNTL):** query by role and label. Cover login validation, the loading and error states and the toggle; form validation, success and duplicate errors; queue selection and mixed state; the preview following the form and row press.
- **Router:** use `renderRouter` (async) from `expo-router/testing-library` with mocked `useAuth` states. Check that signed-out access to `/vendors` redirects to `/login`, signed-in access to `/login` redirects to `/vendors`, and sign-out goes back to `/login`.
- **Manual / Maestro (ui-qa-engineer):** run on an iOS simulator and an Android emulator with a dev build, plus web at the listed widths, in light and dark mode.
  - Scan the QR with a phone camera (AC22).
  - Open print dialogs (AC33, AC34).
  - Import `.xlsx` and `.csv` sample files. The developer adds small fixtures under `src/services/__tests__/fixtures/` that QA can reuse.
  - Persist the session across reloads (AC8).

## Expected changed files
**Modified**
- `citypass-portal/package.json`
- `citypass-portal/package-lock.json`
- `citypass-portal/app.json`
- `citypass-portal/README.md`
- `citypass-portal/src/app/_layout.tsx`
- `citypass-portal/src/constants/theme.ts`
- `citypass-portal/src/global.css`
- `citypass-portal/src/hooks/use-theme.ts`
- `citypass-portal/src/components/themed-text.tsx`
- `citypass-portal/src/components/themed-view.tsx`

**Deleted**
- `citypass-portal/src/app/index.tsx`
- `citypass-portal/src/app/explore.tsx`
- `citypass-portal/src/components/app-tabs.tsx`
- `citypass-portal/src/components/app-tabs.web.tsx`
- `citypass-portal/src/components/animated-icon.tsx`
- `citypass-portal/src/components/animated-icon.web.tsx`
- `citypass-portal/src/components/animated-icon.module.css`
- `citypass-portal/src/components/hint-row.tsx`
- `citypass-portal/src/components/web-badge.tsx`
- `citypass-portal/src/components/external-link.tsx`
- `citypass-portal/src/components/ui/collapsible.tsx`

**Created: routes**
- `citypass-portal/src/app/(auth)/_layout.tsx`
- `citypass-portal/src/app/(auth)/login.tsx`
- `citypass-portal/src/app/(portal)/_layout.tsx`
- `citypass-portal/src/app/(portal)/index.tsx`
- `citypass-portal/src/app/(portal)/vendors/index.tsx`
- `citypass-portal/src/app/(portal)/vendors/[id].tsx`

**Created: components**
- `citypass-portal/src/components/ui/icon.tsx`, `button.tsx`, `text-field.tsx`, `select-field.tsx`, `checkbox.tsx`, `badge.tsx`, `card.tsx`, `banner.tsx`, `brand-mark.tsx`, `initials-avatar.tsx`, `qr-code.tsx`
- `citypass-portal/src/components/portal/portal-shell.tsx`, `sidebar-nav.tsx`, `top-bar.tsx`, `officer-footer.tsx`
- `citypass-portal/src/components/auth/login-form.tsx`
- `citypass-portal/src/components/vendors/registration-form.tsx`, `photo-picker-row.tsx`, `batch-queue.tsx`, `batch-queue-row.tsx`, `id-card.tsx`, `id-card-preview-panel.tsx`, `import-summary.tsx`

**Created: hooks, services, utils**
- `citypass-portal/src/hooks/use-auth.tsx`, `use-vendors.tsx`, `use-vendor-form.ts`, `use-breakpoint.ts`
- `citypass-portal/src/services/index.ts`, `auth.ts`, `auth.mock.ts`, `vendors.ts`, `vendors.mock.ts`, `session-storage.ts`, `session-storage.web.ts`, `print.ts`, `print.web.ts`, `pick-image.ts`, `xls-import.ts`
- `citypass-portal/src/services/fixtures/officers.ts`, `vendors.ts`
- `citypass-portal/src/utils/vendor-id.ts`, `expiry.ts`, `dates.ts`, `qr-payload.ts`, `validation.ts`, `id-card-html.ts`

**Created: tests**
- `citypass-portal/jest.setup.ts` (if needed)
- `citypass-portal/src/**/__tests__/*.test.ts(x)` (utils, services, components, hooks, router), and `citypass-portal/src/services/__tests__/fixtures/vendors-sample.csv` and `vendors-sample.xlsx`

**Out of scope / unchanged**
- `citypass-backend/**` (no Cloud Functions changes)
- `ios/` and `android/` (not created by hand; CNG)
- `citypass-portal/.maestro/*.yaml` (QA adds these in its own stage)
