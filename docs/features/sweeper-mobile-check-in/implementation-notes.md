# sweeper-mobile-check-in: implementation notes

Developer cycle 1. Date: 2026-12-07. No commit, no deploy, no EAS command was run. Nothing under `android/`, `ios/`, `eas.json`, Firestore/Storage rules or `citypass-portal/src` was edited.

## Decisions used (from the orchestrator)
- Q1: a late-delivered check-in (sent after the shift ended) is rejected by the server as today. The app explains why: when an item kept as "Not sent yet" gets `no-active-shift`, the message adds "A check-in that reaches the server after the shift has ended is not accepted, even if the photo was taken during the shift."
- Q2: every district is listed, with a "District" picker (default `district-2` when present, otherwise the first).
- Q3: mocked locations are blocked on the phone ("Turn off mock-location apps to check in.").
- Q4: **retention is still undecided.** The app deletes unsent outbox items after 24 h; server-side retention of check-ins, photos and ratings is unchanged and remains open.
- Q5: name stays "CityPass Verifier", version 1.2.0.
- Q6: `rating` is optional on the server (missing or null → stored `null`); the app always sends 1–5.

## SDK 58 docs read (before using the APIs)
- https://docs.expo.dev/llms.txt (index and corrections)
- https://docs.expo.dev/versions/v58.0.0/sdk/location/ : `requestForegroundPermissionsAsync` (result `android.accuracy` 'fine' | 'coarse', `ios.accuracy` 'full' | 'reduced'), `hasServicesEnabledAsync`, `watchPositionAsync` + `remove()`, `Accuracy`, config plugin keys. Notes: `mocked` is on the `LocationObject`, not on `coords`; `locationWhenInUsePermission` only affects iOS; `isAndroidBackgroundLocationEnabled` / `isAndroidForegroundServiceEnabled` set to false.
- https://docs.expo.dev/versions/v58.0.0/sdk/crypto/ : `randomUUID()`.
- https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/ : `File`, `Directory`, `Paths.document`; in SDK 58 `File.write` returns a Promise; `Directory.create({ idempotent, intermediates })`.
- https://docs.expo.dev/versions/v58.0.0/sdk/camera/ : `takePictureAsync({ quality })` (no `exif` / `additionalExif` passed).
- https://docs.expo.dev/router/advanced/drawer/ : `expo-router/drawer` is bundled since SDK 56 (no `@react-navigation/drawer`); needs reanimated, worklets and gesture-handler (already installed).
- https://docs.expo.dev/router/advanced/protected/ : `Stack.Protected` / `Drawer.Protected` with `redirectTo`; the outermost failing guard wins.
- https://docs.expo.dev/guides/permissions/ and https://docs.expo.dev/versions/v58.0.0/config/app/ : `android.permissions`, `android.blockedPermissions` (emits `tools:node="remove"`).
- `usePreventRemove(prevent, ({ data, repeat }) => …)` from `expo-router` (calling `repeat()` continues the blocked action).

## Changed files

### Backend (`citypass-backend/`)
- `functions/src/sweepers/input.ts`: optional `rating` (integer 1–5, or missing/null → null; else `invalid-argument` "rating must be a whole number from 1 to 5.").
- `functions/src/sweepers/store.ts`: `rating` on the check-in doc, `lastCheckIn` and the DTO (`?? null` for old docs).
- `functions/src/sweepers/submit-route-check-in.ts`: writes `rating` to the check-in and to `lastCheckIn`.
- `functions/scripts/dev-check-in.ts`: `--rating N` (validated before any host check or Firebase call); still refuses any host other than 127.0.0.1.
- `README.md`: rating documented.
- Tests (added lines only): `functions/test/unit/sweepers-input.test.ts`, `functions/test/emulator/sweepers.test.ts`.

