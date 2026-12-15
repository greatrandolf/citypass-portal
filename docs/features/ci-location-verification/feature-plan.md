# Feature plan: CI Location (on-site verification of a vendor's business location)

## Request
> "Please create a CI Location for setting the vendors location coordinates then add capture for store
> position and look like the Save if it verified no coordinates yet? then if existing wants to update.
> It's a QR Code only required to scan to set the verified location. Scanner Tab retain for verifying
> if the ID is belong to that vending."

CI means credit investigation: an inspector checks the address in person. Today only the portal can set a
vendor's map pin (`VendorDoc.businessLocation`, `"lat,lng"`, see `business-location-map`), and the
backend uses that pin for the 300 m off-site check (`lib/off-site.ts`, called by `verifyPass`).
This feature adds a **CI Location** tab to the inspector app (`citypass/`). There the inspector scans
the vendor's QR, takes a GPS fix (±50 m or better) and a storefront photo, and saves or updates the
pin. The portal then shows whether the pin was verified on site or set in the portal.

Three projects change: the inspector app `citypass/` (Expo SDK 58, Expo Router), the backend
`citypass-backend/functions/`, and the portal `citypass-portal/`. The Scanner tab and its flow do not
change. The street-sweepers files are not touched (`src/app/(app)/sweepers`, `src/screens/sweepers`,
backend `src/sweepers`).

## Open questions (resolved with a default; the user can overrule them)
- **Q1. Photo transport: "uploaded store photo path" vs. the existing pattern.** Default: **the photo
  goes inline in the callable as base64 JPEG** (`storePhoto: { contentType: "image/jpeg", data }`). The
  server checks it with `lib/jpeg.ts` (`decodeJpegBase64`) and writes it with the Admin SDK to
  `ci-location-photos/{vendorId}/{requestId}.jpg`. This is what the "existing patterns" are: in the
  inspector app, `recordScanAction` (report photo) and `submitRouteCheckIn` both send base64, and
  `storage.rules` let no client write any server-checked path (`scan-reports/**`,
  `sweeper-check-ins/**` are `allow write: if false`). A client-upload design would need a new
  client-writable Storage rule plus a second server check of the object. So the new path is
  **server-only**: no client read and no client write. "Only the inspector's own path" is enforced
  because the callable alone picks the path and records `uploadedBy` in the object metadata.
- **Q2. Association scope.** The backend has **no per-association scope for inspectors**: `verifyPass`
  only does `requireStaff(["officer","inspector"])`, and `lib/account-scope.ts` covers account
  management only. Default: the CI callables use the same scanning checks, restricted to
  `requireStaff(["inspector"])` (active `officers/{uid}` doc; claims ∩ doc roles). An expanded Super
  Admin has `inspector`, so it passes. An officer-only account is refused. If association scoping is
  wanted later, it needs its own feature for both Scanner and CI.
- **Q3. Expired vendors.** Only deactivated vendors are refused (as decided). Default: an **expired**
  accreditation can still be CI-verified, because the store location is independent of renewal. The
  panel shows the expiry. A superseded QR (`mismatch`) is refused with "This ID card was replaced.
  Scan the vendor's current card." A tampered or unregistered QR is refused too.
- **Q4. What happens to verification after a portal edit.** Default: **clear it**. When
  `updateVendor` changes the normalized `businessLocation` value (moved, added or removed),
  `locationVerification` is set to `null` and a `locationHistory` entry (`method: "portal"`) keeps the
  previous pin and the previous verification. The badge rule stays simple (verification present →
  "Verified on site"), and the full trail survives in history. The decision compares **values**,
  because the portal sends every field in the patch (`vendors.firebase.ts` `update`). Re-saving the
  same pin keeps the verification.
- **Q5. Web build of the inspector app.** Default: **the tab stays visible on web** and shows "CI
  Location is available in the Android app." through a platform file `CiLocationScreen.web.tsx`. This
  matches `CheckInScreen.web.tsx`, keeps the tab bar the same on every platform, and keeps camera and
  location code out of the web bundle.
- **Q6. Map preview.** Default: **no map, no new dependency**. The panel shows the coordinates (6
  decimals), the accuracy and an **"Open in Maps"** button
  (`Linking.openURL("https://www.google.com/maps/search/?api=1&query=<lat>,<lng>")`, which opens the
  Maps app on Android). A map would need `react-native-maps` or a WebView, both new native
  dependencies, and would not help the ±50 m decision.
- **Q7. Accounts without the inspector role in the app** (for example an officer-only scanner
  account). Default: the tab is visible and shows "CI Location is for inspectors." No camera opens and
  no location permission is requested.
- **Q8. Results tab.** Default: CI saves are **not** added to scan history or Results. They are not
  pass checks. The audit trail is `vendors/{id}/locationHistory`.
- **Q9. Concurrent edits.** Default: the app sends the pin it was shown (`expectedLocation`, or null
  when there was none). The server refuses a save with `failed-precondition` / `reason:
  "location-changed"` if the stored pin no longer matches. The app then reloads the vendor and asks
  again. This also guarantees that "Save location" never silently overwrites a pin that someone set
  in the meantime.
- **Q10. Mock locations and stale fixes.** Default: these are refused **in the app**, reusing
  `fixProblem` from `src/utils/location-fix.ts` (mocked → refused; older than 30 s → waiting). The
  server cannot detect mocking. It checks ranges and accuracy only.

## Architecture notes

### Data model (backend, Firestore)
- `vendors/{id}.businessLocation`: unchanged format, `"lat,lng"` with 6 decimals, normalized by
  `parseBusinessLocation` (PH bounds lat 4.5–21.5, lng 116–127).
