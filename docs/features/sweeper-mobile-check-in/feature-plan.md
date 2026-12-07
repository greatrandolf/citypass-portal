# Feature plan: sweeper-mobile-check-in

## Request
Add a **Street Sweepers** check-in module to the existing CityPass mobile app in `citypass/` (Expo SDK 58, Android, today the vendor Verifier 1.1.0). A `streetSweeper` user picks a route, takes a photo, reads a live GPS fix, gives a 1–5 star work rating and calls the existing `submitRouteCheckIn` callable. The app shows whether the check-in was accepted, or why it was rejected. Users who hold both the vendor role and `streetSweeper` switch modules with a navigation drawer. The backend callable gains a validated `rating`.

### User decisions (final, not open)
- **U1. Same app.** `citypass/` gets a second module. A user with both the vendor module and `streetSweeper` gets a **navigation drawer** with "Vendor Management" and "Street Sweepers". A user with only one module sees only that module, with no drawer button and no swipe. A Super Admin holds every role, so they see both.
- **U2. Check-in flow.** Sign in, see the routes and the current shift occurrence (the v2 data model: districts, routes, recurring assignments and the D3 status rule), pick a route, take a camera photo, read the live location (expo-location, with accuracy), give a 1–5 star rating, and call `submitRouteCheckIn`. Show "accepted" or the reason for rejection.
- **U3. The rating is new.** `submitRouteCheckIn` accepts and validates `rating` (an integer from 1 to 5) and stores it on the check-in and on the route's `lastCheckIn`. Existing callers and tests keep working.
- **U4. Not in this feature:** the portal map hover box with cleaner photos and ratings, and the portal screen of captured photos. See "Follow-ups".
- **Constraints:** no git commits, no deploys, emulators only for test data (scripts refuse any host other than `127.0.0.1`), mobile testing is Jest-only, and the EAS build is a later rollout step that needs the user's approval.

### Decisions this plan makes
- **M1. Rating: required in the app, optional on the wire.**
  - The app always sends `rating`. Submit stays disabled until a star is chosen.
  - The server accepts a missing or `null` rating and stores `rating: null`. This keeps `dev-check-in.ts`, the existing emulator tests (AC-26..28 of street-sweepers-v2) and any other caller working with no edits.
  - When `rating` is present it must be an integer from 1 to 5. Anything else fails `invalid-argument` (a shape error, like the other check-in fields).
  - The response (`CheckInDto`) gains `rating: number | null`. This is an additive field.
  - A duplicate (same `clientRequestId`) returns the **stored** rating. A retry never changes it.
- **M2. Who sees which module.**
  - Vendor module = the existing `canScan(roles)` (`inspector` or `officer`). It is **unchanged**, so officer-only accounts keep the Verifier exactly as today.
  - Sweepers module = `canSweep(roles)` = `hasRole(roles, 'streetSweeper')`. The backend `requireSweeperStaff` matches this, and also needs an active `officers` doc. A server `permission-denied` is shown as a message (AC-25).
  - `landingPath(roles)`: `/` if `canScan`, else `/sweepers` if `canSweep`, else `/home`.
- **M3. Navigation structure (Expo Router, SDK 58).**
  - `expo-router/drawer` ships inside expo-router 58. It uses its vendored react-navigation drawer and `react-native-drawer-layout`, which expo-router depends on and which is already in `node_modules`. `react-native-gesture-handler` 3.3 and `react-native-reanimated` 4.7.1 are already installed. **`@react-navigation/drawer` is not needed and must not be added.** This was checked in `node_modules/expo-router/package.json` (`exports["./drawer"]`, `dependencies["react-native-drawer-layout"]`). The developer still reads the v58 drawer docs (step 1).
  - The signed-in module area moves into a new group `src/app/(app)/` whose `_layout.tsx` is a `Drawer`:
    - `(app)/(scanner)/…`: the existing vendor routes, **moved unchanged**. Groups do not change URLs, so `/`, `/results`, `/account`, `/result/[scanId]` and `/vendor/[scanId]` stay the same.
    - `(app)/sweepers/…`: new. `/sweepers` is the route list, `/sweepers/check-in/[routeId]` is the check-in, and `/sweepers/account` is the account screen for sweeper-only users.
    - `Drawer.Protected guard={canScan} redirectTo={landingPath}` wraps `(scanner)`, and `Drawer.Protected guard={canSweep} redirectTo={landingPath}` wraps `sweepers`.
  - Root Stack: `Stack.Protected guard={hasAnyModule(roles)} redirectTo="/home"` wraps `(app)`. `(home)` (No modules) is unchanged.
  - Drawer options:
    - `headerShown: false`, because the app keeps its own navy `AppHeader`.
    - `swipeEnabled` only when the user has both modules.
    - A custom `drawerContent`: the user's name, then "Vendor Management" and "Street Sweepers" with the active one marked.
    - Both modules show an `IconButton` "Open menu" (icon `menu`) as the `AppHeader` `leading` **only when** the user has both modules. Otherwise the header keeps the seal.
  - `GestureHandlerRootView` (style `flex: 1`) wraps the root navigator. The drawer needs it; check the v58 docs.
- **M4. Data reads in the app.**
  - The app reads the four sweeper collections directly with the Firebase JS SDK Firestore (`firebase/firestore`, already in the `firebase` package; no new npm package). The v2 "Mobile contract" and its rules (`isActiveSweeperStaff`) already allow this. **No rules change.**
  - Reads:
    - all `sweeperDistricts`
    - `sweeperRoutes where districtId == <selected>`
    - `sweeperAssignments where status == 'active'`
    - **only** the `sweeperCleaners` docs referenced by live assignments of the loaded routes (`documentId() in […]`, chunks of 30)
  - Never `sweeperCheckIns`.
  - Firestore uses the default memory cache, so no personal data is persisted to disk.
  - The emulator is connected via `connectFirestoreEmulator(db, emulatorHost(), EMULATOR_PORTS.firestore)` when `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`. `EMULATOR_PORTS.firestore` already exists.
  - Refresh: on screen focus, by pull-to-refresh, and every 60 s while the list is focused. A 30 s `useNow` clock recomputes statuses. There is no TanStack Query in this app, so this is plain hooks.
- **M5. Status and shift on the device** are display only. Pure modules are **copied on purpose** (like `validation.ts`), never imported across projects:
  - `src/utils/sweeper-schedule.ts` with the same names as the portal: `MANILA_OFFSET_MINUTES = 480`, `manilaToday`, `occurrenceOn`, `currentOccurrence(a, now, earlyMinutes)`, `routeStatus`, `routeStatusText`, `formatShift`, `formatManilaTime`, and the constant `CHECK_IN_EARLY_MINUTES = 15`.
  - `src/utils/geo.ts` with `pointInPolygon`.
  - The server stays authoritative for the shift (server clock) and the polygon.
  - The app **does not block** Submit on its own shift or polygon result, because a phone clock can be wrong. It shows them as advice ("Check-in open until 8:00 AM", "No shift in progress", "Inside the route area", "Outside the route area").