### Mobile (`citypass/`)
- Config: `package.json` / `package-lock.json` (`expo-location ~58.0.24`, `expo-crypto ~58.0.9`, via `npx expo install`), `app.json` (1.2.0, location permissions, blocked background/foreground-service location, camera text, expo-location plugin).
- Routes: `src/app/(scanner)/**` moved unchanged to `src/app/(app)/(scanner)/**`; new `src/app/(app)/_layout.tsx`, `src/app/(app)/sweepers/{_layout,index,account}.tsx`, `src/app/(app)/sweepers/check-in/[routeId].tsx`.
- Navigation: `src/navigations/ModulesNavigator/*` (drawer, drawer content, `MenuButton`), `src/navigations/SweepersNavigator/*`, `src/navigations/RootNavigators/{RootNavigator.tsx,styles.ts}` (GestureHandlerRootView, outbox provider, landing redirects).
- Vendor screens: `ScannerScreen.tsx`, `ScanHistoryScreen.tsx`, `AccountScreen.tsx` gain `leading={<MenuButton />}`; `AccountScreen.tsx` also shows the unsent-check-in note for sweepers (AC-29).
- Services: `auth.ts` (`canSweep`, `hasAnyModule`, `landingPath`), `sweepers.ts`, `sweepers.firebase.ts`, `firebase/{firestore,sweeper-backend}.ts`, `firebase/{dto,errors,index}.ts`, `instances.ts`, `index.ts`, `location.ts` / `location.web.ts`, `check-in-outbox-files.ts` / `.web.ts`, `request-id.ts`.
- Hooks: `use-now.ts`, `use-sweeper-board.ts`, `use-location-fix.ts`, `use-check-in-outbox.tsx`.
- Utils: `sweeper-schedule.ts`, `geo.ts`, `location-fix.ts`, `check-in-errors.ts`, `check-in-outbox.ts`.
- Screens: `src/screens/sweepers/RouteList/**` (RouteListScreen, RouteRow, DistrictPicker, OutboxBanner), `src/screens/sweepers/CheckIn/**` (CheckInScreen, CheckInScreen.web, CheckInCamera, LocationPanel, StarRating, CheckInResult, LeaveDialog).
- UI package: `packages/ui/src/Icon/icons.ts` (8 icons added).
- Jest: `jest.setup.tsx`, `jest/app-routes.tsx`, `jest/app-state.ts`, `jest/fakes/{sweepers,location,crypto,check-in-outbox-files,index}.ts`, `jest/fixtures/sweepers.ts`.
- Tests: new `src/utils/__tests__/{sweeper-schedule,geo,location-fix,check-in-errors,check-in-outbox}.test.ts`, `src/services/__tests__/sweepers.firebase.test.ts`, `src/navigations/__tests__/modules-drawer.test.tsx`, `src/screens/sweepers/RouteList/__tests__/RouteListScreen.test.tsx`, `src/screens/sweepers/CheckIn/__tests__/{CheckInScreen,check-in-router,outbox-restart}.test.tsx`; updated `src/services/__tests__/auth.test.ts` (added cases), `src/navigations/__tests__/role-routing.test.tsx` and `src/screens/shared/CreatePin/__tests__/CreatePinScreen.test.tsx` (AC-13).