- New optional `vendors/{id}.locationVerification`:
  `{ method: "on-site", byUid, byName, at: Timestamp, accuracyM: number, photoPath: string } | null`.
  If it is absent or null and a pin exists, the source is **"set in portal"**.
- New server-only subcollection `vendors/{id}/locationHistory/{autoId}`:
  `{ at, byUid, byName, method: "on-site" | "portal", previous: string | null, next: string | null,
  accuracyM?: number, photoPath?: string, previousVerification?: { byName, at, accuracyM, photoPath } | null }`.
  It is append-only and written in the same transaction as the vendor change.
- New Storage prefix `ci-location-photos/{vendorId}/{requestId}.jpg`. Only the Admin SDK writes it.

### Callables (region asia-southeast1, `callable()` wrapper, `QR_SIGNING_PRIVATE_KEY` secret)
1. **`getVendorLocation`** `{ token }` → `CiLocationDto`. Inspector only.
   - It resolves the vendor with `decidePass(token, keyRing(), loadVendor, now)`, the same code as
     `verifyPass`, with no printed card. `valid`/`expired` → OK. `tampered` → `invalid-argument`
     `{reason:"qr-invalid"}`. `not-registered` → `not-found` `{reason:"vendor-not-found"}`. `revoked` →
     `failed-precondition` `{reason:"vendor-deactivated"}`. `mismatch` → `failed-precondition`
     `{reason:"qr-superseded"}`.
   - It writes nothing.
   - `CiLocationDto = { vendor: PassVendorSummary, passStatus: "valid"|"expired", location: {lat,lng} | null,
     source: "on-site" | "portal" | null, verification: { byName, at (ISO), accuracyM } | null }`.
     The response never includes the photo path, addresses or contact details.
2. **`setVerifiedLocation`** `{ token, lat, lng, accuracyM, storePhoto: {contentType:"image/jpeg", data},
   expectedLocation: "lat,lng" | null }` → `CiLocationDto & { previousLocation: {lat,lng} | null, movedM: number | null }`.
   - Steps, in order:
     1. auth (`requireStaff(["inspector"])`);
     2. parse (finite numbers; lat/lng inside `PH_BOUNDS` after rounding to 6 decimals; `0 < accuracyM ≤ 50`
        → otherwise `invalid-argument` `{reason:"location-invalid" | "accuracy-too-low"}`);
     3. resolve the vendor as in (1);
     4. decode the photo (`decodeJpegBase64`, ≤ 2 MB) → `failed-precondition` `{reason:"store-photo-invalid"}`;
     5. write the photo (Admin SDK, `metadata: { vendorId, uploadedBy }`) → `unavailable` on failure;
     6. run a transaction: re-read the vendor; `assertVendorEditable`; compare `expectedLocation` →
        `failed-precondition` `{reason:"location-changed"}`; update `businessLocation`,
        `locationVerification`, `updatedAt`, `updatedBy`; add a `locationHistory` entry with the previous pin;
     7. if the transaction fails, delete this request's object (same as `recordScanAction`'s
        `deleteUnlinkedPhoto`).
   - The QR token is **not** re-signed (the location is not on the card).
3. **`getVendorLocationPhoto`** `{ vendorId, variant: "thumb"|"full" }` → `{ photo: dataURI | null }`.
   Officer only (portal). It reuses `toReportPhoto` from `scans/get-scan-report-photo.ts` (re-encodes,
   drops metadata) and only reads a path under `ci-location-photos/{vendorId}/`. Full views are logged
   (`logger.info`, vendorId + uid only).
4. **`updateVendor`** (changed): when the prepared `businessLocation` ≠ the stored value, it also sets
   `locationVerification: null` and writes a `locationHistory` entry (`method:"portal"`). The return
   value `VendorDto` gains `locationVerification` (`{ byName, at, accuracyM, hasPhoto } | null`).
   `issueVendor` and `importVendors` are unchanged: a new vendor's pin is "set in portal".
5. `verifyPass` / `offSiteFinding` are **unchanged**. They read `businessLocation`, so an on-site pin
   is used for the 300 m check at once.

### Inspector app (`citypass/`)
- New tab route `src/app/(app)/(scanner)/(tabs)/ci-location.tsx` → `CiLocationScreen`. Tab order:
  Scanner · CI Location · Results · Account. Title "CI Location", icon `where-to-vote` (Material
  `where_to_vote`, SF `mappin.and.ellipse`; both exist in the installed `expo-symbols` /
  `sf-symbols-typescript`), testID `tab-ci-location`.