- **M6. Location (expo-location, foreground only).**
  - Permission is requested only when the check-in screen opens, never at app start and never for vendor-only users.
  - While the check-in screen is focused, the app watches position at high accuracy. The subscription is removed on blur or unmount.
  - The fix used for Submit is the latest one. It must have `accuracy ≤ 50 m` (`MAX_CHECK_IN_ACCURACY_M`, the same as the server) and be at most 30 s old (`MAX_FIX_AGE_MS`).
  - Approximate-only permission (Android 12+) shows "Turn on precise location for CityPass Verifier" with **Open settings**.
  - A fix flagged as mocked (`coords.mocked` / the SDK 58 equivalent; verify in the docs) blocks Submit with "Turn off mock-location apps to check in."
  - No background location. The manifest must contain neither `ACCESS_BACKGROUND_LOCATION` nor `FOREGROUND_SERVICE_LOCATION` (AC-31).
- **M7. Photo.**
  - A new `CheckInCamera` component uses `expo-camera` `CameraView` (back camera, no barcode handler) and the existing `cameraState` util, `CAMERA_MESSAGES` and `openAppSettings`.
  - It calls `takePictureAsync({ quality: 0.8 })` **without** `exif: true` or `additionalExif`.
  - The photo is resized with the existing `prepareReportJpeg` (long edge 1600 px, JPEG q 0.7, ≤ 2 MB, re-encoded so no EXIF is carried), imported as is. `report-jpeg.ts` is **not modified**.
  - The camera file is deleted right after the resize.
  - Nothing is written to the gallery, and no `expo-media-library` is added.
  - The camera is mounted only while the check-in screen is focused, so there is one preview at a time and the vendor viewfinder unmounts when the other module is focused.
- **M8. Offline and poor signal: an on-device outbox, no silent loss.**
  - **Before** the first call, each capture (`clientRequestId` + routeId + fix + rating + capturedAt + owner uid + the resized JPEG) is written to `Paths.document/sweeper-outbox/{clientRequestId}.json` and `.jpg` (expo-file-system `File` / `Directory`).
  - Errors are classified by a pure `classifyCheckInError` into these outcomes:

    | Outcome | Errors | What happens |
    |---|---|---|
    | `accepted` | `duplicate` false or true | The item is deleted. |
    | `retry` | `unavailable`, `internal`, `deadline-exceeded`, `resource-exhausted`, a network failure, or an unknown error | The item stays as **Not sent yet**. |
    | `fixable` | `outside-route`, `low-accuracy` | The item stays. The screen offers **Update location and retry**, which keeps the photo, the rating and the **same** `clientRequestId` with a new fix. |
    | `final` | `no-active-shift`, `photo-invalid`, `route-not-found`, `not-owner`, `permission-denied`, `unauthenticated`, `invalid-argument` | The reason is shown. The item is deleted when the user dismisses it, or at once if they leave the screen. |

  - Automatic retries of `retry` items use the **same** `clientRequestId`, so the server's idempotency applies. They run when the app returns to the foreground (`AppState` `active`), when the route list gains focus, and by **Retry** / **Retry all**.
  - Only one send per item runs at a time.
  - **Retake photo** creates a new `clientRequestId` and deletes the old item.
  - The outbox survives an app restart, so the route list shows "N check-ins not sent yet".
  - Leaving the check-in screen with a capture that was not sent asks "Leave without sending? This check-in will be saved on this phone and sent when you are back online." The choices are **Keep and leave** and **Discard**.
  - **Retention:**
    - Items are tagged with the owner uid. On sign-in of a **different** uid, the other owner's items are deleted, so no one else's photo or location stays readable. Phones are enrolled per account, so this is rare.
    - Items older than 24 h are deleted at app start, with a one-time notice: "N unsent check-ins older than 24 hours were deleted."
    - Sign-out keeps the items. The Account screen shows "You have N check-ins not sent yet. They are sent after you sign in again." when N > 0.
  - **Known limit (server rule D8/D9):** a check-in delivered after its shift window is rejected `no-active-shift`, even if it was captured in time. The app says so (Q1).
- **M9. Web.** The sweepers routes render on web, so typed routes and SSR still build. The check-in screen shows "Check-ins are available in the Android app." because `prepareReportJpeg` rejects on web, and the app is Android-only. iOS is not a target.
- **M10. Version.** `app.json` `expo.version` goes from 1.1.0 to **1.2.0**. The display name stays "CityPass Verifier" (Q5).
  - The camera permission text becomes "Allow CityPass Verifier to use the camera to scan vendor ID QR codes and take street-sweeping check-in photos."
  - A new APK is required, because expo-location and expo-crypto are native modules. It is a later rollout step that needs the user's approval (see Rollout).
- **M11. `clientRequestId`** is `Crypto.randomUUID()` from `expo-crypto`, a new SDK 58 module. Hermes has no guaranteed `crypto.randomUUID`, and the server requires a UUID v4.

## Open questions (only the user can answer; each has a default the developer implements)
- **Q1. Late delivery.** A check-in captured during the shift but delivered after the window closes (no signal) is rejected `no-active-shift`, because the server clock is authoritative (v2 D8). Should the server accept it based on the device `capturedAt`, within a grace period? **Default: no.** The app explains the rejection.
- **Q2. Route visibility.** No data links an inspector account to districts. Should a `streetSweeper` user see every district, or only assigned ones? **Default: every district**, with a District selector that remembers the last choice for the session.
- **Q3. Mock location.** Should the app block check-ins when Android reports a mocked fix? **Default: yes, block on the device.** The server is not told (no contract change).
- **Q4. Retention** of check-in photos, GPS fixes and ratings on the server (v2 Q6). It is still undecided and must be decided before production use.
- **Q5. App name and version.** Keep "CityPass Verifier" and bump to 1.2.0? **Default: yes.**
- **Q6. Should the rating become mandatory on the server** once every caller sends it? **Default: no** in this feature (M1).

## Architecture notes

### Reuses
- **Backend:** `sweepers/input.ts` (`parseCheckInInput`), `sweepers/store.ts` (`CheckInDoc`, `LastCheckInDoc`, `toCheckInDto`), `submit-route-check-in.ts`, `test/emulator/sweepers.test.ts` helpers (`checkIn`, `assign`, `failure`, `seedArea`), `test/unit/sweepers-input.test.ts`, and `scripts/dev-check-in.ts` (host guard unchanged).
- **Mobile (`citypass/`):**
  - `services/auth.ts` (`hasRole`, `canScan`, `ROLE_LABELS`), `hooks/use-auth.tsx`, `AppHeader`, `DocumentTitle`
  - `@packages/ui` `Button`, `IconButton`, `Banner`, `Card`, `Badge`, `Icon`
  - `useTheme`, `Typography`, `useBreakpoint`
  - `services/firebase/callables.ts` (`callFunction`), `firebase/dto.ts` (`CallableContract`), `firebase/errors.ts` (`functionsCode`; a local `detailsReason` helper to be exported), `firebase/config.ts` (`emulatorsEnabled`, `emulatorHost`, `EMULATOR_PORTS.firestore`), `firebase/app.ts`
  - `firebase/report-jpeg.ts` (`prepareReportJpeg`, `base64ByteLength`)
  - `utils/camera-state.ts`, `constants/camera-messages.ts`, `services/camera.ts` (`openAppSettings`, `CAN_OPEN_SETTINGS`)
  - `screens/scanner/Account/AccountScreen` (reused at `/sweepers/account`)
  - Jest: `jest/fakes/camera.tsx` (`cameraControl`), `jest/fakes/auth.ts` (`__signInAs`, `TEST_SWEEPER`, `TEST_INSPECTOR`), `renderRouter` + `jest/app-routes.tsx`, and the `jest/fakes/report-photo-files.ts` pattern for injected file operations