## AC coverage
| AC | Where |
|---|---|
| AC-1 | `sweepers-input.test.ts` "parseCheckInInput rating" |
| AC-2..AC-5 | `sweepers.test.ts` (emulator) "rating (sweeper-mobile-check-in)"; existing cases unedited |
| AC-6 | `dev-check-in.ts` `--rating`; smoke run on isolated test emulators (below) |
| AC-7 | `auth.test.ts` "modules and landing" |
| AC-8..AC-11 | `modules-drawer.test.tsx` |
| AC-12, AC-13 | `role-routing.test.tsx`, `CreatePinScreen.test.tsx` |
| AC-14, AC-16, AC-17 | `RouteListScreen.test.tsx`; greps below |
| AC-15 | `sweeper-schedule.test.ts`; grep finds no local getters |
| AC-18..AC-26 | `CheckInScreen.test.tsx`; AC-22 wire body in `sweepers.firebase.test.ts`; AC-24 table in `check-in-errors.test.ts` |
| AC-27 | `RouteListScreen.test.tsx` "automatic retry" (AppState, focus, Retry all, one in-flight call) |
| AC-28 | `check-in-outbox.test.ts`, `RouteListScreen.test.tsx` "restart and retention", `outbox-restart.test.tsx` (fresh mount over the same files) |
| AC-29 | `CheckInScreen.test.tsx` "leaving"; Account note in `RouteListScreen.test.tsx` |
| AC-30 | `CheckInScreen.test.tsx` "privacy and short-lived data", camera-file deletion asserts; greps below |
| AC-31 | `npx expo config --type introspect` (below) |
| AC-32 | package.json diff, expo-doctor (below) |
| AC-33 | `check-in-router.test.tsx` |
| AC-34 | `CheckInScreen.test.tsx` (star size, visible reasons, alert role), hex grep |
| AC-35 | gates below |
| AC-36 | not run (device check, rollout only) |