- `CiLocationScreen` steps (one screen, no new stack route):
  1. **Scan**: reuses `Viewfinder` with `active={focused}` and the same QR-only barcode settings.
     `cityPassToken(text) ?? text` and `isCityPassShaped`, plus `createScanGate()` (no repeated scans).
     A non-CityPass QR shows "This QR code is not a CityPass ID." with no server call. No printed-ID
     step and no OCR.
  2. **Vendor**: calls `getVendorLocation`. While it runs: "Looking up vendor…". Then it shows
     `CiVendorPanel`, which follows the `VendorCard` layout: `VendorPhoto`, vendor ID (mono), name,
     association, business type, expiry, and a pin-status block:
     - "No verified location yet" (no pin), or
     - "Set in portal · 10.293400, 123.901200", or
     - "Verified on site by <name> on <d MMM yyyy> · ±<n> m · 10.293400, 123.901200".
     Each pin row has "Open in Maps".
  3. **Position**: `PositionPanel` uses `useLocationFix(active)` (expo-location `watchPositionAsync`,
     Highest accuracy, 1 s) and gates it with a CI rationale. While permission is `undetermined`, an
     Alert explains why first (`CI_LOCATION_RATIONALE`, same pattern as `SCAN_LOCATION_RATIONALE`). The
     hook starts only after that. The panel shows the live coordinates, `accuracyText`, the fix age,
     "Open in Maps" for the captured fix, and the states denied / coarse / services-off / error with
     "Open settings" / "Try again" (the `LOCATION_MESSAGES` patterns with CI wording).
     - Ready = `fixProblem(fix, now) === null` (accuracy ≤ 50 m, not mocked, ≤ 30 s old).
     - Otherwise: "Waiting for a better GPS fix (±N m)" (N = `Math.ceil(accuracyM)`), "Waiting for a new
       GPS fix", or "Turn off mock-location apps to verify a location."
  4. **Store photo**: `StorePhotoPanel` has a "Take storefront photo" button. It switches the same
     `Viewfinder` to a new `mode="photo"` (barcodes ignored, ID frame hidden, pill "Point the camera at
     the storefront") and calls `takePicture()`. The thumbnail shows with "Retake". Photos are deleted
     with `deletePhoto(uri)` on retake, cancel, success and unmount. Before sending, the photo is
     shrunk with `prepareReportJpeg` (≤ 1600 px, q 0.7, base64).
  5. **Save**: the primary button reads **"Save location"** when `location === null` and **"Update
     location"** otherwise. It is enabled only when the fix is ready, a photo exists and nothing is in
     flight. When disabled, the reason is shown under it.
     - "Update location" first opens a confirmation Alert: "Move pin 420 m from the current location?"
       (distance from the stored pin to the current fix, haversine, rounded to whole metres; "less
       than 1 m" below 1) with Cancel / "Move pin".
     - On success: Banner "Location saved" / "Location updated". The vendor panel shows the new
       verified status, the photo is deleted, and "Scan another vendor" resets the flow.
  - **Errors** (Banner; the inputs are kept so the user can retry):
    - offline or server unreachable → "No connection. CI Location needs the internet — connect and try again.";
    - `vendor-deactivated` → "This vendor is deactivated. The location can't be changed.";
    - `qr-superseded` → "This ID card was replaced. Scan the vendor's current card.";
    - `vendor-not-found` → "This QR is not registered to a vendor.";
    - `accuracy-too-low` → the waiting message;
    - `store-photo-invalid` → "The photo could not be used. Retake it.";
    - `location-changed` → "The location was changed by someone else. Check it and try again." (the
      vendor is reloaded);
    - `unauthenticated` / `permission-denied` → sign out with the not-authorized message (as in `usePassCheck`).
- New service contract `src/services/ci-location.ts` (`CiLocationService`, `CiLocationError` with codes
  `network | not-authorized | qr-invalid | vendor-not-found | vendor-deactivated | qr-superseded |
  accuracy-too-low | location-invalid | photo-rejected | location-changed`). The implementation is
  `ci-location.firebase.ts` (injected `call` + `prepareReportJpeg`, like `scans.firebase.ts`), with a
  Jest fake in `jest/fakes/ci-location.ts`. It is exported from `@/services` and created in `instances.ts`.
- Pure helpers in `src/utils/ci-location.ts`: `formatPin`, `parsePin`, `distanceMeters` (a copy of the
  backend haversine, following the repo's "kept as a copy" convention), `moveConfirmText(m)`,
  `saveButtonLabel(location)`, `canSave({fix, photo, busy, now})` with its reason,
  `mapsUrl(lat,lng)`, `verificationText(...)`, and `CI_MAX_ACCURACY_M = 50` (re-exported from
  `MAX_CHECK_IN_ACCURACY_M` so there is one number).
- State and flow in the hook `src/hooks/use-ci-location.ts` (lookup, save, in-flight guard, error mapping).
- `location.ts` gains `CI_LOCATION_RATIONALE` and `explainCiLocationOnce(): Promise<void>` (shows the
  Alert only while permission is `undetermined` and `canAskAgain`). `location.web.ts` gets a no-op.
  `useLocationFix` is reused **unchanged**; only its header comment is updated to mention CI.

### Portal (`citypass-portal/`)
- `Vendor` / `VendorDto` gain `locationVerification?: { byName: string; at: string; accuracyM: number;
  hasPhoto: boolean } | null`. `vendorFromDoc` maps it from the Firestore doc and never exposes
  `byUid`/`photoPath` to the UI.
- New pure util `src/utils/location-source.ts`: `locationSource(vendor) → "on-site" | "portal" | "none"`,
  `verifiedText(v)` → "Verified on site by Ana Cruz · 14 Dec 2026 · ±12 m".
- New component `VendorRegistration/LocationSourceBadge`. It is shown in the row editor
  (`VendorEditPanel`) under Business Address through a new optional `locationBadge` slot on
  `VendorFormFields`, so `AddVendorDialog` stays unchanged. It renders:
  - on-site → `Badge` "Verified on site", the text line, and a "View store photo" button that opens a
    `Dialog` with the ≤ 1600 px photo from `getVendorLocationPhoto` (loading / error + Retry, like
    `ReportPhoto`);
  - portal → `Badge` "Set in portal";
  - none → nothing.
  - If the form's pin differs from the saved pin while the saved one is on-site, it adds a warning:
    "Saving will replace the location verified on site."
- `VendorService.locationPhoto(vendorId, variant)` plus the hook `useVendorLocationPhoto` (react-query,
  `staleTime: Infinity`, same as `useReportPhoto`).

## Affected areas
- **Screens:** new `citypass/src/screens/scanner/CiLocation/*`. Portal `VendorEditPanel` (slot),
  `VendorFormFields` (slot only).
- **Components:** reused `Viewfinder` (new optional `mode` prop; default `"qr"` keeps Scanner identical),
  `VendorPhoto`, `AppHeader`, `DocumentTitle`, `MenuButton`, `@packages/ui` `Banner`/`Button`/`Card`/`Icon`.
  New `CiVendorPanel`, `PositionPanel`, `StorePhotoPanel`. Portal: new `LocationSourceBadge`,
  `StorePhotoDialog`.
- **Hooks / services / types:** inspector app `use-ci-location.ts` (new), `useLocationFix` (reused),
  `services/ci-location*.ts` (new), `services/firebase/dto.ts`, `instances.ts`, `index.ts`,
  `location.ts`/`location.web.ts`, `utils/ci-location.ts` (new). Portal `services/vendors.ts`,
  `vendors.firebase.ts`, `firebase/dto.ts`, `firebase/vendor-backend.ts`, `hooks/use-vendors.ts`,
  `utils/location-source.ts`.
- **Navigation:** `ScannerTabs.tsx` gets a 4th `Tabs.Screen name="ci-location"` between `index` and `results`.
- **APIs:** new `getVendorLocation`, `setVerifiedLocation`, `getVendorLocationPhoto`. Changed
  `updateVendor` (verification clear + history; DTO field). `firestore.rules`, `storage.rules`.

## Dependencies and risks
- **Packages:** none new. Uses `expo-camera`, `expo-location`, `expo-image-manipulator`,
  `expo-file-system` and `expo-symbols`, all already in `citypass/package.json` (SDK 58), plus
  `react-native` `Linking`/`Alert`. The backend already has `sharp`.
- **Native / dev build needed:** **no new native module**. `app.json` permission texts change
  (location: "…and to verify a vendor's store location"; camera: "…and storefront photos"). These
  are native strings, so they show up in the next EAS/dev build. The feature works in the current
  dev build. Android needs no manifest change (FINE/COARSE location and CAMERA are already declared;
  background location stays blocked).
- **Expo API check:** I had no docs fetch tool, so I checked the APIs against the **installed SDK 58
  type definitions** (`expo-location` `watchPositionAsync`, `requestForegroundPermissionsAsync`,
  `hasServicesEnabledAsync`, `LocationObject.mocked`, `coords.accuracy: number | null`; `expo-camera`
  `takePictureAsync` options), and against the SDK 58 notes already in `location.ts`,
  `Viewfinder.tsx` and `report-jpeg.ts`. **Before coding, the developer must confirm against
  https://docs.expo.dev/versions/v58.0.0/sdk/location/ and /sdk/camera/ as `AGENTS.md` requires.**
- **Risks:**
  - *GPS indoors / urban canyon:* ±50 m may take a while near tall buildings. Mitigation: live accuracy
    readout and a clear waiting text. There is no override, as decided.
  - *Spoofing:* a mock-location app could fake the fix. The app refuses `mocked` fixes. The storefront
    photo and the inspector's name stay on record. The server cannot detect it (documented).
  - *Two cameras:* only one `CameraView` may run. Both tabs unmount theirs when not focused
    (`active={focused}`). The photo is taken with the **same** preview (no pause; Android
    `takePictureAsync` breaks on a paused preview, per the note in `Viewfinder.tsx`).
  - *Privacy:* the pin coordinates and the verifier's name are now returned to inspectors by
    `getVendorLocation`. `verifyPass`'s scanner-safe summary is unchanged. The storefront photo
    is never readable by clients: officers only get a re-encoded copy without metadata.
  - *Large photos / memory:* resizing is done on the device (≤ 1600 px). The server caps the decoded
    size at 2 MB, and `getVendorLocationPhoto` uses 512 MiB with `limitInputPixels`, as in reports.
  - *Orphaned objects:* a failed transaction deletes this request's object. A crash between the write
    and the transaction can leave an unlinked object (same accepted risk as report photos).
  - *Offline:* there is no queue. Failures keep the inputs; the live fix keeps refreshing, so a retry
    after reconnecting uses a fresh fix.
  - *Portal edits:* if an officer re-saves the form with the same pin, the verification must stay.
    This is covered by the value comparison and a test (AC27).
  - *Web:* `location.web.ts` is a no-op and `CiLocationScreen.web.tsx` shows a message. Expo Router's
    `.web.tsx` platform resolution keeps the native screen out of the web bundle.

## Implementation steps
Each step is one reviewable commit. Backend first, then app, then portal.

1. **Backend types & config.** `lib/types.ts`: `LocationVerificationDoc`, `LocationHistoryDoc`,
   `VendorDoc.locationVerification?`, `VendorDto.locationVerification`, `CiLocationDto`,
   `SetVerifiedLocationDto`; update `toVendorDto`. `lib/config.ts`: `COLLECTIONS.locationHistory`,
   `CI_LOCATION_PHOTO_PREFIX = "ci-location-photos"`, `ciLocationPhotoPath(vendorId, requestId)`,
   `CI_LOCATION_MAX_ACCURACY_M = 50`, `CI_PHOTO_MAX_BYTES = 2 MiB`.
2. **Backend pure logic `lib/ci-location.ts` + unit tests.** `parseCiLocationRequest`,
   `parseSetVerifiedLocationRequest` (ranges, PH bounds through `parseBusinessLocation`, accuracy
   0 < a ≤ 50, photo shape, `expectedLocation` normalized or null), `ciVendorFrom(decision)`
   (status → error mapping), `toCiLocationDto(doc)`, `verificationFor(caller, now, accuracyM, path)`,
   `historyEntry(...)`, `assertExpectedLocation(current, expected)`. Tests in `test/unit/ci-location.test.ts`.
3. **Callable `getVendorLocation`** (`vendors/get-vendor-location.ts`), exported in `index.ts`.
4. **Callable `setVerifiedLocation`** (`vendors/set-verified-location.ts`): photo write, transaction,
   cleanup on failure, history entry. Exported.
5. **`updateVendor` verification clear + history** (value comparison), DTO field; extend
   `test/unit/update-vendor.test.ts`.
6. **Callable `getVendorLocationPhoto`** (`vendors/get-vendor-location-photo.ts`, reusing `toReportPhoto`). Exported.
7. **Rules.** `storage.rules`: `match /ci-location-photos/{allPaths=**} { allow read, write: if false; }`
   with a header comment. `firestore.rules`: explicit `match /vendors/{vendorId}/locationHistory/{entryId}
   { allow read, write: if false; }`. Extend `test/emulator/rules.test.ts`.
8. **Emulator tests** `test/emulator/ci-location.test.ts` (synthetic vendors from `vendorInput`,
   `demo-` project only): every case in AC17–AC28.
9. **App: service layer.** `services/ci-location.ts`, `ci-location.firebase.ts` (+ error mapping),
   `firebase/dto.ts` contract entries, `instances.ts`, `index.ts`, `jest/fakes/ci-location.ts` and
   `jest/fakes/index.ts` wiring; `src/services/__tests__/ci-location.firebase.test.ts`.
10. **App: pure utils** `utils/ci-location.ts` + `utils/__tests__/ci-location.test.ts`.
11. **App: location rationale.** `CI_LOCATION_RATIONALE` + `explainCiLocationOnce` in `location.ts`,
    no-op in `location.web.ts`; extend `jest/fakes/location.ts` only if needed. `app.json` permission texts.
12. **App: Viewfinder `mode` prop** (`"qr"` default, `"photo"`: barcodes ignored, no ID frame, storefront
    pill). Existing Scanner tests must pass unchanged; add one test for photo mode.
13. **App: icons** `where-to-vote`, `open-in-new`, `storefront` in `packages/ui/src/Icon/icons.ts`.
14. **App: hook `use-ci-location.ts`** (lookup / save / errors / sign-out on not-authorized) + tests.
15. **App: screen** `screens/scanner/CiLocation/*` (`CiLocationScreen.tsx`, `.web.tsx`, `CiVendorPanel`,
    `PositionPanel`, `StorePhotoPanel`, styles, index) + component tests.
16. **App: route and tab.** `src/app/(app)/(scanner)/(tabs)/ci-location.tsx`; `ScannerTabs.tsx` 4th tab;
    update its doc comment.
17. **Portal: data.** `services/vendors.ts`, `firebase/dto.ts` (`VendorDto.locationVerification`,
    `getVendorLocationPhoto` contract), `firebase/vendor-backend.ts` mapping, `vendors.firebase.ts`
    `locationPhoto`, `jest/fakes/vendors.ts`, `hooks/use-vendors.ts` `useVendorLocationPhoto`; tests.
18. **Portal: UI.** `utils/location-source.ts` (+ test), `LocationSourceBadge` + `StorePhotoDialog`,
    `VendorFormFields` `locationBadge` slot, `VendorEditPanel` passes it; component tests.
19. **Checks.** Backend `npm run build`, `npm run lint`, `npm test`, `npm run test:emulator`; app and
    portal `npx tsc --noEmit`, `npx expo lint`, `npx jest`; then the manual Android check (AC44–AC46).

## Acceptance criteria
Test level in brackets: **[U]** unit (Jest/Vitest), **[C]** component (RNTL), **[E]** backend emulator
test (`npm run test:emulator`, synthetic data, `demo-` project), **[M]** manual check on an Android phone
against local emulators (`npm run android:emulators` + `npm run serve`), **[W]** portal on web.

### Inspector app: navigation and gating
- **AC1 [C]** Given a signed-in inspector, when the scanner tabs render, then the tab bar shows
  Scanner · CI Location · Results · Account in that order, and the CI Location tab has testID
  `tab-ci-location`, title "CI Location" and icon `where-to-vote`.
- **AC2 [C]** The Scanner tab behaves exactly as before: all existing `ScannerScreen` and `Viewfinder`
  tests pass unchanged, and `Viewfinder` without `mode` renders the ID frame and "Fit the whole ID card
  inside the frame".
- **AC3 [C]** Given an account without the `inspector` role, when the CI Location tab opens, then it
  shows "CI Location is for inspectors.", and no camera and no location permission request happen
  (`requestForegroundPermissionsAsync` not called).
- **AC4 [C]** Given the web build (`CiLocationScreen.web.tsx`), when the tab opens, then it shows "CI
  Location is available in the Android app." and renders no camera.

### Inspector app: scan and vendor
- **AC5 [C]** Given the CI tab is focused, when a non-CityPass QR is scanned, then "This QR code is not a
  CityPass ID." shows and `getVendorLocation` is not called. Card OCR and printed-ID typing never
  appear in this tab.
- **AC6 [C]** Given a registered vendor with no pin, when its QR is scanned (including the
  public-page link form, `cityPassToken`), then the panel shows the vendor's photo, vendor ID, name
  and association, "No verified location yet", and the primary button reads **"Save location"**.
- **AC7 [C]** Given a vendor whose pin was set in the portal, when scanned, then the panel shows "Set in
  portal · <lat>, <lng>" with "Open in Maps", and the button reads **"Update location"**.
- **AC8 [C]** Given a vendor verified on site, when scanned, then the panel shows "Verified on site by
  <name> on <date> · ±<n> m" and the button reads **"Update location"**.
- **AC9 [C]** Given the lookup fails with `vendor-deactivated` / `qr-superseded` / `vendor-not-found`,
  then the matching message from the plan shows, no position or photo step is offered, and "Scan
  another vendor" returns to the viewfinder.

### Inspector app: position
- **AC10 [C]** Given location permission is `undetermined`, when the vendor panel opens, then the CI
  rationale Alert ("Verify the vendor's store location") shows **before** the system request. Given it is
  already granted, no Alert shows.
- **AC11 [C]** Given fixes arrive with accuracy 80 m, then "Waiting for a better GPS fix (±80 m)" shows and
  Save/Update is disabled. When a fix with accuracy 12 m arrives, then "Accuracy ± 12 m" and the
  coordinates show, and (once a photo exists) the button is enabled.
- **AC12 [U]** `canSave` is false for: no fix, accuracy null, accuracy > 50, a mocked fix, a fix older than
  30 s, no photo, or a save in flight. It is true otherwise. The exact boundary 50.0 m is allowed.
- **AC13 [C]** Given permission is denied, precise location is off, or location services are off, then the
  matching message with "Open settings" / "Try again" shows and saving is impossible.
- **AC14 [C]** "Open in Maps" calls `Linking.openURL` with
  `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>` (6 decimals).
- **AC15 [C]** When the tab loses focus or unmounts, every location watch is removed (`activeWatches() === 0`)
  and the camera unmounts.

### Inspector app: photo and save
- **AC16 [C]** When "Take storefront photo" is pressed, the viewfinder switches to photo mode (pill
  "Point the camera at the storefront", barcodes ignored), a picture is taken, and a thumbnail with
  "Retake" shows. "Retake" deletes the previous file (`deletePhoto` called with its URI).
- **AC17 [C]** Given a vendor without a pin, a ready fix and a photo, when "Save location" is pressed, then
  `setVerifiedLocation` is called once with the token, lat/lng (6 decimals), accuracyM,
  `storePhoto.contentType === "image/jpeg"`, and `expectedLocation: null`. No confirmation is asked.
  "Location saved" shows. The panel then shows "Verified on site by <me>", and the local photo is deleted.
- **AC18 [C]** Given a vendor with a pin about 420 m away, when "Update location" is pressed, then an Alert
  asks "Move pin 420 m from the current location?". **Cancel** sends nothing. **Move pin** sends the
  call with `expectedLocation` equal to the shown pin, and "Location updated" shows.
- **AC19 [U]** `moveConfirmText` rounds to whole metres, uses "less than 1 m" below 1, and
  `distanceMeters` matches the backend haversine within 0.5 m on 3 fixed synthetic pairs.
- **AC20 [C]** Given the call fails with a network/unavailable error, then "No connection. CI Location
  needs the internet — connect and try again." shows, the photo and vendor stay, and pressing the
  button again retries. Nothing is queued: after unmount, no call is made.
- **AC21 [C]** Given the call fails with `location-changed`, then the vendor is looked up again and the
  message "The location was changed by someone else. Check it and try again." shows with the new pin.
- **AC22 [C]** Given `unauthenticated` or `permission-denied`, then the user is signed out with the
  not-authorized message (same as `usePassCheck`).
- **AC23 [C]** Double-tapping Save results in exactly one call (in-flight guard).

### Backend
- **AC24 [E]** `getVendorLocation` and `setVerifiedLocation`: an officer-only account, a signed-out caller
  and an inspector with an inactive `officers` doc get `permission-denied` / `unauthenticated`. An
  inspector and an expanded Super Admin succeed.
- **AC25 [E]** `getVendorLocation` returns `location: null, source: null` for a vendor without a pin,
  `source: "portal"` for one with a portal pin, and `source: "on-site"` with `verification.byName`
  after a CI save. Its response contains no `businessAddress`, `contactNumber`, `birthDate` or
  `photoPath` of the store photo, and it writes no `scans` doc.
- **AC26 [E]** A tampered token gives `invalid-argument` `qr-invalid`. An unknown vendor gives
  `not-found` `vendor-not-found`. A deactivated vendor gives `failed-precondition`
  `vendor-deactivated` (on **both** callables, with nothing written and no Storage object left). A
  superseded token (after an expiry edit) gives `qr-superseded`. An expired vendor succeeds.
- **AC27 [U][E]** `setVerifiedLocation` refuses with `invalid-argument`, writing nothing: non-numeric or
  non-finite lat/lng; a location outside PH bounds; `accuracyM` ≤ 0, > 50 or missing; and a
  missing or malformed `storePhoto`. A non-JPEG or > 2 MB photo gives `failed-precondition`
  `store-photo-invalid`. Accuracy exactly 50 is accepted.
- **AC28 [E]** A successful save sets `businessLocation` to `"lat,lng"` with 6 decimals (parseable by
  `parseBusinessLocation`). It sets `locationVerification = { method:"on-site", byUid, byName, at,
  accuracyM, photoPath }`, with `photoPath` under `ci-location-photos/{vendorId}/` and the object
  existing with `contentType image/jpeg`. It adds one `locationHistory` entry whose `previous` is the
  old pin (or null) and whose `next` is the new pin. `qrToken` is unchanged.
- **AC29 [E]** With `expectedLocation` different from the stored pin (including null vs. a pin set
  meanwhile), the result is `failed-precondition` `location-changed`; the vendor is unchanged and
  this request's Storage object is deleted.
- **AC30 [E]** After a CI save, `verifyPass` with a scan location 400 m (accuracy 10 m) from the **new**
  pin returns `offSite`, and one 100 m away does not.
- **AC31 [U][E]** `updateVendor` that changes `businessLocation` (moves, adds or clears it) sets
  `locationVerification` to null and adds a `locationHistory` entry with `method:"portal"` and the
  previous verification. `updateVendor` with the same pin (or editing another field) keeps the
  verification and adds no entry.
- **AC32 [E]** `getVendorLocationPhoto` returns a JPEG data URI no larger than 240 px (thumb) / 1600 px
  (full) for an on-site-verified vendor, and `{ photo: null }` without verification. Inspectors get
  `permission-denied`; officers succeed.
- **AC33 [E]** Rules: no client (officer, inspector, admin or Super Admin) can read or write
  `ci-location-photos/**` in Storage, or read or write `vendors/{id}/locationHistory/*` in Firestore.
  Existing rules tests still pass.
- **AC34 [U]** `parseCiLocationRequest` / `parseSetVerifiedLocationRequest` are pure and covered for every
  branch. `npm run build`, `npm run lint` and `npm test` pass in `citypass-backend/functions`.

### Portal
- **AC35 [U]** `vendorFromDoc` maps `locationVerification` to `{ byName, at (ISO), accuracyM, hasPhoto }`
  and maps a missing or malformed value to null. `byUid` and `photoPath` never reach `Vendor`.
- **AC36 [U]** `locationSource` returns `"on-site"` when a pin and a verification exist, `"portal"` for a
  pin without verification, and `"none"` without a pin.
- **AC37 [C][W]** Given an on-site-verified vendor, when its row editor opens, then under Business
  Address a "Verified on site" badge shows with "Verified on site by <name> · <date> · ±<n> m" and a
  "View store photo" button.
- **AC38 [C][W]** "View store photo" opens a dialog that loads the full photo through
  `getVendorLocationPhoto`, shows a loading state, and on failure shows "The photo could not be
  loaded." with Retry.
- **AC39 [C][W]** Given a portal-set pin, the badge reads "Set in portal". Given no pin, no badge renders.
  The Add Vendor dialog never shows a badge.
- **AC40 [C]** Given an on-site-verified vendor, when the officer moves or removes the pin in the editor
  (unsaved), then the warning "Saving will replace the location verified on site." shows. After Save,
  the badge reads "Set in portal" (or disappears when removed).

### Quality gates and scope
- **AC41** `npx tsc --noEmit`, `npx expo lint` and `npx jest` pass in `citypass/` and in `citypass-portal/`.
- **AC42** No file under `citypass/src/app/(app)/sweepers`, `citypass/src/screens/sweepers` or
  `citypass-backend/functions/src/sweepers` changes (`git diff --stat` check).
- **AC43** No new dependency in any `package.json`. `npx expo-doctor` reports nothing new in `citypass/`.

### Manual (Android phone, local emulators, synthetic vendors)
- **AC44 [M]** Outdoors at a synthetic vendor with no pin: scan the QR in CI Location, wait until accuracy
  ≤ 50 m, take the storefront photo and tap "Save location". The portal (web) then shows "Verified on
  site" with my name and the photo, and the Scanner tab's off-site check on that vendor from the same
  spot is **not** off-site.
- **AC45 [M]** Indoors (accuracy > 50 m), the button stays disabled with "Waiting for a better GPS fix
  (±N m)". In airplane mode, tapping Save shows the no-connection message, and after reconnecting a
  retry succeeds.
- **AC46 [M]** On an existing pin, "Update location" shows the distance confirmation. Cancel leaves the
  pin unchanged. "Move pin" updates it. Switching between Scanner and CI Location tabs never shows two
  camera previews or a camera error.

## Test plan
- **Backend unit (Vitest, `npm test`)**: `test/unit/ci-location.test.ts` (parsers, status → error
  mapping, DTO, history entry, expected-location check); `test/unit/update-vendor.test.ts`
  (verification clear rule); `jest`-style fixtures stay synthetic.
- **Backend emulator (`npm run test:emulator`, `demo-citypass`, offset ports)**:
  `test/emulator/ci-location.test.ts` (AC24–AC32, with vendors from `vendorInput` and pins in Cebu City
  such as `10.293400,123.901200`); `test/emulator/rules.test.ts` (AC33).
- **App (Jest + RNTL, in-memory fakes)**: `utils/__tests__/ci-location.test.ts`,
  `services/__tests__/ci-location.firebase.test.ts`, `hooks/__tests__/use-ci-location.test.tsx`,
  `screens/scanner/CiLocation/__tests__/CiLocationScreen.test.tsx` (+ `.web` variant),
  `screens/scanner/Scanner/__tests__/Viewfinder.photo-mode.test.tsx`,
  `navigations/ScannerNavigator/__tests__/ScannerTabs.test.tsx`. Use `locationControl.emit` for fixes and
  the camera fake for `takePictureAsync`.
- **Portal (Jest)**: `utils/__tests__/location-source.test.ts`, `services/__tests__/vendors.firebase.test.ts`
  (mapping + `locationPhoto`), `VendorRegistration/__tests__/LocationSourceBadge.test.tsx`; web check per
  the web-first testing practice.
- **Manual**: AC44–AC46 on an Android phone (dev build), with `adb reverse` to the local emulators.

## Expected changed files

### Backend (`citypass-backend/`)
- `functions/src/lib/types.ts`
- `functions/src/lib/config.ts`
- `functions/src/lib/ci-location.ts` (new)
- `functions/src/vendors/get-vendor-location.ts` (new)
- `functions/src/vendors/set-verified-location.ts` (new)
- `functions/src/vendors/get-vendor-location-photo.ts` (new)
- `functions/src/vendors/update-vendor.ts`
- `functions/src/index.ts`
- `storage.rules`
- `firestore.rules`
- `functions/test/unit/ci-location.test.ts` (new)
- `functions/test/unit/update-vendor.test.ts`
- `functions/test/emulator/ci-location.test.ts` (new)
- `functions/test/emulator/rules.test.ts`

### Inspector app (`citypass/`)
- `app.json` (permission texts only)
- `packages/ui/src/Icon/icons.ts`
- `src/app/(app)/(scanner)/(tabs)/ci-location.tsx` (new)
- `src/navigations/ScannerNavigator/ScannerTabs.tsx`
- `src/screens/scanner/CiLocation/CiLocationScreen.tsx` (new)
- `src/screens/scanner/CiLocation/CiLocationScreen.web.tsx` (new)
- `src/screens/scanner/CiLocation/index.ts`, `styles.ts` (new)
- `src/screens/scanner/CiLocation/CiVendorPanel/{CiVendorPanel.tsx,index.ts,styles.ts}` (new)
- `src/screens/scanner/CiLocation/PositionPanel/{PositionPanel.tsx,index.ts,styles.ts}` (new)
- `src/screens/scanner/CiLocation/StorePhotoPanel/{StorePhotoPanel.tsx,index.ts,styles.ts}` (new)
- `src/screens/scanner/CiLocation/__tests__/CiLocationScreen.test.tsx` (new)
- `src/screens/scanner/Scanner/Viewfinder/Viewfinder.tsx` (optional `mode` prop)
- `src/screens/scanner/Scanner/__tests__/Viewfinder.photo-mode.test.tsx` (new)
- `src/hooks/use-ci-location.ts` (new), `src/hooks/__tests__/use-ci-location.test.tsx` (new)
- `src/hooks/use-location-fix.ts` (header comment only)
- `src/services/ci-location.ts` (new), `src/services/ci-location.firebase.ts` (new)
- `src/services/__tests__/ci-location.firebase.test.ts` (new)
- `src/services/firebase/dto.ts`
- `src/services/instances.ts`, `src/services/index.ts`
- `src/services/location.ts`, `src/services/location.web.ts`
- `src/utils/ci-location.ts` (new), `src/utils/__tests__/ci-location.test.ts` (new)
- `src/navigations/ScannerNavigator/__tests__/ScannerTabs.test.tsx` (new)
- `jest/fakes/ci-location.ts` (new), `jest/fakes/index.ts`

### Portal (`citypass-portal/`)
- `src/services/vendors.ts`
- `src/services/vendors.firebase.ts`
- `src/services/firebase/dto.ts`
- `src/services/firebase/vendor-backend.ts`
- `src/hooks/use-vendors.ts`
- `src/utils/location-source.ts` (new), `src/utils/__tests__/location-source.test.ts` (new)
- `src/screens/vendors/VendorRegistration/LocationSourceBadge/{LocationSourceBadge.tsx,StorePhotoDialog.tsx,index.ts,styles.ts}` (new)
- `src/screens/vendors/VendorRegistration/VendorFormFields/VendorFormFields.tsx` (slot only)
- `src/screens/vendors/VendorRegistration/VendorEditPanel/VendorEditPanel.tsx`
- `src/screens/vendors/VendorRegistration/__tests__/LocationSourceBadge.test.tsx` (new)
- `src/services/__tests__/vendors.firebase.test.ts`
- `jest/fakes/vendors.ts`
- `docs/features/ci-location-verification/feature-plan.md` (this file)

## Addendum A: full-screen store photo camera (2026-12-15)

**Request (verbatim):** "Please update the capture photo full screen screen like a default camera that has circle button center."

**Behaviour**
- "Take storefront photo" opens a **full-screen camera**. It covers the whole screen, including the header and tab bar, from edge to edge, with safe areas respected. The live rear-camera preview fills the screen.
- A **round shutter button** sits centred at the bottom: a white circle with a ring, about 72 dp, with the accessibility label "Take photo". A **close (X)** button sits at the top-left. A short hint at the top reads "Frame the storefront".
- While the photo is being taken, the shutter shows it is busy and can't be pressed twice.
- After the shot, a **full-screen review** shows the photo with **"Retake"** (back to the live camera) and **"Use photo"**. "Use photo" returns to CI Location with the thumbnail in the Storefront photo panel, which still has its existing "Retake" button.
- Close (X), and Android back, discard any unused shot and return with no photo. Discarded or late photo files are deleted, as now.
- Only one camera preview runs at a time. The CI Location QR viewfinder is not mounted while the full-screen camera is open, and the Scanner tab's camera is unchanged.
- The camera-error path keeps showing `STORE_PHOTO_FAILED` in the panel.
- Photo resize, upload, save and every other CI Location behaviour stay unchanged.

**Acceptance criteria**
- **A1 [C]** Tapping "Take storefront photo" renders the full-screen camera (`ci-camera-full`) with a live preview, a centred round shutter (`ci-shutter`, label "Take photo") and a close button (`ci-camera-close`). The "Capture photo" and "Cancel" inline buttons no longer exist.
- **A2 [C]** The shutter takes one photo. While the photo is being taken it is disabled, and a double tap takes only one picture.
- **A3 [C]** After the shot, the review (`ci-photo-review`) shows the image. "Retake" returns to the live camera and deletes the unused shot. "Use photo" closes the camera and the panel shows the thumbnail.
- **A4 [C]** Close (X) or hardware back leaves no photo, deletes any shot that wasn't used, and returns to the CI Location screen in the same state as before.
- **A5 [C]** While the full-screen camera is open, the QR viewfinder is not mounted, so only one camera runs.
- **A6 [C]** If taking the photo fails, `STORE_PHOTO_FAILED` shows and the inspector can try again.
- **A7 [Q]** `citypass` passes jest, `tsc` and `expo lint`. No new dependencies; any camera API used is checked against the installed SDK 58 types.
- **A8 [M]** On the Android phone: the camera fills the screen, the round shutter is centred at the bottom, the review shows Retake and Use photo, and Save location works with the photo taken this way.