- **Pattern sources:** `scans.firebase.ts` (injectable backend + error mapping), `report-photo-store.ts` (pure store over injected files), and the portal's `sweeper-schedule.ts` / `geo.ts` (copied, not imported).

### New (mobile)
- **Navigation:**
  - `src/navigations/ModulesNavigator/` with `ModulesDrawer.tsx` (the Drawer, guards, options), `ModulesDrawerContent.tsx` (name, two items, active state) and `MenuButton.tsx` (the "Open menu" `IconButton`, rendered only when `canScan && canSweep`).
  - `src/navigations/SweepersNavigator/SweepersStack.tsx`.
- **Services:**
  - `services/sweepers.ts` (contract and types)
  - `services/sweepers.firebase.ts` (`createFirebaseSweeperService({ backend, call, prepareJpeg })`)
  - `services/firebase/firestore.ts` (lazy `getAppFirestore()` + emulator)
  - `services/firebase/sweeper-backend.ts` (Firestore reads + doc mappers)
  - `services/location.ts` (a thin expo-location wrapper; `.web.ts` reports "unsupported")
  - `services/check-in-outbox-files.ts` (`.web.ts` is a no-op)
  - `services/request-id.ts` (`newRequestId()` via expo-crypto)
- **Utils:** `sweeper-schedule.ts`, `geo.ts`, `check-in-errors.ts` (`classifyCheckInError`, `CHECK_IN_MESSAGES`), `check-in-outbox.ts` (a pure store over injected files), `location-fix.ts` (`fixProblem(fix, now)` → `null | 'low-accuracy' | 'stale' | 'mocked'`).
- **Hooks:** `use-now.ts`, `use-sweeper-board.ts` (districts, routes, assignments, cleaners; focus, interval and pull refresh), `use-location-fix.ts` (permission + watch tied to focus), `use-check-in-outbox.tsx` (`CheckInOutboxProvider`: load, owner purge, 24 h purge, auto retry on AppState and focus).
- **Screens** (`src/screens/sweepers/`):
  - `RouteList/` (`RouteListScreen`, `RouteRow`, `DistrictPicker`, `OutboxBanner`)
  - `CheckIn/` (`CheckInScreen`, `CheckInCamera`, `LocationPanel`, `StarRating`, `CheckInResult`, `LeaveDialog`, `CheckInScreen.web.tsx` fallback)

### Service contract (mobile)
```ts
export type LatLng = { lat: number; lng: number };
export type District = { id: string; name: string };
export type SweeperRoute = { id: string; districtId: string; number: number; label: string; street: string;
  polygon: LatLng[]; lastCheckIn: { checkInId: string; assignmentId: string; occurrenceDate: string; at: string; rating: number | null } | null };
export type Assignment = { id: string; cleanerId: string; routeId: string; daysOfWeek: IsoWeekday[];
  startMinute: number; endMinute: number; startDate: string; endDate: string | null; status: 'active' | 'ended' };
export type Cleaner = { id: string; fullName: string };
export type CheckInRequest = { clientRequestId: string; routeId: string; location: { lat: number; lng: number; accuracyM: number };
  photoBase64: string; capturedAt: string; rating: 1 | 2 | 3 | 4 | 5 };
export type CheckInAccepted = { checkInId: string; routeId: string; assignmentId: string; cleanerId: string;
  occurrence: { date: string; start: string; end: string }; receivedAt: string; duplicate: boolean; rating: number | null };
export type CheckInErrorReason = 'outside-route' | 'low-accuracy' | 'no-active-shift' | 'photo-invalid' | 'route-not-found'
  | 'not-owner' | 'not-authorized' | 'invalid-request' | 'network';
export class CheckInError extends Error { reason: CheckInErrorReason }
export interface SweeperService {
  listDistricts(): Promise<District[]>;                       // sorted by name
  listRoutes(districtId: string): Promise<SweeperRoute[]>;    // sorted by number
  listActiveAssignments(): Promise<Assignment[]>;
  getCleaners(ids: readonly string[]): Promise<Cleaner[]>;    // only the requested IDs
  prepareJpeg(photoUri: string): Promise<string>;             // base64; wraps prepareReportJpeg
  submitCheckIn(req: CheckInRequest): Promise<CheckInAccepted>; // throws CheckInError
}
```
`firebase/dto.ts` gains `submitRouteCheckIn: { req: { clientRequestId; routeId; location; photo: { contentType: 'image/jpeg'; data }; capturedAt?; rating? }; res: CheckInAccepted }`.

### Backend change (small)
- `input.ts`:
  - `CheckInInput` gains `rating: number | null`, and the allowed keys gain `"rating"`.
  - Rule: `undefined` or `null` → `null`; otherwise `Number.isInteger(v) && v >= 1 && v <= 5`, else `HttpsError("invalid-argument", "rating must be a whole number from 1 to 5.")`.
- `store.ts`:
  - `CheckInDoc.rating: number | null`, and `LastCheckInDoc.rating?: number | null` (optional, because older docs lack it).
  - `CheckInDto.rating: number | null`. `toCheckInDto` maps `c.rating ?? null`.
- `submit-route-check-in.ts`: writes `rating: input.rating` into the check-in doc and into `lastCheckIn`. The order of checks, the messages and the logs are unchanged. Logs keep only routeId, reason and uid.
- `scripts/dev-check-in.ts`: optional `--rating <1-5>`. It is validated locally and sent only when given. The host guard is unchanged.
- No change to rules, indexes, other callables or the portal. The portal's `lastCheckInFromDoc` ignores the new field, so it needs no change.

### Error → message map (mobile, `CHECK_IN_MESSAGES`)
| Server | Reason | Outcome | Message |
|---|---|---|---|
| `failed-precondition` | `outside-route` | fixable | "You are outside Route N. Move inside the route area, then update your location and retry." |
| `failed-precondition` | `low-accuracy` | fixable | "Your location is not accurate enough (needs 50 m or better). Wait for a better GPS signal and retry." |
| `failed-precondition` | `no-active-shift` | final | "Route N has no shift in progress right now. Check-ins open 15 minutes before a shift starts and close when it ends." |
| `failed-precondition` | `photo-invalid` | final | "The photo could not be used. Retake it." |
| `not-found` | `route-not-found` | final | "This route no longer exists. Refresh the route list." |
| `permission-denied` | `not-owner` | final | "This check-in was already sent from another account." |
| `permission-denied` / `unauthenticated` | (none) | final | "Your account cannot send check-ins. Sign in again or ask your administrator." |
| `invalid-argument` | (none) | final | "The app sent an invalid check-in. Update the app or contact support." |
| `unavailable` / `internal` / `deadline-exceeded` / `resource-exhausted` / network / unknown | (none) | retry | "Not sent yet. Your check-in is saved on this phone and will be sent when you are back online." |