## Gate results (this cycle)
- `citypass/`: `npx jest` 59 suites, 789 tests passed (baseline before the feature: 48 suites, 661 tests). `npx tsc --noEmit` 0 errors. `npx expo lint` 0 errors, 0 warnings.
- `citypass-backend/functions/`: `npm run lint` OK; `npm test` 24 files, 475 tests passed; `npm run build` OK; `npm run test:emulator` 29 files, 683 tests passed (test config `firebase.test.json`, project `demo-citypass`, ports 18080/19099/19199/15001; the other session's emulators on the default ports were not touched).
- Smoke (`firebase emulators:exec --config ../firebase.test.json --project demo-citypass`): seed, `dev:check-in` without rating → stored `rating: null`; `--rating 4` → `rating: 4` and `lastCheckIn.rating == 4`; `--rating 7` exits 1 before any Firebase call.
- `npx expo config --type introspect`: `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` present; `ACCESS_BACKGROUND_LOCATION` and `FOREGROUND_SERVICE_LOCATION` appear only in `blockedPermissions` / with `tools:node="remove"`; no `RECORD_AUDIO`.
- `npx expo-doctor`: 1 check fails, the same patch-level version drift that existed before (expo, @expo/ui, expo-file-system, expo-glass-effect, expo-image, expo-router, expo-splash-screen, jest-expo). `expo-location` and `expo-crypto` are not listed.
- Greps: no `sweeperCheckIns`, `persistentLocalCache` or `enableIndexedDbPersistence` in `citypass/src`; no `expo-media-library`; `expo-location` imported only in `src/services/location.ts`; no `console.*` in the new sweeper code; no hex literals in the new screens/navigators; no `getDay(` / `getHours(` / `getMinutes(` in `sweeper-schedule.ts`.

## Deviations and notes for review
1. **AC-13 scope:** besides the two named sweeper cases, `role-routing.test.tsx` "home screen shows the roles and signs out" was switched from TEST_SWEEPER to TEST_CCTO ("Role: CCTO Personnel"). It used the sweeper only as a user who lands on `/home`, which is no longer true; the assertions are otherwise the same.
2. `expo-location` is imported only by `services/location.ts`; `use-location-fix.ts` goes through that service (stricter than AC-30's expected list).
3. Fixture has four District 2 routes (r1 awaiting, r2 checked in, r3 off shift, r4 unassigned) plus one District 3 route, so every status text is covered.
4. `MenuButton` renders the city seal for single-module users (the drawer, its swipe and its content exist only for dual-module users).
5. Final rejections delete the outbox item immediately (not on dismiss); when no check-in screen shows the item, the route list gets a dismissible notice.
6. The leave dialog adds **Stay**, and when the capture is incomplete (no rating or no usable fix) it offers only **Discard** with "The photo has not been sent. It will be deleted from this phone."
7. Retry all on the list also resends items that need a new location (the server answers again); automatic retries (focus, foreground) skip them.
8. Opening a route that already has a pending item does not resume it on the check-in screen; it is sent from the list.
9. `useSweeperRoute(routeId)` was added so the check-in screen loads its route when opened directly.
10. The CheckIn result's Retry button testID is `check-in-retry-button` (the banner is `check-in-retry`).
11. The outbox restart test lives in its own file (`outbox-restart.test.tsx`) because rendering the app twice in one file affected later tests.
12. Q4 (server retention) is undecided; nothing was changed on the server for it.

## Fix cycle 1

Bug-fix specialist, 2026-12-07. Input: `ui-test-report.md` (FAIL). No commit, no deploy, no EAS command. No edits under `android/`, `ios/`, `eas.json`, Firestore/Storage rules, `citypass-portal/src` or `citypass-backend/`. OBS-1 (`/home` guard) was left alone, as instructed.

### BUG-1 (Major, AC-17): an offline first load showed "No districts yet". FIXED
- **Reproduced** with the real Firebase JS SDK (firebase 13 from `citypass/node_modules`, emulator host set to an unreachable `127.0.0.1` port):
  - `getDocs` **resolved** after about 50 ms with 0 docs and `metadata.fromCache: true`.
  - `getDocsFromServer` **rejected** with `code: 'unavailable'`.
- **Root cause:**
  - `firestoreSweeperBackend` read with `getDocs`. When the client is offline, `getDocs` serves the memory cache instead of rejecting, so `useSweeperBoard` got an empty, successful load.
  - The Jest fake replaces the whole `SweeperService` and throws, so no test exercised the real backend against the SDK's offline behaviour.
- **Fix:** `src/services/firebase/sweeper-backend.ts` now reads with `getDocsFromServer` (all four reads), so an unreachable server rejects and the AC-17 error banner with Retry shows.
- **Side effect handled:** before, an offline sweeper could still open a route the list had loaded, because the SDK cache served it (the AC-26 offline capture path). With server-only reads that would break. `src/hooks/use-sweeper-board.ts` therefore keeps the last server-loaded board in memory (`lastBoard`). `useSweeperRoute` falls back to it when its server read fails. **Correction (fix cycle 2):** as first written, this note was wrong. `resetSessionDistrict` was called only from tests, so the board was never cleared on sign-out or a change of user, and the fallback ran on any error, including `permission-denied`. Fix cycle 2 below fixes both.
- **SDK model:** new `jest/fakes/firestore-sdk.ts` models the SDK's offline behaviour as measured:
  - `getDocs` resolves from the cache, with `fromCache`.
  - `getDocsFromServer` rejects with `unavailable`.
- **Regression tests:**
  - `src/services/__tests__/sweeper-backend.test.ts` (10 tests):
    - each read rejects `unavailable` on an offline first load
    - each read rejects offline after an earlier load
    - one test pins the model's `getDocs`-from-cache behaviour
  - `src/screens/sweepers/RouteList/__tests__/route-list-offline.test.tsx` (3 tests): the route list over the **real** `createFirebaseSweeperService` + `firestoreSweeperBackend`, with only `firebase/firestore` modelled. The three tests:
    - an offline first load shows `routes-error` with Retry, and not "No districts yet"; Retry after reconnecting renders the rows
    - (BUG-2) see below
    - offline, a loaded route still opens for check-in (the AC-26 guard)
  - Before the fix:
    - 8 backend tests and the 2 screen tests (BUG-1 and BUG-2) failed; the screen showed "No districts yet".
    - The AC-26 guard passed on the old code and failed with server-only reads until the `lastBoard` fallback was added.
  - After the fix: all pass.

### BUG-2 (Minor, AC-17): an offline refresh showed cached data as current. FIXED
- **Root cause:** the same as BUG-1. The 60 s refresh resolved from the cache, so `refreshFailed` never became true.
- **Fix:** the same change (`getDocsFromServer`). A failed refresh now keeps the last server-loaded rows and shows the `refresh-error` info banner. The banner clears on the next successful refresh.
- **Regression test:** `route-list-offline.test.tsx` "an offline later refresh keeps the rows and shows the info banner (BUG-2)". It failed before the fix and passes after.

### Stuck retries (deviations 7 and 8): a kept "fixable" check-in could never be corrected. FIXED
- **Root cause:** an item kept after `outside-route` / `low-accuracy` had no screen that resumed it:
  - "Retry all" resent it with the same (rejected) fix, so the server rejected it again.
  - The list had no discard.
  - It stayed "Not sent yet" until the 24 h purge.
- **Fix:** follows plan M8 ("The screen offers **Update location and retry**") and AC-29 (Keep and leave / Discard).
  - `src/screens/sweepers/CheckIn/CheckInScreen.tsx`: opening a route that has a kept item resumes it. A `fixable` item is preferred, otherwise the newest. The screen shows:
    - the kept photo (read from the outbox) and rating
    - its last outcome:
      - fixable → **Update location and retry**: same `clientRequestId`, photo and rating, with the new fix
      - retry → **Retry**
    - **Retake photo**
    - Back → Keep and leave / **Discard**, which deletes the item and its files
  - `src/hooks/use-check-in-outbox.tsx`:
    - `retryAll()` now resends only items waiting for a connection, and skips `fixable` items, because the same fix would be rejected again. The unused `auto` option was removed; its two callers in `RouteListScreen` and `AppState` were updated.
    - `photo(id)` is added so the screen can show the kept photo.
  - `RouteRow`: a fixable item's badge reads "Needs new location" instead of "Not sent yet", and its accessible name reads "Check-in needs a new location".
  - `OutboxBanner`: adds "Open the route marked "Needs new location" to update the location and retry, or to discard it." Retry all is shown only when some item is waiting for a connection.
  - Final rejections are unchanged: they are deleted at once, with the list notice. Fixable and final therefore stay distinct.
- **Regression tests:** `RouteListScreen.test.tsx`, describe "kept check-ins that need a new location", 5 tests:
  - marked "Needs new location", with no Retry all and no resend on foreground
  - Retry all resends only the retry items
  - the route resumes, and Update location and retry sends the same ID, photo and rating with the new fix
  - discard from the route
  - a kept retry item resumes with Retry
  - All 5 failed before the fix and pass after.

### BUG-5 (Cosmetic): sweeper Account showed scan-results wording. FIXED
- **Root cause:** the shared `AccountScreen` always rendered the vendor sentence.
- **Fix:** `src/screens/scanner/Account/AccountScreen.tsx`:
  - Users who can scan (vendor and dual-module) keep "Signing out clears this session's scan results from the device." unchanged.
  - Sweeper-only users see "Signing out keeps check-ins not sent yet on this phone." (plan M8: sign-out keeps the items).
- **Regression test:** `RouteListScreen.test.tsx` "a sweeper-only Account uses check-in wording …; the vendor Account is unchanged (BUG-5)". It also asserts the vendor text. It failed before the fix and passes after.

### BUG-6 (Cosmetic): a double period in route accessible names. FIXED
- **Root cause:** `RouteRow` joined the parts with `'. '`, even after a part that already ends with `.` ("Jct.").
- **Fix:** a part that already ends with `.`, `!` or `?` is followed by a space only.
- **Regression test:** `RouteListScreen.test.tsx` "has no double period when the label ends with ".". It failed before the fix ("Jct..") and passes after.

### BUG-3 (Minor, web): no selected/checked state on web. FIXED
- **Root cause:** react-native-web 0.21 ignores `accessibilityState`; it maps only `aria-*` props to the DOM. The vendor tabs (expo-router's `BottomTabItem`) and react-navigation's `DrawerItem` use `aria-selected`.
- **Fix:**
  - `ModulesDrawerContent` items: `aria-selected`.
  - `DistrictPicker` chips: `aria-checked`.
  - `StarRating` stars: `aria-selected`, keeping `accessibilityState={{ disabled }}`.
  - On native, RN folds these into the same accessibility state, so the native Jest queries (`selected` / `checked`) still pass unchanged.
- **Note:** a star keeps `role="button"` (existing tests query it as a button). `aria-selected` on a button is weak ARIA on the web; a radio role would be stronger, but that would change the tested semantics, so it was not done here.
- **Regression test:** new `src/navigations/__tests__/web-a11y.test.tsx`. It renders the components with **react-native-web** to HTML (`react-dom/server`) and checks the real DOM attributes. A native render cannot show this, because RN folds `aria-*` into `accessibilityState` on the host. It failed before the fix (re-checked by temporarily restoring the old components) and passes after.

### BUG-4 (Minor, web): the closed drawer stayed in the tab order and the screen-reader tree. FIXED
- **Root cause:**
  - react-native-drawer-layout 4.2.13 hides the closed drawer only in `Drawer.native.js` (`accessibilityElementsHidden` / `importantForAccessibility`).
  - Its web `Drawer.js` only moves the panel off-screen.
  - In addition, RNW's `Pressable` takes `tabIndex` from its own `tabIndex` prop (default 0) and ignores `focusable`.
- **Fix:** `ModulesDrawerContent` reads `useDrawerStatus()`. When the drawer is closed:
  - the content root gets `aria-hidden`, which also hides "Signed in as …"
  - the items get `tabIndex={-1}`
  - When the drawer is open, both are lifted.
- **Regression tests:**
  - `web-a11y.test.tsx`:
    - closed: `aria-hidden="true"` and `tabindex="-1"`
    - open: no `aria-hidden` and `tabindex="0"`
    - Failed before the fix, passes after.
  - Native guard in `modules-drawer.test.tsx`: the closed drawer's items are not in the accessibility tree; when opened, Vendor Management is selected.
- **Not checked:** a real browser Tab walk and screen reader. The DOM attributes were verified through react-native-web's renderer only.

### Gates (this cycle, `citypass/`)
- `npx jest --ci`: 62 suites, 814 tests passed. Baseline before this cycle: 59 suites, 789 tests. 25 tests were added and no existing test was edited or removed.
- `npx tsc --noEmit`: exit 0.
- `npx expo lint`: exit 0, 0 errors, 0 warnings.
- Backend: not touched, so its gates were not re-run.
- Not run in this cycle: a live web or Playwright pass against the emulators. BUG-1 was reproduced and its fix confirmed at the SDK level (real firebase 13 in Node) and through the modelled screen tests. QA should re-run the AC-17 offline steps on the web, and the AC-36 device check is still pending.

### Files changed in this cycle
- **Source:**
  - `src/services/firebase/sweeper-backend.ts`
  - `src/hooks/use-sweeper-board.ts`
  - `src/hooks/use-check-in-outbox.tsx`
  - `src/screens/sweepers/CheckIn/CheckInScreen.tsx`
  - `src/screens/sweepers/RouteList/RouteListScreen.tsx`
  - `src/screens/sweepers/RouteList/OutboxBanner/OutboxBanner.tsx`
  - `src/screens/sweepers/RouteList/RouteRow/RouteRow.tsx`
  - `src/screens/sweepers/RouteList/DistrictPicker/DistrictPicker.tsx`
  - `src/screens/sweepers/CheckIn/StarRating/StarRating.tsx`
  - `src/navigations/ModulesNavigator/ModulesDrawerContent.tsx`
  - `src/screens/scanner/Account/AccountScreen.tsx`
- **Tests and fakes:**
  - new: `jest/fakes/firestore-sdk.ts`, `src/services/__tests__/sweeper-backend.test.ts`, `src/screens/sweepers/RouteList/__tests__/route-list-offline.test.tsx`, `src/navigations/__tests__/web-a11y.test.tsx`
  - added cases only: `src/screens/sweepers/RouteList/__tests__/RouteListScreen.test.tsx`, `src/navigations/__tests__/modules-drawer.test.tsx`

## Fix cycle 2

Source: `release-review.md` (NOT READY, cycle 1). Every item was reproduced with a failing test before it was fixed.

### 1. [MAJOR] Cached board and district outlived the account. FIXED
- **Root cause (two parts):**
  - `lastBoard` and `sessionDistrictId` in `src/hooks/use-sweeper-board.ts` are module-level variables. The only function that cleared them, `resetSessionDistrict`, was called only from tests, so nothing in the app cleared them on sign-out or a change of uid.
  - `useSweeperRoute`'s `.catch` used `lastBoard` for any error. A Firestore refusal (`permission-denied` or `unauthenticated`) was treated like being offline, so a refused account could see the previous account's route, assignments and cleaners' full names.
- **Fix:**
  - `use-sweeper-board.ts`:
    - `resetSessionDistrict` is renamed `clearSweeperSession` and documented as app code.
    - New `setSweeperSessionUser(uid)` records the uid the cache belongs to. It clears the cache on `null` (sign-out) and whenever the uid differs. The same uid signing in again, such as a token refresh, keeps it.
    - `useSweeperRoute` now falls back to `lastBoard` only when `isConnectionError(error)` is true. Any other error sets the error state with no route, assignments or cleaners, including a route this screen had already loaded.
  - `src/services/firebase/errors.ts`: new `isConnectionError`, true only for `unavailable`, `deadline-exceeded` and `auth/network-request-failed`. Firestore's `getDocsFromServer` rejects with `unavailable` when offline (see `jest/fakes/firestore-sdk.ts`). Errors with no code are not treated as connection errors, so the fallback stays narrow.
  - `src/hooks/use-auth.tsx`: `AuthProvider` sends every whole-state change through a `setState` wrapper that calls `setSweeperSessionUser(session?.user.id ?? null)` before React state is updated. That covers restore, `onSessionChange`, sign-in, PIN sign-in, activation and sign-out. The clear is synchronous, so no screen can render or read the old cache first. Updates that change only `notice` are passed straight through. The wrapper was added to the six hook dependency arrays it is used in.
- **Regression tests** (all failed before the fix and pass after it):
  - `src/screens/sweepers/RouteList/__tests__/route-list-offline.test.tsx`, new describe "the cached board belongs to one account". These run over the real Firebase service and backend, with the SDK modelled.
    - a `permission-denied` read shows the error state, not the cached route;
    - an `unauthenticated` read shows the error state;
    - a different uid that signs in after a sign-out cannot see the previous board through the `/sweepers/check-in/r1` deep link (offline);
    - a different uid that takes over the session without a sign-out cannot see it either;
    - signing out from the Account screen clears the board. The same uid signing back in offline gets the error state.
    - Each half of the fix was checked on its own. Without the connection-only check, the 2 refusal tests fail. Without the auth wiring, the 3 account tests fail. The AC-26 offline test (same user, `unavailable`) still passes.
  - `jest/fakes/firestore-sdk.ts`: new `firestoreSdkControl.refuse(code)` makes server reads reject with that code. It is cleared by `reset()`.
  - `src/services/__tests__/firebase-errors.test.ts`: `isConnectionError` cases.
  - The five test files that called `resetSessionDistrict` now call `clearSweeperSession`. Only the name changed.

### 2. [nit] Stale comment in `src/utils/check-in-errors.ts`. FIXED
- The `final` outcome comment now says the item is deleted at once, which matches `runSend` in `use-check-in-outbox.tsx`. The change is to a comment only, so no test was added.

### 3. [nit] `onSend` had no `catch`. FIXED
- **Root cause:** `onSend` in `src/screens/sweepers/CheckIn/CheckInScreen.tsx` used `try/finally` and was called as `void onSend()`. When `outbox.send` rejected (for example, the kept photo could not be read, or "No such check-in."), the rejection went unhandled and nothing was shown.
- **Fix:** add a `catch` that sets `localError` to `SAVE_FAILED`, the same as `onUpdateAndRetry`.
- **Regression test:** `CheckInScreen.test.tsx`, "a send that fails after saving (the kept photo cannot be read) is reported, not dropped silently". `readPhoto` rejects once. The test expects the local error banner with `SAVE_FAILED`, no submit, and the files kept. It failed before the fix and passes after it.

### 4. [minor, web] NEW-1: the closed drawer's "Close drawer" overlay was a tab stop. FIXED
- **Root cause:** `react-native-drawer-layout`'s web `Overlay.js` stays mounted while the drawer is closed. It sets only `opacity: 0` and `pointerEvents: 'none'`, plus `aria-hidden` on its wrapper, so the inner `Pressable` keeps `tabindex="0"`. The navigator exposes only `overlayColor` (and `overlayAccessibilityLabel`) to app code, so there is no prop that could change this without patching `node_modules`.
- **Fix:** one rule in `src/global.css`, which loads on the web only:
  `[aria-hidden='true'] > [role='button'][aria-label='Close drawer'] { visibility: hidden; }`
  - While the drawer is closed, the button is hidden, and a hidden element cannot take focus. The button is transparent, so nothing changes on screen.
  - When the drawer opens, `aria-hidden` becomes `false` and the button can be clicked and focused again.
  - This covers single-module users and dual-module users alike, and the navigator structure is unchanged. Native is unaffected, because CSS does not apply there and `Overlay.native.js` already handled this.
- **Regression test:** `src/navigations/__tests__/drawer-overlay-web.test.tsx` (new).
  - It renders the library's web `Overlay.js` with react-native-web to HTML, loads it into a `JSDOM` with `src/global.css`, and checks the computed `visibility`: `hidden` when closed, `visible` (with `tabindex="0"`) when open.
  - The closed case failed before the rule was added. A `JSDOM` instance is used instead of the jsdom test environment, because jest-expo's setup cannot run in that environment.
- **Browser check:** I started a temporary `npx expo start --web --port 8095` in `citypass/`, then stopped it.
  - In headless Chromium, the served `src_global_css` sheet contains the rule.
  - An element with the overlay's structure under `aria-hidden="true"` computed to `visibility: hidden` and could not be focused. Under `aria-hidden="false"`, it could be focused.
  - **Not checked:** a full signed-in Tab walk through the real drawer, because no emulator credentials were available to me. QA should do one on the web.

### Gates (fix cycle 2, `citypass/`, each run alone)
- `npx jest --ci`: exit 0, 63 suites, 824 tests. Cycle 1 had 62 suites and 814 tests. This cycle added 10 tests:
  - 5 in `route-list-offline`;
  - 2 in `firebase-errors`;
  - 1 in `CheckInScreen`;
  - 2 in the new `drawer-overlay-web` suite.
  - No existing assertion was changed. The only edits to existing tests are the helper rename and the new imports.
- `npx tsc --noEmit`: exit 0.
- `npx expo lint`: exit 0.
- Backend and portal: not touched, so their gates were not re-run.

### Files changed in fix cycle 2
- **Source:** `src/hooks/use-sweeper-board.ts`, `src/hooks/use-auth.tsx`, `src/services/firebase/errors.ts`, `src/screens/sweepers/CheckIn/CheckInScreen.tsx`, `src/utils/check-in-errors.ts`, `src/global.css`
- **Tests and fakes:**
  - new: `src/navigations/__tests__/drawer-overlay-web.test.tsx`;
  - added cases: `route-list-offline.test.tsx`, `CheckInScreen.test.tsx`, `firebase-errors.test.ts`;
  - fake: `jest/fakes/firestore-sdk.ts` (`refuse`);
  - rename only: `RouteListScreen.test.tsx`, `check-in-router.test.tsx`, `outbox-restart.test.tsx`.
- **Not touched:** `android/`, `ios/`, `eas.json`, the rules, `citypass-portal/src`. Nothing was committed, deployed or built with EAS.