## Affected areas
- **Screens:**
  - **New:** `RouteListScreen`, `CheckInScreen` (+ web fallback).
  - **Reused:** `AccountScreen` at `/sweepers/account`. It is changed only to show the unsent-check-ins note when N > 0.
  - **Unchanged:** every vendor screen.
- **Components:** new `CheckInCamera`, `LocationPanel`, `StarRating`, `CheckInResult`, `RouteRow`, `DistrictPicker`, `OutboxBanner`, `LeaveDialog`, `ModulesDrawerContent`, `MenuButton`. `ScannerScreen` and `ScanHistoryScreen` get the `MenuButton` as `AppHeader` `leading`. It renders nothing for single-module users, so their output is unchanged. `AppHeader` is unchanged.
- **Hooks / services / types:** see "New (mobile)". `services/auth.ts` gains `SWEEPER_ROLES`, `canSweep`, `hasAnyModule` and `landingPath`. `services/index.ts` and `instances.ts` export and wire `sweeperService`. `firebase/dto.ts`, `firebase/errors.ts` (export `detailsReason`) and `firebase/index.ts` change.
- **Navigation:**
  - New `(app)` Drawer group, with `(scanner)` moved into it.
  - New `sweepers` routes.
  - Root guards in `RootNavigator.tsx`, plus `GestureHandlerRootView` and `CheckInOutboxProvider`.
  - `jest/app-routes.tsx`.
- **APIs:** `submitRouteCheckIn` (`rating`). Firestore reads of the four readable sweeper collections. No new callable. No rules change.
- **Config:** `app.json` (expo-location plugin, Android permissions, `blockedPermissions`, version, camera text), `package.json` / lockfile (`expo-location`, `expo-crypto`), `jest.setup.tsx` (mocks).

## Dependencies and risks
- **Packages** (always `npx expo install` from `citypass/`; no `bun.lock`, so npx):
  - `expo-location` (native)
  - `expo-crypto` (native)
  - **Not added:** `@react-navigation/drawer` (vendored in expo-router 58), any netinfo package (retry is driven by AppState and focus), `expo-media-library`.
- **Native / dev build needed: yes.**
  - expo-location and expo-crypto are native modules, and the manifest gains location permissions. The installed 1.1.0 APK and any current dev build **cannot** run this feature. A new APK (EAS `preview`, version 1.2.0) is needed.
  - Jest needs no build.
  - `android/` exists locally (from `expo run:android`) and is git-ignored. Never edit it by hand. Before any local device run, `npx expo prebuild --clean -p android` would regenerate it, but that is not part of this feature.
- **Expo docs the developer must read before coding** (versioned SDK 58; this planner had no web access, so record each page and any difference in `implementation-notes.md`). Start at `https://docs.expo.dev/llms.txt`.
  - `https://docs.expo.dev/versions/v58.0.0/sdk/location/`: `requestForegroundPermissionsAsync`, `PermissionResponse.android.accuracy` (fine / coarse), `watchPositionAsync` + `LocationSubscription.remove`, `Accuracy`, `LocationObject.coords.accuracy` / `.mocked` and `timestamp`, `hasServicesEnabledAsync`, config plugin keys (`locationWhenInUsePermission`, `isAndroidBackgroundLocationEnabled: false`, `isAndroidForegroundServiceEnabled: false`).
  - `…/v58.0.0/sdk/crypto/`: `randomUUID()`.
  - `…/v58.0.0/sdk/filesystem/`: `File` / `Directory` / `Paths.document`; writing base64 or bytes and reading them back.
  - `…/v58.0.0/sdk/camera/`: `takePictureAsync` options (`exif` default), `useCameraPermissions`.
  - Router: `router/advanced/drawer` (Drawer layout, `drawerContent`, `GestureHandlerRootView` requirement), `router/advanced/protected` (`Drawer.Protected`, `redirectTo`), `router/basics/notation` (groups), `router/reference/typed-routes`.
  - `guides/permissions` and the `android.permissions` / `android.blockedPermissions` app config reference.
  - Firebase JS SDK v13: `initializeFirestore` / `getFirestore` in React Native (long-polling auto-detect), `connectFirestoreEmulator`, `documentId()` `in` limits (30).
- **Risks:**
  - **Route restructure.** Moving `(scanner)` into `(app)` could change vendor behaviour. Mitigations: URLs are unchanged, and every vendor test file passes unchanged except the two sweeper cases listed in AC-13. The scanner `ScannerStack` and `ScannerTabs` are not edited.
  - **Drawer in Jest.** react-native-drawer-layout needs gesture-handler and reanimated in Jest. The reanimated resolver is already configured. If needed, add `react-native-gesture-handler/jestSetup` to `jest.setup.tsx` and note it.
  - **Drawer swipe versus the camera.** An edge swipe could open the drawer over the viewfinder. Swipe is enabled only for dual-module users, and the camera unmounts on blur. Set `swipeEdgeWidth` small (for example 24) and verify on a device in rollout.
  - **Firestore on React Native.** WebChannel and long polling are known trouble spots. Use `initializeFirestore(app, {})` with the v13 defaults (long-polling auto-detect). Failures surface as a load error banner with Retry, and are verified on a device in rollout.
  - **Payload on poor signal.** About 200–500 KB of base64, at most about 2.7 MB. Timeouts are classified `retry`, and idempotency makes the resend safe. If needed, raise the callable timeout via the `httpsCallable` `timeout` option and record it.
  - **Phone clock wrong.** Statuses are advice only (M5), and the server decides.
  - **GPS spoofing.** Mitigations: the mocked-fix block (Q3), the 50 m accuracy cap, the server clock, and the photo kept for audit. This is not fully solvable on the client. It is documented.
  - **Late delivery rejected** (Q1). The app explains it, so the user is never told "accepted" falsely.
  - **Privacy (RA 10173).**
    - Data minimisation: only the needed cleaner docs are read, kept in memory only.
    - Photo: re-encoded, carrying no EXIF, never in the gallery, deleted after sending.
    - Location: foreground only, and only on the check-in screen.
    - Outbox: owner-scoped, with a 24 h cap.
    - The screen shows a notice: "The photo and your location are sent to Cebu City to verify this check-in. Photograph the swept street; avoid people's faces and plate numbers."
    - Server retention is still open (Q4).
  - **Emulators use the real project id.** Seed and dev scripts keep `assertLocalEmulators` (127.0.0.1 only). No `firebase deploy`.
  - **EAS archive.** With `EAS_NO_VCS=1` the archive may include the local `android/` folder unless `.easignore` excludes it. A stale `android/` would ignore the new app.json permissions. The release reviewer checks this before the build (Rollout).

## Implementation steps
1. **Docs and notes.** Read every doc page listed above, then start `citypass-portal/docs/features/sweeper-mobile-check-in/implementation-notes.md` with the pages and what each confirmed or changed.
2. **Backend: rating.**
   - Change `input.ts`, `store.ts` and `submit-route-check-in.ts` (M1).
   - `test/unit/sweepers-input.test.ts`: **add** cases (accepted 1 and 5; null and absent → null; rejected 0, 6, 2.5, "3", true, NaN, Infinity).
   - `test/emulator/sweepers.test.ts`: **add** a describe "rating (sweeper-mobile-check-in)" for AC-2..AC-5.
   - `dev-check-in.ts`: `--rating`. Add a README note.
   - Run `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator` from `citypass-backend/functions/`.
3. **Mobile dependencies and config.**
   - `npx expo install expo-location expo-crypto`.
   - `app.json`:
     - plugin `["expo-location", { "locationWhenInUsePermission": "Allow CityPass Verifier to use your location to verify street-sweeping check-ins.", "isAndroidBackgroundLocationEnabled": false, "isAndroidForegroundServiceEnabled": false }]` (keys per the docs)
     - add `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` to `android.permissions`
     - `android.blockedPermissions: ["android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.FOREGROUND_SERVICE_LOCATION"]`
     - camera text, `version` 1.2.0
   - `jest.setup.tsx`: mock `expo-location` (`jest/fakes/location.ts`) and `expo-crypto` (`jest/fakes/crypto.ts`, deterministic UUID v4 sequence), and mock `@/services/check-in-outbox-files` (`jest/fakes/check-in-outbox-files.ts`).
   - Run `npx expo-doctor` and `npx expo config --type introspect` (read the Android permissions; do **not** run prebuild).
4. **Roles and landing.** In `services/auth.ts` add `SWEEPER_ROLES`, `canSweep`, `hasAnyModule` and `landingPath`, and update the header comment. Add unit tests in `services/__tests__/auth.test.ts` (new cases only).
5. **Navigation.**
   - Move `src/app/(scanner)/**` to `src/app/(app)/(scanner)/**` (content unchanged).
   - Add `src/app/(app)/_layout.tsx` → `ModulesDrawer`, and `src/app/(app)/sweepers/_layout.tsx` → `SweepersStack`, with placeholder route files for `index`, `check-in/[routeId]` and `account`.
   - `RootNavigator.tsx`: the `hasAnyModule` guard, `GestureHandlerRootView`, and `landingPath` redirects.
   - `MenuButton` in the `ScannerScreen` / `ScanHistoryScreen` / `AccountScreen` headers (`leading`), shown only for dual-module users.
   - Update `jest/app-routes.tsx`.
   - Update **only** the intentionally changed sweeper cases (AC-13), and add `src/navigations/__tests__/modules-drawer.test.tsx`.
   - Regenerate typed routes, then run `npx tsc --noEmit`.
6. **Sweeper data service.**
   - `services/sweepers.ts`, `firebase/firestore.ts`, `firebase/sweeper-backend.ts` (doc mappers: polygons from `{lat,lng}` maps, timestamps to ISO, `lastCheckIn.rating ?? null`), `sweepers.firebase.ts` (`submitCheckIn` builds the wire request, `toCheckInError`), the `dto.ts` contract, and `instances.ts` / `index.ts`.
   - Add `jest/fixtures/sweepers.ts`: synthetic data with district `district-2` "District 2", three square routes near Cebu, and fictional cleaners `SAMPLE, ALPHA` / `SAMPLE, BRAVO`.
   - Add `jest/fakes/sweepers.ts`: an in-memory fake with `__setSubmitOutcome(…)`, `__setFailure`, `__calls`, `__reset`. Wire it in `jest/fakes/index.ts`.
   - Tests: `services/__tests__/sweepers.firebase.test.ts` (mapping, request shape, error mapping for every reason).
7. **Pure utils.** `sweeper-schedule.ts`, `geo.ts`, `check-in-errors.ts`, `location-fix.ts` and `check-in-outbox.ts`, with unit tests (Manila instants as in the portal tests, run once with `TZ=America/New_York` via fixed instants).
8. **Hooks.** `use-now.ts`, `use-sweeper-board.ts`, `use-location-fix.ts` and `use-check-in-outbox.tsx`, with tests (fake timers, AppState events, focus).
9. **Route list screen** `/sweepers`: `DistrictPicker`, `RouteRow` list, pull-to-refresh, `OutboxBanner` ("N check-ins not sent yet" + **Retry all**), empty and error states, and the header **Account** button for sweeper-only users. Component tests.
10. **Check-in screen** `/sweepers/check-in/[routeId]`:
    - Route header (number, label, cleaner names, shift and status text).
    - Privacy notice.
    - `CheckInCamera` → preview + **Retake**.
    - `LocationPanel` (accuracy, age, inside/outside advice, permission states, **Open settings**).
    - `StarRating`.
    - **Send check-in** (disabled with a visible reason until photo + good fix + rating).
    - The send flow: prepare → outbox write → submit → classify.
    - `CheckInResult` (accepted / duplicate / rejection message + action).
    - `LeaveDialog`.
    - The web fallback.
    - Component and router tests.
11. **Outbox wiring.** `CheckInOutboxProvider` in `RootNavigator` (active only for `canSweep` users), owner purge on user change, the 24 h purge notice, the AccountScreen note, and auto retry. Tests.
12. **Verification and notes.**
    - From `citypass/`: `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`, `npx expo config --type introspect` (permissions).
    - From `citypass-backend/functions/`: the four backend gates.
    - Run the static greps in AC-30 and AC-35.
    - Check `git status` scope against the list below.
    - Finish `implementation-notes.md`.
    - No EAS command, no deploy, no commit.

## Acceptance criteria
**Tags:**
- **[bu]** backend unit
- **[be]** backend emulator suite
- **[mu]** mobile unit (Jest)
- **[mc]** mobile component (RNTL)
- **[mr]** mobile router test (`renderRouter` + `appRoutes()`)
- **[code]** static check
- **[cmd]** command run
- **[device]** deferred to rollout; needs user approval and is not part of this feature's gates

### A. Backend rating
- **AC-1 Parse [bu].** `parseCheckInInput` with every other field valid:
  - It returns `rating: 4` for `4`, and `1` / `5` at the bounds.
  - It returns `rating: null` when `rating` is absent or `null`.
  - It throws `invalid-argument` "rating must be a whole number from 1 to 5." for `0`, `6`, `2.5`, `"3"`, `true`, `NaN` and `Infinity`.
  - Every existing `parseCheckInInput` case still passes unchanged.
- **AC-2 Stored [be].** Given an all-day assignment on route R, when a valid in-polygon check-in is sent with `rating: 4`, then:
  - the response has `rating: 4` and `duplicate: false`
  - `sweeperCheckIns/{id}.rating == 4`
  - `sweeperRoutes/R.lastCheckIn.rating == 4`
- **AC-3 Backward compatible [be + cmd].**
  - A check-in without `rating` is accepted, with `rating: null` in the response, the doc and `lastCheckIn`.
  - The existing street-sweepers-v2 tests (AC-1, AC-26..AC-28 in `sweepers.test.ts`) pass **with no edits to those test cases**. The diff of `sweepers.test.ts` and `sweepers-input.test.ts` contains only added lines.
  - `npm run dev:check-in -- --route d2-r01 --where inside` (no `--rating`) still succeeds against the local emulators. `--rating 7` exits non-zero before any Firebase call.
- **AC-4 Duplicate keeps the stored rating [be].** Resending the same `clientRequestId` with `rating: 2` after an accepted `rating: 4` returns `duplicate: true` and `rating: 4`. The doc and `lastCheckIn` still have 4, and there is still one doc and one Storage object.
- **AC-5 Rejections unchanged [be].** With `rating: 3`, the outside-route, low-accuracy, no-active-shift and photo-invalid cases fail with the same code and reason as before, and leave no doc and no Storage object. A bad rating (`rating: 9`) fails `invalid-argument` and leaves nothing.
- **AC-6 Backend gates [cmd].** From `citypass-backend/functions/`, `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator` pass in this cycle.

### B. Modules, roles and the drawer
- **AC-7 Role helpers [mu].**
  - `canSweep(['streetSweeper']) === true` and `canSweep(['inspector']) === false`.
  - `hasAnyModule(['ccto']) === false`.
  - `landingPath` returns `/` for inspector, officer, `inspector+streetSweeper` and an expanded Super Admin. It returns `/sweepers` for `streetSweeper` and `admin+streetSweeper`. It returns `/home` for ccto, admin-only and bare `superAdmin`.
  - `canScan` is unchanged (its existing tests pass unchanged).
- **AC-8 Vendor-only users [mr].**
  - TEST_INSPECTOR and TEST_OFFICER land on `/` with the viewfinder, exactly as before.
  - There is no "Open menu" button on Scanner, Results or Account.
  - Opening `/sweepers` or `/sweepers/check-in/r1` redirects to `/`.
  - The expo-location permission request is never called.
- **AC-9 Sweeper-only users [mr].**
  - TEST_SWEEPER and an `admin+streetSweeper` user land on `/sweepers` and see the route list.
  - Opening `/`, `/results`, `/account` or `/result/scan-1` redirects to `/sweepers`.
  - `viewfinder` and `tab-scanner` are absent.
  - There is no "Open menu" button.
  - The header **Account** button opens `/sweepers/account`, which shows the "Street Sweepers" role badge and **Sign out**.
- **AC-10 Dual-module users [mr].** For a user with `['inspector','streetSweeper']` and for an expanded Super Admin:
  - They land on `/`, and the header shows "Open menu".
  - Pressing it shows the drawer with "Vendor Management" (selected) and "Street Sweepers".
  - Choosing "Street Sweepers" shows `/sweepers`, and the camera (`testID="camera"`) of the vendor viewfinder is no longer rendered.
  - Opening the drawer from the route list and choosing "Vendor Management" returns to `/` with the viewfinder.
  - Drawer items have accessible names and a selected state.
- **AC-11 No module [mr].** ccto, admin-only and bare `superAdmin` users still land on `/home` with "No modules available yet" (existing assertions unchanged).
- **AC-12 PIN activation [mr].** Completing activation as TEST_SWEEPER lands on `/sweepers`. As TEST_INSPECTOR it still lands on `/` with the viewfinder.
- **AC-13 Vendor regression [cmd + code].**
  - `npx jest` passes. Every pre-existing mobile test file passes **unchanged**, except these intentional updates, which must assert the new behaviour:
    - (a) in `role-routing.test.tsx`: the "a Street Sweeper … sent to /home" cases and the "an Admin of street sweepers is sent to /home" case now expect `/sweepers`
    - (b) in `CreatePinScreen.test.tsx`: "a Street Sweeper lands on /home" now expects `/sweepers`
  - The vendor screens' file contents, other than the moved route files (identical content) and the `MenuButton` `leading` prop, are unchanged.
  - The vendor URLs are unchanged.

### C. Route list
- **AC-14 Routes and shift [mc].** With the fixture at Mon 2026-12-07 04:10 Manila (a fixed clock), `/sweepers` shows:
  - a "District" picker (default `district-2`)
  - rows sorted by route number, each with "Route N · label", the assigned cleaner name(s) or "No cleaner assigned", the shift text (for example "Mon–Fri · 4:00–8:00 AM"), and the status text from the D3 rule ("Unassigned", "Off shift", "Awaiting check-in", "Checked in 4:12 AM")
  - a "Check-in open until 8:00 AM" badge on rows whose occurrence window `[start − 15 min, end)` contains now

  Status is never shown by colour alone.
- **AC-15 Schedule utils [mu].** The mobile `sweeper-schedule.ts` passes the same instants as portal AC-22 / AC-23:
  - Mon 04:00 Manila is in; 08:00 is out (end-exclusive).
  - 03:45 is open for check-in but not for status.
  - Saturday is out.
  - All-day 0–1440 is in at 23:59:59.
  - A `lastCheckIn` from yesterday reads "Awaiting check-in".

  `grep` shows no `getDay(` / `getHours(` / `getMinutes(` local getters in it.
- **AC-16 Minimal reads [mc + code].**
  - The fake service records `getCleaners` called only with the cleaner IDs of live assignments on the loaded district's routes. With two assigned routes it gets exactly those 2 IDs.
  - No code path reads `sweeperCheckIns`: `grep -rn "sweeperCheckIns" citypass/src` finds nothing.
  - The Firestore instance uses no persistent cache: `grep` finds no `persistentLocalCache` / `enableIndexedDbPersistence`.
- **AC-17 Refresh and errors [mc].**
  - The list reloads on focus and every 60 s while focused (fake timers; `__calls` count). A 30 s clock tick turns "Checked in" into "Off shift" at the occurrence end with no refetch.
  - A failing first load shows an error `Banner` "Could not load routes. Check your connection." with **Retry**. Retry after clearing the failure renders the rows.
  - A failing later refresh keeps the rows and shows an info banner.
  - Pull-to-refresh calls the service again.

### D. Check-in flow
- **AC-18 Camera [mc + code].**
  - On `/sweepers/check-in/r1` with camera permission undetermined, the screen shows **Allow camera**. When denied (cannot ask again), it shows **Open settings** (the existing camera messages).
  - When granted, **Take photo** calls `takePictureAsync` once with options that contain neither `exif: true` nor `additionalExif`. A preview then shows with **Retake**.
  - **Retake** deletes the previous camera file.
  - `grep` finds no `expo-media-library` dependency or import.
- **AC-19 Location permission [mc].**
  - The expo-location foreground permission is requested only when the check-in screen mounts, never on `/`, `/sweepers` or at app start.
  - Denied: "Location is off for CityPass Verifier. Allow location to check in." + **Open settings**, and Send is disabled.
  - Android coarse-only: "Turn on precise location for CityPass Verifier." + **Open settings**.
  - Location services off: "Turn on location services to check in."
- **AC-20 Live fix [mc + mu].**
  - The panel shows "Accuracy ± N m", updating with each watched fix.
  - `fixProblem` returns:
    - `low-accuracy` for 51 m
    - `stale` for a fix older than 30 s
    - `mocked` for a mocked fix
    - `null` for 12 m and 5 s old
  - **Send check-in** is disabled with the visible reason ("Waiting for a GPS accuracy of 50 m or better", "Turn off mock-location apps to check in.") until `fixProblem` is null.
  - The advisory line reads "Inside the route area" or "Outside the route area" from `pointInPolygon`, and never disables Send by itself.
- **AC-21 Rating [mc].**
  - The rating group "Work rating" has five buttons named "1 star" … "5 stars", each ≥ 44×44 px, with a selected state.
  - Send stays disabled ("Choose a work rating") until one is chosen.
  - Choosing 4 then 2 leaves 2 selected.
- **AC-22 Request [mc + mu].**
  - With a photo, a 12 m fix and 4 stars, **Send check-in** calls `submitCheckIn` once with: `clientRequestId` matching UUID v4 (from the `expo-crypto` mock), `routeId: 'r1'`, the latest fix's `lat` / `lng` / `accuracyM`, `photoBase64` from `prepareJpeg`, an ISO `capturedAt`, and `rating: 4`.
  - `sweepers.firebase.ts` maps this to the wire body `{ clientRequestId, routeId, location, photo: { contentType: 'image/jpeg', data }, capturedAt, rating }` (unit test on the injected `call`).
  - The Send button shows "Sending…" and is not pressable twice.
- **AC-23 Accepted [mc].**
  - Accepted shows "Check-in accepted": the route, the Manila time from `receivedAt` ("4:12 AM"), the shift date and time, and "Rated 4 of 5". It has **Done**, which goes to `/sweepers`, where the row then reads "Checked in 4:12 AM" after the refetch.
  - A `duplicate: true` response shows the same with "This check-in was already received."
  - The outbox item is deleted (fake files record removal of the `.json` and `.jpg`).
- **AC-24 Rejection messages [mu + mc].** For each row of the Error → message table, `classifyCheckInError` returns the listed outcome, and the screen shows the listed message (with N = the route number). In particular:
  - `outside-route` and `low-accuracy` show **Update location and retry**. It resends with the **same** `clientRequestId`, the same photo and rating, and the newest fix.
  - `no-active-shift` / `photo-invalid` / `route-not-found` / `not-owner` / `permission-denied` / `invalid-argument` show the message and **Done**, and delete the outbox item.
  - **Retake photo** after any rejection creates a new `clientRequestId`.
  - The app never shows "accepted" unless `submitCheckIn` resolved.
- **AC-25 Account not allowed [mc].** A `permission-denied` with no reason shows "Your account cannot send check-ins. Sign in again or ask your administrator." It does not sign the user out automatically.

### E. Offline and retry
- **AC-26 No silent loss [mc + mu].**
  - When `submitCheckIn` fails with `unavailable` (or a network error), the screen shows "Not sent yet. Your check-in is saved on this phone and will be sent when you are back online." with **Retry**.
  - The outbox holds one item (json + jpg) for the current uid.
  - **Retry** resends with the same `clientRequestId`. A later success shows "Check-in accepted" and removes the item.
- **AC-27 Automatic retry [mc].** With one pending item:
  - an `AppState` change to `active` triggers exactly one resend
  - focusing `/sweepers` triggers one resend
  - **Retry all** on the list's "1 check-in not sent yet" banner resends it
  - two triggers at once still cause one in-flight call per item
- **AC-28 Survives restart [mu + mc].**
  - Pending items written by one `CheckInOutboxProvider` mount are loaded by a fresh mount (simulated app restart with the same fake files) and shown on `/sweepers`.
  - Items older than 24 h are deleted at load, with the one-time notice "1 unsent check-in older than 24 hours was deleted."
  - Items of another uid are deleted when a different user signs in.
- **AC-29 Leaving and signing out [mc].**
  - Pressing back on the check-in screen with a captured photo that was not sent shows "Leave without sending?" with **Keep and leave** (the item stays pending) and **Discard** (the item and its files are deleted).
  - With nothing captured, back leaves at once.
  - The Account screen shows "You have 1 check-in not sent yet. It is sent after you sign in again." when one is pending, and nothing when none is pending (vendor Account tests unchanged).

### F. Privacy (RA 10173)
- **AC-30 Minimal, short-lived data [mc + code].**
  - The location subscription's `remove()` is called when the check-in screen blurs or unmounts (fake location records it). No location API is called elsewhere: `grep -rn "expo-location" citypass/src` lists only `services/location.ts` and `hooks/use-location-fix.ts`.
  - The camera file is deleted right after `prepareJpeg` succeeds or fails.
  - The outbox files are deleted on accept, final rejection, discard, owner change and the 24 h purge.
  - No `console.*` call in the new sweepers code logs `lat`, `lng`, `accuracy`, `coords`, `base64` or `photo` (grep).
  - The check-in screen shows the privacy notice text from "Risks".
- **AC-31 Foreground only [cmd].**
  - `npx expo config --type introspect` shows Android permissions including `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` and `CAMERA`.
  - It shows neither `ACCESS_BACKGROUND_LOCATION` nor `FOREGROUND_SERVICE_LOCATION`, nor an `RECORD_AUDIO` addition.
  - No file under `android/` or `ios/` was edited.

### G. Build, config, web and quality gates
- **AC-32 Dependencies [cmd + code].**
  - `package.json` gains exactly `expo-location` and `expo-crypto`, at the versions `npx expo install` picked for SDK 58.
  - No `@react-navigation/drawer`, netinfo or media-library package is added.
  - `npx expo-doctor` reports no new problem.
  - `app.json` has the expo-location plugin entry, the updated camera text and `version: "1.2.0"`.
- **AC-33 Web fallback [mr].** With `Platform.OS === 'web'` (the `.web.tsx` resolution in the test), `/sweepers/check-in/r1` renders "Check-ins are available in the Android app." and no camera or location call is made.
- **AC-34 Accessibility [mc].**
  - Every new control has an accessible name and is ≥ 44×44 px or uses `hitSlop`.
  - Status and outcome messages are announced (`accessibilityLiveRegion="polite"` or `role="alert"` on banners).
  - Disabled Send explains why in visible text.
  - Light and dark theme tokens are used, with no new hex literals outside `src/constants/theme.ts` (grep).
- **AC-35 Mobile gates and scope [cmd + code].**
  - From `citypass/`: `npx jest`, `npx tsc --noEmit` (after the typed-route regeneration) and `npx expo lint` pass with 0 errors in this cycle.
  - `git status` shows changes only in the expected files below.
  - There are no changes in `citypass-portal/src`, `firestore.rules`, `storage.rules`, or the other callables.
  - No `firebase deploy`, no EAS command, no git commit was run.
- **AC-36 Device check [device, rollout only].** After the user approves an EAS preview build (1.2.0), on an Android phone against production or the emulators:
  - the drawer switches modules
  - location permission and accuracy readout work
  - a check-in inside a seeded route is accepted and colours the route in the portal
  - airplane mode → "Not sent yet" → back online → accepted

  This is **not** a gate for this feature.

## QA plan
- **Jest only for the app** (no simulator or device unless the user asks). The ui-qa-engineer runs `npx jest` from `citypass/` and the targeted suites:
  - `modules-drawer.test.tsx` and `role-routing.test.tsx` (AC-8..AC-13)
  - `RouteListScreen.test.tsx` (AC-14, AC-16, AC-17)
  - `CheckInScreen.test.tsx` and `check-in-router.test.tsx` (AC-18..AC-27, AC-29, AC-30, AC-33, AC-34)
  - unit suites for `sweeper-schedule`, `geo`, `location-fix`, `check-in-errors`, `check-in-outbox`, `auth` and `sweepers.firebase`
- **Backend:** `npm test` and `npm run test:emulator` from `citypass-backend/functions/` (AC-1..AC-6). Optionally, a manual emulator smoke test:
  - `npm run serve`
  - `npm run seed:sweepers`
  - `npm run dev:check-in -- --route d2-r01 --where inside --rating 4`
  - then confirm with the Admin SDK that `lastCheckIn.rating == 4`

  Every host must be `127.0.0.1`.
- **Static checks:** the greps in AC-15, AC-16, AC-18, AC-30, AC-32 and AC-34, plus `npx expo config --type introspect` (AC-31).
- **Not tested in this feature:** real GPS, a real camera, and Firestore over a mobile network. Those are AC-36, after a user-approved build.

## Rollout (later; needs explicit user approval; not part of this feature)
1. Confirm that `android/` is excluded from the upload (`.easignore`), or regenerate it with `npx expo prebuild --clean -p android`, so the new permissions apply.
2. Deploy `submitRouteCheckIn` with rating (backend deploy, a separate approval).
3. Build: `cd /Users/fullscale/Desktop/cp-agents/citypass && EAS_PROJECT_ROOT=/Users/fullscale/Desktop/cp-agents/citypass EAS_NO_VCS=1 npx eas-cli@latest build -p android --profile preview`.
4. Run AC-36 on a device.

## Follow-ups (out of scope)
- Portal map hover box showing the cleaner's check-in photo and rating (`lastCheckIn.rating` is already stored).
- Portal screen of captured check-in photos (Storage `sweeper-check-ins/`, claim-gated read).
- Server retention / TTL for check-ins, photos and ratings (Q4).
- Server-side acceptance of late-delivered check-ins (Q1), and server-visible mock-location signals (Q3).
- Making `rating` mandatory on the server (Q6).

## Expected changed files

### Backend (`citypass-backend/`)
- Modified:
  - `functions/src/sweepers/input.ts`
  - `functions/src/sweepers/store.ts`
  - `functions/src/sweepers/submit-route-check-in.ts`
  - `functions/scripts/dev-check-in.ts`
  - `functions/test/unit/sweepers-input.test.ts` (added cases only)
  - `functions/test/emulator/sweepers.test.ts` (added describe only)
  - `README.md` (rating note)
- Generated by test runs, not hand-edited: `functions/firestore-debug.log`, `functions/qr-public-key.dev.pem`.

### Mobile (`citypass/`)
- Moved (identical content): `src/app/(scanner)/**` → `src/app/(app)/(scanner)/**`. That is `_layout.tsx`, `(tabs)/_layout.tsx`, `(tabs)/index.tsx`, `(tabs)/results.tsx`, `(tabs)/account.tsx`, `result/[scanId].tsx` and `vendor/[scanId].tsx`.
- New routes: `src/app/(app)/_layout.tsx`, `src/app/(app)/sweepers/_layout.tsx`, `src/app/(app)/sweepers/index.tsx`, `src/app/(app)/sweepers/check-in/[routeId].tsx`, `src/app/(app)/sweepers/account.tsx`.
- New navigation:
  - `src/navigations/ModulesNavigator/` (`ModulesDrawer.tsx`, `ModulesDrawerContent.tsx`, `MenuButton.tsx`, `styles.ts`, `index.ts`)
  - `src/navigations/SweepersNavigator/` (`SweepersStack.tsx`, `index.ts`)
  - `src/navigations/__tests__/modules-drawer.test.tsx`
- New screens:
  - `src/screens/sweepers/RouteList/` (`RouteListScreen.tsx`, `RouteRow/`, `DistrictPicker/`, `OutboxBanner/`, `styles.ts`, `index.ts`, `__tests__/RouteListScreen.test.tsx`)
  - `src/screens/sweepers/CheckIn/` (`CheckInScreen.tsx`, `CheckInScreen.web.tsx`, `CheckInCamera/`, `LocationPanel/`, `StarRating/`, `CheckInResult/`, `LeaveDialog/`, `styles.ts`, `index.ts`, `__tests__/CheckInScreen.test.tsx`, `__tests__/check-in-router.test.tsx`)
- New services:
  - `src/services/sweepers.ts`, `src/services/sweepers.firebase.ts`
  - `src/services/firebase/firestore.ts`, `src/services/firebase/sweeper-backend.ts`
  - `src/services/location.ts`, `src/services/location.web.ts`
  - `src/services/check-in-outbox-files.ts`, `src/services/check-in-outbox-files.web.ts`
  - `src/services/request-id.ts`
  - `src/services/__tests__/sweepers.firebase.test.ts`
- New utils: `src/utils/sweeper-schedule.ts`, `geo.ts`, `check-in-errors.ts`, `location-fix.ts`, `check-in-outbox.ts`, and their tests in `src/utils/__tests__/`.
- New hooks: `src/hooks/use-now.ts`, `use-sweeper-board.ts`, `use-location-fix.ts`, `use-check-in-outbox.tsx`, and their tests.
- New Jest support: `jest/fakes/sweepers.ts`, `jest/fakes/location.ts`, `jest/fakes/crypto.ts`, `jest/fakes/check-in-outbox-files.ts`, `jest/fixtures/sweepers.ts`.
- Modified:
  - `app.json`, `package.json`, `package-lock.json`, `jest.setup.tsx`
  - `src/navigations/RootNavigators/RootNavigator.tsx`
  - `src/services/auth.ts`, `src/services/index.ts`, `src/services/instances.ts`
  - `src/services/firebase/dto.ts`, `src/services/firebase/errors.ts` (export `detailsReason` only), `src/services/firebase/index.ts`
  - `src/screens/scanner/Scanner/ScannerScreen.tsx`, `src/screens/scanner/ScanHistory/ScanHistoryScreen.tsx`, `src/screens/scanner/Account/AccountScreen.tsx` (the `MenuButton` `leading`; Account also gets the unsent note)
  - `jest/app-routes.tsx`, `jest/fakes/index.ts`
  - `src/services/__tests__/auth.test.ts` (added cases)
  - `src/navigations/__tests__/role-routing.test.tsx` and `src/screens/shared/CreatePin/__tests__/CreatePinScreen.test.tsx` (only the sweeper cases listed in AC-13)
  - `packages/ui/src/Icon/icons.ts` (only if `menu`, `star`, `star-outline`, `my-location` or `cloud-off` are missing)
  - `src/constants/theme.ts` (only if a star or status token is missing)

### Docs
- `citypass-portal/docs/features/sweeper-mobile-check-in/feature-plan.md` (this file)
- `citypass-portal/docs/features/sweeper-mobile-check-in/implementation-notes.md` (developer)

### Not changed (scope guard)
- `citypass-portal/src/**`
- `citypass-backend/firestore.rules`, `storage.rules`, `firestore.indexes.json`
- All other callables, including `recordScanAction` and `verifyPass`
- `src/services/firebase/report-jpeg.ts`, `src/services/report-photo*.ts`, `src/utils/report-photo-store.ts`
- `ScannerStack.tsx`, `ScannerTabs.tsx`, `Viewfinder`
- `android/` and `ios/` (CNG)
- `eas.json`
