# Feature plan: CI Location live view (pin set only by CI Location, live map and store photo)

## Request
The user's messages (verbatim):

1. "In citypass-portal, please disable the Business Address only viewable maps, real time display when
   maps is displayed, close listening when maps is closed. After taking photo of CI location, will send
   gsp real time and accurate and the store photo can be clickable in printing card preview next to
   print or then pin mark is tapped next to displayed disabled business address field. Lastly, beside of
   maps, show the store photo, make it wider display so store photo can be seen proper togerther with the
   real time display of maps."
2. "Please disable the pin modification in portal, pin can be edited thru CI Location only."
3. "Please also adjust the view store photo align with "Verified on site" in citypass-portal row item."

This follows `ci-location-verification`. That feature is implemented but not committed. Its acceptance
review is PASS. Its release review is NOT READY only because the manual Android checks (AC44–AC46) are
still pending.

The portal can no longer set a vendor's map pin anywhere. Only the inspector app's CI Location tab can
set it.

- **Add Vendor** still takes a typed Business Address, but it has no map picker.
  - `issueVendor` refuses a pin.
  - `importVendors` ignores any location value without reporting it.
- **The row editor** (`VendorEditPanel`, existing vendors) makes both Business Address and the pin
  read-only. `updateVendor` refuses changes to either one.
- **The pin icon** next to the disabled address opens a wide, view-only location dialog. It has a live
  map on one side and the storefront photo on the other, with the verification details below.
  - While the dialog is open, it listens to the vendor document (Firestore `onSnapshot`). A CI save
    therefore moves the marker, updates the details and loads the new photo.
  - Closing the dialog stops the listener.
- **The card preview** gets a new "Store photo" button next to "Print ID Card", which opens the same
  dialog.
- **The row editor's "Verified on site" badge** and its "View store photo" button sit on one row,
  vertically centred.

## Decisions already made (by the user, through the orchestrator)
- **D1.** The portal sets no pin anywhere: not in Add Vendor, not in the row editor, not through
  import. Add Vendor still takes a typed, editable Business Address. In the row editor, the address is
  read-only too.
- **D2.** In the row editor, the pin icon stays tappable and opens the view-only dialog. There is no
  pick, move or remove.
- **D3.** The server enforces the rules:
  - `updateVendor` refuses address or pin changes, but still accepts unchanged values, because older
    portal builds send every field.
  - `issueVendor` refuses a non-empty `businessLocation`.
  - `importVendors` drops location values silently.
- **D4.** The "Saving will replace the location verified on site" warning is removed.
- **D5.** The dialog is wide (about 1100 px) on a desktop browser and stacks on narrow widths.
- **D6.** The dialog is live while open (`onSnapshot`) and unsubscribes on close or unmount. Both are
  tested.
- **D7.** A "Store photo" button sits next to "Print ID Card", only where the print actions are shown.
- **D8.** The inspector app does not change unless there is a real gap (see Q1).
- **D9.** In the row editor's `LocationSourceBadge`, "View store photo" sits on the same row as the
  "Verified on site" badge, vertically centred, and wraps neatly on narrow widths.

## Open questions (each answered with a default; the user can overrule them)
- **Q1. "After taking photo … will send GPS real time and accurate".**
  - What the app does today (`citypass/src/screens/scanner/CiLocation/CiLocationScreen.tsx:197-218`,
    `src/services/location.ts:214-216`, `src/utils/location-fix.ts`):
    - It runs a live `watchPositionAsync` with `Accuracy.Highest`, `timeInterval: 1000` and
      `distanceInterval: 0`.
    - Save sends the **latest** fix, and only if `canSave` passes: accuracy ≤ 50 m, not mocked, and at
      most 30 s old.
    - "Move pin" checks the newest fix again before it sends.
  - **Default: no app change.** A separate "fix at photo time" field was rejected:
    - nothing would read it;
    - it would need a second accuracy and age gate and a backend type change;
    - in practice it would differ from the save-time fix by only a few metres.
  - In the portal, "real time" is delivered by the live dialog (D6). The pin reaches the portal about
    1–2 s after the save transaction.
- **Q2. Who can correct a wrong business address on an existing vendor?** Nobody, in the portal.
  **Default:** accept this as the user's decision. A correction flow, such as an admin override, would
  be a separate feature. This is listed as a risk.
- **Q3. Imported vendors with an empty Business Address.** Imports allow a blank address and only show
  a warning. With the field locked, such a vendor could never be saved again.
  - **Default:** in edit mode, the required and format checks for `businessAddress` are waived while
    the value equals the stored value. This applies on the client (form option `lockedAddress`) and on
    the server (`applyVendorPatch`).
  - The stored pin's format check is waived the same way on the server.
- **Q4. Error code for a refused address or pin.** **Default:** `invalid-argument` with `fieldErrors`.
  This reuses the portal's existing mapping in `errors.ts`, which turns it into
  `VendorError('validation')` and shows the messages. The messages are:
  - `businessAddress`: "The business address can't be changed after the vendor is registered"
  - `businessLocation`: "The pin is set with CI Location in the app"

  `businessLocation` is no longer a portal form field (see the portal data layer). If an older client
  triggers this error, the message appears in the error toast text, not inline.
- **Q5. What the portal sends.** **Default:**
  - The row editor omits `businessAddress` and `businessLocation` from the `updateVendor` patch.
  - Add Vendor never sends `businessLocation`.

  The server's partial patch keeps the stored values. Without this, an editor opened before a CI save
  would send the old pin and be refused.
- **Q6. Native portal (iOS/Android).** The portal ships on the web. **Default:**
  - The locked pin action shows on every platform.
  - On native, the dialog's map pane uses the `LocationMap.tsx` fallback with the text "The map is
    available in the web portal." The photo and details still show.
  - Only web is tested.
- **Q7. The badge's "View store photo" button.** **Default:** it opens the same live location dialog.
  `StorePhotoDialog` is replaced by a reusable `StorePhotoView` that keeps the loading, error and
  Retry behaviour.
- **Q8. "Store photo" in the preview for a draft or a deactivated vendor.** **Default:**
  - Disabled with "Issue the ID first" when there is no issued vendor (`isDraft`).
  - Enabled for a deactivated vendor, since only viewing is possible.
- **Q9. Dead code after the picker is removed.** `LocationPickerDialog` is only used by
  `VendorFormFields`. The Nominatim reverse-geocode autofill is only used by the picker. **Default:
  remove both.**
  - **Removed:**
    - `LocationPicker/LocationPickerDialog.tsx`, its export in `LocationPicker/index.ts`, and the
      picker-only styles (`body`, `coords`, `footer`, `spacer`);
    - in `utils/business-location.ts`: `reverseGeocode`, `shortAddress`, `NominatimAddress` and
      `REVERSE_GEOCODE_URL`, with their tests;
    - in `VendorFormFields`: `PICK_LOCATION_LABEL`, `VIEW_LOCATION_LABEL`, `LOOKUP_FAILED_TEXT`, and the
      `mapOpen`, `lookupFailed`, `applyLocation` and `removeLocation` state.
  - **Kept:**
    - `LocationMap` (web shell and native fallback), `load-location-map.ts` and
      `LeafletLocationMap.web.tsx`: the live dialog uses them.
    - `parseBusinessLocation`, `displayBusinessLocation`, `PH_BOUNDS`, `DEFAULT_CENTER`, `DEFAULT_ZOOM`
      and `PIN_ZOOM`.
    - `pinnedText`, for the locked helper.
    - `formatBusinessLocation`, only if something still uses it after the change; `tsc` and lint will
      show this.
  - **`LeafletLocationMap` becomes view-only:**
    - It loses its click-to-pin, drag and `onChange`.
    - It keeps its **name and file path**, so `sweepers/StreetSweepers/RouteMap/leaflet-chunk.web.ts`
      (which re-exports it) is not touched.
    - The `LocationPicker/` folder is **not renamed**, for the same reason. Its name is now historical;
      a header comment in `LocationPicker/index.ts` explains this.
  - With the reverse-geocode call gone, the portal no longer sends any request to
    nominatim.openstreetmap.org.
- **Q10. `issueVendor` input that is not a string** (for example a number or an object in
  `businessLocation`). **Default:** refuse anything other than `undefined`, `null` or a blank string,
  with the same field error. A blank value means "no pin" and is accepted, because an older portal
  build sends `null`.

## Architecture notes

### Backend (`citypass-backend/functions/`)
- `lib/validation.ts`:
  - New messages `VENDOR_FORM_MESSAGES.businessAddressLocked` and `businessLocationLocked` (texts in
    Q4).
  - New pure `issueLocationError(data: Record<string, unknown>): FieldErrors`. It returns
    `{ businessLocation: businessLocationLocked }` when `data.businessLocation` is anything except
    `undefined`, `null` or a blank string.
- `vendors/issue-vendor.ts`:
  - It merges `issueLocationError(request.data)` into the validation errors, before the association
    read and before any write. A non-empty result means `invalid-argument` with `fieldErrors`, and no
    ID is used.
  - `prepareVendor` is called with `businessLocation: ""`, so a new vendor's `businessLocation` is
    always `null`.
  - The `IssueVendorRequest.businessLocation` doc comment now says "accepted only blank or null;
    refused otherwise".
- `vendors/import-vendors.ts`: no logic change. `parseImportRequest` already overrides the value with
  `businessLocation: ""` (`import-vendors.ts:160`), so any location value in a row is dropped, with no
  skip and no warning. A unit test and an emulator test pin this behaviour down (AC7). The doc comment
  is updated to say so.
- `vendors/update-vendor.ts`:
  - New pure `lockedFieldChanges(current: VendorDoc, patch: VendorPatch): FieldErrors`:
    - `businessAddress` is in the patch and `cleanText(patch) !== cleanText(stored ?? "")` →
      `businessAddressLocked`;
    - `businessLocation` is in the patch and `portalPinChanged(stored, patchPin)` →
      `businessLocationLocked`. A malformed pin counts as a change.
    - Keys that are left out, or that carry the same normalized value, are allowed.
  - It runs inside the transaction, against the freshly read doc. A non-empty result means
    `invalid-argument` with `fieldErrors`, and nothing is written.
  - `applyVendorPatch` waives the `businessAddress` and `businessLocation` validation errors when the
    merged value equals the stored value (Q3).
  - **Removed:**
    - `portalLocationChange`, together with its `locationVerification: null` clear and its
      `locationHistory` (`method: "portal"`) write;
    - the now-unused imports of `historyEntry` and `normalizePin`.

    `historyEntry` and `normalizePin` stay in `lib/ci-location.ts`, because `setVerifiedLocation` uses
    them. `portalPinChanged` stays and is used by the lock. `LocationHistoryDoc.method` keeps
    `"portal"`, so old entries still type-check.
- No change to `setVerifiedLocation`, `getVendorLocation`, `getVendorLocationPhoto`, `verifyPass`,
  `firestore.rules` or `storage.rules`. `vendors/{id}` is already readable with
  `allow read: if isActiveOfficer()`, which covers a single-document listen. A rules test proves this
  (AC12).
- Pins that were set in the portal before this feature stay as they are. They still show "Set in
  portal", and the 300 m off-site check still uses them.

### Portal: data layer
- `services/vendors.ts`:
  - New type `VendorLocationLive = { businessAddress: string; businessLocation: string | null;
    locationVerification: VendorLocationVerification | null }`. It has no `photoPath`, no `byUid` and
    no Storage path.
  - New method `VendorService.watchLocation(id, onChange: (live: VendorLocationLive | null, meta:
    { fromCache: boolean }) => void, onError: (e: VendorError) => void): () => void`.
  - `NewVendorInput` loses `businessLocation`.
  - `VendorUpdateInput` becomes `Omit<VendorDetails, 'businessAddress'> & { expiryDate: string }`
    (Q5).
- `services/firebase/dto.ts`: the `issueVendor` and `updateVendor` request types are changed to match.
- `services/firebase/vendor-backend.ts`: new `watchVendor(id, onNext: (dto: VendorDto | null,
  fromCache: boolean) => void, onError: (e: unknown) => void): Unsubscribe`. It uses
  `onSnapshot(doc(getDb(), 'vendors', id), …)` and maps the result with `vendorFromDoc`.
- `services/vendors.firebase.ts`:
  - `watchLocation` maps the DTO to `VendorLocationLive` and drops `photoPath`.
  - Errors go through `toVendorError`.
  - The unsubscribe it returns is idempotent.
- `utils/validation.ts` and `hooks/use-vendor-form.ts`:
  - `businessLocation` is removed from `VendorFormValues`, `VendorFormField`, `EMPTY_VENDOR_FORM`,
    `vendorToFormValues`, `toVendorDetails` and the format rule. No form can hold or send a pin.
  - New option `VendorFormOptions.lockedAddress?: boolean`. It skips the address rules (Q3).
- `IdCardPreviewPanel/card-side-fields.ts`: the `businessLocation` entry is removed. The `Record` over
  the field union requires this.
- `jest/fakes/vendors.ts`:
  - `watchLocation` keeps listeners per vendor and emits on a microtask.
  - New test helpers:
    - `__setLocation(id, partial)` changes the vendor and emits to its listeners.
    - `__failWatch(id, error)` sends an error to that vendor's listeners.
    - `__activeWatches(id?)` returns how many listeners are open.
  - `update` refuses a changed address or pin with `VendorError('validation', …, fieldErrors)`, and no
    longer clears `locationVerification`.
  - `create` ignores a location value, so new vendors have none.
- `hooks/use-vendors.ts`: new `useVendorLiveLocation(vendorId: string | null)`, returning `{ status:
  'loading' | 'ready' | 'missing' | 'error'; live; fromCache; retry() }`.
  - It subscribes in a `useEffect` keyed by the id, an attempt counter and the officer role, and
    unsubscribes in the cleanup.
  - On every `ready` snapshot it patches the cached vendor (`vendorKeys.list()` and `detail(id)`). Only
    `businessLocation` and `locationVerification` change, through `setQueryData`, with no
    invalidation.
  - `useVendorLocationPhoto` is reused as it is. Its key includes `verification.at`, so a new
    verification causes one new fetch and an unrelated doc change causes none.

### Portal: UI
- `LocationPicker/types.ts`: `LocationMapProps` becomes `{ value: LatLngPoint | null; height: number;
  label: string }`. There is no `onChange`.
- `LocationPicker/LeafletLocationMap.web.tsx` (view-only):
  - No `ClickToPin`, a marker that cannot be dragged (title "Business location"), and the default
    cursor.
  - A `FollowPin` child calls `map.setView(pin, PIN_ZOOM)` when the first pin arrives, and
    `map.panTo(pin)` when the pin moves.
  - It also calls `invalidateSize` when the pane's width changes, in addition to the existing 250 ms
    timer.
- `LocationPicker/LocationMap.tsx` (native fallback): `NATIVE_MAP_TEXT` becomes "The map is available
  in the web portal."
- New folder `VendorRegistration/VendorLocationDialog/`, with `VendorLocationDialog.tsx`,
  `LocationDetails.tsx`, `StorePhotoView.tsx`, `styles.ts` and `index.ts`.
  - Props: `{ vendorId; vendorName; onClose; testID? }`. It is mounted only while open.
  - Frame:
    - `Dialog` with the title "Business location" and `maxWidth={1100}`;
    - `fullScreen` on phones (`!isFormTwoCol`).
  - Layout: the body is a row when the window width is at least 900, and a column otherwise.
    - The **map pane** (flex 1) is `LocationMap` with a height of `clamp(280, windowHeight − 360,
      520)`.
    - The **photo pane** (flex 1, same height) is `StorePhotoView`. It shows the full photo with
      `contentFit="contain"`. A pin without a photo shows "No store photo yet".
    - The **details** (`LocationDetails`) sit below both panes. They show:
      - the vendor name and ID, and the Business Address (read-only);
      - the source badge;
      - "Verified on site by <name>", the date and time (Asia/Manila), "Accuracy ±N m" and the
        coordinates;
      - an "Open in Google Maps" link (`mapsUrl` plus `webExternalHref`, as in
        `ReportDetailScreen`);
      - a status line: "Live" when `fromCache` is false, "Connecting…" when it is true.
  - With no pin, both panes are replaced by "No location yet. An inspector sets it with CI Location in
    the app."
  - Other states: "Loading location…"; an error ("The location could not be loaded.") with Retry; and
    "Vendor not found."
  - A polite live region announces "Location updated" when the pin or the verification changes while
    the dialog is open.
- `VendorFormFields`:
  - The map picker branch is removed for every caller. The `Platform` import stays only if it is still
    used, for the birth date warning.
  - New optional prop `lockedLocation?: { businessLocation: string | null | undefined; onView: () =>
    void }`. When it is passed:
    - the Business Address field gets `editable={false}`, with no `onChangeText` and no `onFocus`;
    - the helper reads `Pinned · lat, lng` (from the saved pin) or "No location yet · set with CI
      Location";
    - `trailingAction` is `{ icon: 'location-on', label: 'View business location', onPress: onView }`.
  - When it is not passed (Add Vendor), Business Address is a plain editable text field with no
    trailing action.
- `VendorEditPanel`:
  - It owns `locationOpen`, passes `lockedLocation` and renders `VendorLocationDialog` while it is
    open.
  - It strips `businessAddress` from the details it sends. (`businessLocation` is no longer in the form
    at all.)
  - It passes `onViewPhoto` to `LocationSourceBadge` and no longer passes `formLocation`.
- `LocationSourceBadge` (D9):
  - One header row (`testID ${testID}-row`) holds the `Badge` and, when `hasPhoto`, the "View store
    photo" `Button`, as direct siblings.
  - Row style: `flexDirection: 'row'`, `flexWrap: 'wrap'`, `alignItems: 'center'`, `columnGap:
    Spacing.sm`, `rowGap: Spacing.xs`.
  - The Badge gets `style={styles.badgeInRow}` (`alignSelf: 'center'`). This overrides the Badge's
    default `alignSelf: 'flex-start'` (`packages/ui/src/Badge/styles.ts:9`). That default is why the
    24 px badge sits higher than the 32 px `sm` button.
  - The button keeps `size="sm"` and `variant="text"` and gets `style={styles.inlineAction}`
    (`alignSelf: 'center'`, no extra margin).
  - The "Verified on site by …" text stays on its own line under the row.
  - On narrow widths the button wraps to the next line, left-aligned under the badge, with `rowGap`
    spacing and no overflow.
  - The `replaceWarning` text and its element are removed.
- `utils/location-source.ts`: `pinChanged` is removed, because nothing else uses it.
- `VendorRegistrationScreen`:
  - It creates `editForm` with `useVendorForm(undefined, undefined, { lockedAddress: true })`.
  - It owns `locationVendor: { id, name } | null` and passes `onOpenLocation` to `IdCardPreviewPanel`.
- `IdCardPreviewPanel`: new optional `onOpenLocation`, rendered only when `onPrint` is set, next to
  "Print ID Card".
  - It is an `IconButton` with icon `storefront`, label "Store photo", variant `outline` and testID
    `id-card-location` (or `${prefix}-location`).
  - It is disabled with "Issue the ID first" when `isDraft`.
- Removed: `StorePhotoDialog.tsx`, whose body moves to `StorePhotoView`.

### Superseded acceptance criteria from earlier plans
- **`ci-location-verification`:**
  - AC31 (a portal pin edit clears the verification) is replaced by AC1–AC3 and AC8–AC9.
  - AC40 (the replace warning) is removed and replaced by AC22.
  - AC38's dialog: the store photo now opens in the live dialog, and `StorePhotoView` keeps that
    behaviour (AC34).
  - That plan's Q4 no longer applies.
  - Still true: AC39 ("Set in portal" badge; no badge in Add Vendor). Existing portal pins keep that
    label.
- **`business-location-map`:**
  - **AC1** (map button on Business Address in Add Vendor and the row editor) is replaced. Add Vendor
    has no map button (AC17). The row editor's button only views (AC19–AC20).
  - **AC2, AC3, AC4 and AC5** (pick on the map, click or drag the pin, "Use this location" with address
    autofill, lookup-failure notice) are removed everywhere.
  - **AC6** (view the pin): "Pinned · lat, lng" remains in the row editor only. The dialog is now the
    view-only live dialog.
  - **AC7** (Remove pin) is removed.
  - **AC8** (saving persists the pin through `issueVendor` and `updateVendor`) is replaced.
    `issueVendor` refuses a pin (AC5–AC6), and `updateVendor` refuses a change (AC1, AC8).
  - **AC9** (the server rejects a malformed or out-of-Philippines pin; a blank value clears it) is
    replaced. Any non-blank pin is refused on issue, and any change is refused on update. A blank value
    no longer clears a stored pin.
  - Still true: **AC10** (Leaflet stays out of the entry and `__common` chunks; see AC18) and **AC11**.
  - The plan's Nominatim usage-policy risk no longer applies, because no geocoding requests are made.

## Affected areas
- **Screens:** `VendorRegistrationScreen`.
- **Components:**
  - Changed: `VendorFormFields`, `VendorEditPanel`, `IdCardPreviewPanel` (plus `card-side-fields`),
    `LocationSourceBadge`, and in `LocationPicker/`: `LeafletLocationMap.web`, `LocationMap` (native),
    `types`, `styles` and `index`.
  - New: `VendorLocationDialog`, `LocationDetails` and `StorePhotoView`.
  - Removed: `LocationPickerDialog` and `StorePhotoDialog`.
  - `AddVendorDialog` and `RegistrationForm` keep their source, but their behaviour changes through
    `VendorFormFields`.
- **Hooks, services and types:** `services/vendors.ts`, `services/vendors.firebase.ts`,
  `services/firebase/vendor-backend.ts`, `services/firebase/dto.ts`, `hooks/use-vendors.ts`,
  `hooks/use-vendor-form.ts`, `utils/validation.ts`, `utils/location-source.ts`,
  `utils/business-location.ts` and `jest/fakes/vendors.ts`.
- **Navigation:** none.
- **APIs:**
  - `issueVendor` refuses a pin.
  - `updateVendor` adds the lock and the waiver, and loses the clear path.
  - `importVendors` keeps its logic; only a test and a comment change.
  - A new client `onSnapshot` on `vendors/{id}`, with no rules change.
  - The inspector app does not change.

## Dependencies and risks
- **Packages:** none new. The plan uses the existing `firebase` (^13.4, including `onSnapshot`),
  `leaflet` / `react-leaflet`, `expo-image` and `@tanstack/react-query`. Leaflet stays in the existing
  lazy chunk.
- **Native / dev build needed:** no.
- **Expo API check:** no new Expo or React Native API is used. The plan reuses RN `Modal` (through
  `Dialog`), `useWindowDimensions`, `Linking` and `expo-image`, all already used in the portal
  (SDK 58). I had no docs-fetch tool in this session. If the developer touches any other Expo API, they
  must check it against https://docs.expo.dev/versions/v58.0.0/ as `AGENTS.md` requires.
  `onSnapshot` should be checked against the installed Firebase v13 typings.
- **Risks:**
  - *No pin for new vendors until a CI visit.* Every new vendor starts without a pin, and the off-site
    check (`offSiteFinding`) is skipped until an inspector verifies the store on site. The user chose
    this behaviour.
  - *No address correction path* (Q2). This is an accepted product gap.
  - *Listener leaks.* Mitigations: the dialog is mounted only while open; the effect cleanup
    unsubscribes; the effect depends on the vendor id; and tests check that no listener is left open
    after close, unmount and an id change (AC31–AC32). A Firestore error ends the listener, so Retry
    must subscribe again.
  - *Stale editor vs. live data.* The editor never sends the location fields (Q5). The badge and helper
    read the cache, which the hook patches.
  - *Older portal builds still open in browsers:*
    - They send every field, including `businessLocation: null` on Add Vendor. Blank and unchanged
      values pass.
    - An old Add Vendor form with a picked pin gets the `businessLocation` error in the toast, and the
      vendor is not created.
    - An old editor after a CI save gets the same error. This is the intended safe failure.
  - *Existing tests that rely on portal pins or address edits must change:*
    - Emulator `ci-location.test.ts:163,304,336-355` seed or move a pin with `updateVendor`. They must
      seed it with the Admin SDK (synthetic data) instead.
    - `callables.test.ts:907,913` (duplicate check through an address edit).
    - `test/unit/business-location.test.ts` ("updateVendor with a location", and the `issueVendor` pin
      cases).
    - Portal `BusinessLocationField.test.tsx` (rewritten for the new behaviour),
      `use-vendor-form.test.ts`, `validation.test.ts`, `business-location.test.ts`,
      `VendorRegistrationScreen.test.tsx`, `LocationSourceBadge.test.tsx`, and
      `firebase-config.test.ts:73` if its fixture type changes.
  - *Leaflet in a modal:* the map needs `invalidateSize` after the dialog animates in and after the
    stacked layout changes width.
  - *Large photo in a wide pane:* the photo is at most 1600 px. It is fetched once per verification,
    each full view is logged by the server, and live updates do not refetch it unless `verification.at`
    changes.
  - *Offline:* the dialog shows "Connecting…", and the map shows its existing error state.
  - *Privacy:* the snapshot carries the whole vendor doc over the wire, as the list read already does.
    The mapping keeps `byUid` and `photoPath` out of the UI types.
  - *Badge alignment on web:* react-native-web turns `columnGap`/`rowGap` into CSS `gap`, which modern
    browsers support. The web check confirms the alignment with a screenshot and element measurements
    (AC24).
  - *Street sweepers:* `leaflet-chunk.web.ts` and `RouteMap/map-style` are imported but not edited, and
    nothing is renamed.

## Implementation steps
Each step is one reviewable commit. The backend comes first.

1. **Backend pure rules.**
   - Add the messages and `issueLocationError` in `lib/validation.ts`.
   - Add `lockedFieldChanges` and the `applyVendorPatch` waiver in `update-vendor.ts`.
   - Unit tests: `update-vendor.test.ts` (AC1–AC4), `validation.test.ts` (AC5), and update
     `business-location.test.ts`.
2. **Backend wiring.**
   - `issueVendor` refuses a pin; `updateVendor` applies the lock.
   - Remove `portalLocationChange` and its history write.
   - Update the `importVendors` comment.
   - Add the `import-vendors.test.ts` case for AC7.
3. **Backend emulator and rules tests.**
   - `ci-location.test.ts`: seed pins with the Admin SDK; replace the AC31 cases (AC6, AC8–AC10).
   - `callables.test.ts`: adapt the address and pin cases (AC11) and add the issue and import cases
     (AC6–AC7).
   - `rules.test.ts`: AC12.
   - Run `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator`.
4. **Portal service contract.**
   - `VendorLocationLive`, `watchLocation`, and the new `NewVendorInput` / `VendorUpdateInput`.
   - The `dto.ts` request types.
   - `watchVendor` and its mapping.
   - Tests: AC13–AC14.
5. **Portal fake:** `watchLocation` plus its helpers, the update lock, and create ignoring a pin
   (AC15).
6. **Portal hook:** `useVendorLiveLocation` with the cache patch, plus tests (AC31–AC33).
7. **Portal form:**
   - Remove `businessLocation` from the form values, field union, `toVendorDetails`, the format rule
     and `card-side-fields`.
   - Add `lockedAddress`.
   - Tests: AC16.
8. **Remove the portal picker and the dead code (Q9):**
   - Remove the picker branch from `VendorFormFields`.
   - Delete `LocationPickerDialog.tsx`.
   - Remove the picker styles and the Nominatim helpers.
   - Make `LeafletLocationMap` view-only with `FollowPin`; update `LocationMapProps` and the native
     text.
   - Rewrite `BusinessLocationField.test.tsx` (AC17–AC18, AC27).
9. **`StorePhotoView` and `VendorLocationDialog`** (with `LocationDetails`). Delete
   `StorePhotoDialog.tsx`. Tests: AC25–AC30, AC34.
10. **Row editor and badge:**
    - `VendorFormFields.lockedLocation`.
    - `VendorEditPanel`: the dialog and stripping the address from the patch.
    - `LocationSourceBadge`: the warning removed, the single centred row, `onViewPhoto`.
    - `pinChanged` removed.
    - `editForm` options.
    - Tests: AC19–AC23, AC35.
11. **Print preview button:** `IdCardPreviewPanel.onOpenLocation` and the screen wiring (AC36–AC37).
12. **Checks:**
    - Portal: `npx tsc --noEmit`, `npx expo lint` and `npx jest`.
    - Backend: build, lint, `npm test` and `npm run test:emulator`.
    - The web check (AC38–AC43) against the local emulators.

## Acceptance criteria
Test levels:
- **[U]** unit test: backend Vitest or portal Jest.
- **[C]** portal component test: RNTL with the in-memory fakes.
- **[E]** backend emulator test: `npm run test:emulator`, a `demo-` project, synthetic vendors.
- **[W]** web check: the portal dev server with `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` against
  `npm run serve`, using synthetic data only. When a CI save is needed, a script calls the
  `setVerifiedLocation` callable on the emulator as a synthetic inspector; no phone is involved.

### Backend: `updateVendor` lock
- **AC1 [U]** `lockedFieldChanges(current, patch)` returns:
  - `{}` when the patch leaves out both `businessAddress` and `businessLocation`;
  - `{}` when both are present but equal after normalization. Examples: `"  Test   Street "` equals
    `"Test Street"`; `"10.2934, 123.9012"` equals `"10.293400,123.901200"`; `null`, `""` and a missing
    stored pin are all "no pin".
  - "The business address can't be changed after the vendor is registered" for a different address;
  - "The pin is set with CI Location in the app" for a moved, added, removed or malformed pin.
- **AC2 [U]** `applyVendorPatch` returns `ok: true` for a stored vendor with an empty
  `businessAddress` when the patch leaves the address out or sends `""`.
- **AC3 [U]** `update-vendor.ts` no longer exports `portalLocationChange`. `updateVendor` never writes
  `locationVerification` or `locationHistory` (code check, and AC9).
- **AC4 [U]** `parseUpdateRequest` still accepts the `businessAddress` and `businessLocation` keys. An
  older client therefore gets the field error, not "cannot be edited".

### Backend: `issueVendor` and `importVendors`
- **AC5 [U]** `issueLocationError(data)`:
  - returns `{}` when `businessLocation` is missing, `null`, `""` or `"   "`;
  - returns `{ businessLocation: "The pin is set with CI Location in the app" }` for `"10.2934,123.9012"`,
    `"garbage"`, `123` and `{}`.
- **AC6 [E]** `issueVendor` with a valid pin fails with `invalid-argument` and
  `details.fieldErrors.businessLocation`. No vendor doc is created and the vendor ID counter does not
  move. With `businessLocation` set to `null`, `""` or left out, the vendor is issued and the stored
  `businessLocation` is `null`.
- **AC7 [U][E]** `importVendors` rows that carry a `businessLocation` (a valid pin, a malformed value,
  or a number) are imported as usual: no skip, no warning, and a stored `businessLocation` of `null`.
  The response is the same as for the same rows without the key.

### Backend: lock in the emulator
- **AC8 [E]** For an issued vendor, `updateVendor` with a different `businessAddress`, or with a pin
  that is moved, added or removed, fails with `invalid-argument` and the matching `fieldErrors` key.
  `businessAddress`, `businessLocation`, `locationVerification` and `updatedAt` stay unchanged.
- **AC9 [E]** Setup: a vendor verified on site with `setVerifiedLocation`. When an officer saves
  another field, with the address and pin either left out or repeated with their stored values, the
  save succeeds. `businessLocation` and `locationVerification` are unchanged, and no new
  `locationHistory` entry is written.
- **AC10 [E]** An imported vendor with an empty address can be saved with a new `businessType`
  (address left out).
- **AC11 [E]** Every existing emulator test passes. The tests that seeded or edited pins and addresses
  through the callables are rewritten as described under risks.
- **AC12 [E]** Rules:
  - An active officer can `get` and listen (`onSnapshot`) to `vendors/{id}`.
  - An inspector-only account, an inactive officer and a signed-out user are denied.
  - `firestore.rules` is unchanged.

### Portal: data layer and form
- **AC13 [U]** `watchLocation` (with the backend stubbed):
  - maps a snapshot to `{ businessAddress, businessLocation, locationVerification }`;
  - passes `null` for a missing doc and passes `fromCache` through;
  - turns errors into `VendorError`;
  - returns an unsubscribe that calls the backend's unsubscribe once, even when called twice;
  - emits no `photoPath`, no `byUid` and no `ci-location-photos/` string.
- **AC14 [U]** `vendors.firebase.ts` sends no `businessAddress` and no `businessLocation` key in the
  `update` patch, and no `businessLocation` key in the `create` (`issueVendor`) payload.
- **AC15 [U]** The fake:
  - `watchLocation` emits asynchronously;
  - `__setLocation` emits to every listener of that vendor;
  - `__activeWatches` counts open listeners;
  - `update` with a changed address or pin rejects with `VendorError('validation')`;
  - `create` stores no pin.
- **AC16 [U]**
  - `VendorFormValues` has no `businessLocation` (checked by `tsc`), and `toVendorDetails` returns
    none.
  - `validateVendorForm(values, today, { lockedAddress: true })` returns no `businessAddress` error for
    an empty address.
  - Without the option, the address rules are unchanged.

### Portal: Add Vendor and dead code
- **AC17 [C]** In the Add Vendor dialog:
  - Business Address can be edited and accepts typed text;
  - it has **no** trailing map action on any platform;
  - "Pick location on map", "Use this location" and "Remove pin" appear nowhere;
  - after Generate, `vendorService.create` was called without `businessLocation`, and the issued vendor
    has no pin.
- **AC18 [U]**
  - `grep -r` over `src/` and `jest/` finds no `LocationPickerDialog`, `reverseGeocode`,
    `shortAddress`, `REVERSE_GEOCODE_URL`, `nominatim`, `PICK_LOCATION_LABEL` or
    `LOOKUP_FAILED_TEXT`.
  - `leaflet-chunk.web.ts` is unchanged (`git diff` is empty), and its `LeafletLocationMap` export
    still resolves (`tsc`).
  - Leaflet stays out of the entry and `__common` web chunks, checked the same way as
    business-location-map AC10.

### Portal: row editor
- **AC19 [C]** In the row editor:
  - Business Address cannot be edited (`editable={false}`) and shows the saved address;
  - the trailing action reads "View business location" (icon `location-on`), with or without a pin.
- **AC20 [C]**
  - The helper reads "Pinned · 10.293400, 123.901200" when there is a saved pin, and "No location yet ·
    set with CI Location" when there is none.
  - The action opens `VendorLocationDialog`. There is no way to pick, move or remove the pin.
- **AC21 [C]** An imported vendor with an empty address can be saved after editing another field
  (`lockedAddress` applies), and the update payload has no address.
- **AC22 [C]** For an on-site-verified vendor:
  - "Saving will replace the location verified on site." never renders;
  - saving another field sends no `businessAddress` or `businessLocation`;
  - the badge still reads "Verified on site" afterwards.

### Portal: badge alignment (D9)
- **AC23 [C]** In `LocationSourceBadge` for an on-site vendor with a photo:
  - The "Verified on site" badge (`…-badge`) and the "View store photo" button (`…-photo`) are both
    direct children of the same `…-row` view.
  - The row's flattened style has `flexDirection: 'row'`, `flexWrap: 'wrap'` and
    `alignItems: 'center'`.
  - Both the badge's and the button's flattened styles have `alignSelf: 'center'`.
  - The verification text (`…-text`) is **outside** the row.
  - Without a photo, the row holds only the badge.
- **AC24 [W]** In the row editor at a 1280 px window:
  - the badge and "View store photo" are on one line;
  - their vertical centres differ by at most 2 px (DOM `getBoundingClientRect`);
  - a screenshot is saved.

  At a 360 px window, the button either stays on the line or wraps to the next line left-aligned under
  the badge, with no horizontal overflow (screenshot).

### Portal: live location dialog
- **AC25 [C]** For an on-site vendor with a photo, at a window width of 1280:
  - the dialog (`maxWidth` 1100) shows the map region and the store photo ("Storefront of <name>")
    side by side, in one row container;
  - it shows "Verified on site by <name>", the date, "Accuracy ±12 m" and "10.293400, 123.901200";
  - "Open in Google Maps" links to
    `https://www.google.com/maps/search/?api=1&query=10.29340,123.90120`.
- **AC26 [C]** Narrow widths and empty states:
  - At a window width of 600, the panes stack.
  - A pin without a photo shows the map and "No store photo yet".
  - No pin shows "No location yet. An inspector sets it with CI Location in the app." and neither pane.
- **AC27 [C]** The map is view-only:
  - `LocationMapProps` has no `onChange`, and `LeafletLocationMap` sets no `click` or `dragend`
    handler (checked in code and with the mocked map module).
  - When the `value` prop changes, `FollowPin` re-centres the map.
- **AC28 [C]** "Loading location…" shows first. A watch error shows "The location could not be
  loaded." with Retry. Retry subscribes again (`__activeWatches` back to 1) and then shows the data. A
  missing vendor shows "Vendor not found."

### Portal: real-time subscription
- **AC29 [C]** With the dialog open, `__setLocation` moves the pin and sets a new verification (new
  `at`, `hasPhoto: true`). Then, without reopening:
  - the coordinates and the "Verified on site by" text update;
  - "Location updated" is announced;
  - `locationPhoto` is called once more with the `full` variant;
  - after the dialog closes, the editor's badge and pin helper show the new values.
- **AC30 [C]** A change to an unrelated field, or an emit with the same verification `at`, makes no
  new `locationPhoto` call.
- **AC31 [C]** Subscribe and unsubscribe:
  - Opening the dialog sets `__activeWatches(id)` to 1.
  - Closing it (close button, or `onRequestClose` for Escape or the backdrop) sets it to 0.
  - Unmounting the screen while the dialog is open sets it to 0.
  - Three open/close cycles never leave more than 1 open.
- **AC32 [U]** `useVendorLiveLocation`:
  - `null` subscribes to nothing;
  - when the id changes from A to B, A is unsubscribed before B emits, and a late emit from A is
    ignored;
  - a session without the officer role subscribes to nothing.
- **AC33 [C]** The status line reads "Connecting…" while `fromCache` is true, and "Live" after a
  snapshot from the server.

### Portal: photo view
- **AC34 [C]** `StorePhotoView` shows a loading state, then the image. A failure or a `null` photo
  shows "The photo could not be loaded." with Retry, and Retry refetches.
- **AC35 [C]** The badge's "View store photo" opens the same `VendorLocationDialog`, so the AC31 counts
  apply. `StorePhotoDialog` no longer exists.

### Portal: print card preview
- **AC36 [C]** With an issued vendor previewed, `id-card-preview-actions` shows "Store photo"
  (`id-card-location`, icon `storefront`) next to "Print ID Card". It opens `VendorLocationDialog` for
  that vendor.
- **AC37 [C]** On the empty card, "Store photo" is disabled with "Issue the ID first". The Add Vendor
  preview (no `onPrint`) has no "Store photo" button.

### Web check (portal on web, local emulators, synthetic data)
- **AC38 [W]** Add Vendor: the address can be typed, there is no map icon, and the issued vendor shows
  no pin ("No location yet · set with CI Location" in its row editor).
- **AC39 [W]** Row editor:
  - the address cannot be edited;
  - the pin icon opens a dialog about 1100 px wide (at a 1440 px window) with the map and the photo side
    by side, both clearly visible;
  - at about 700 px the panes stack.
- **AC40 [W]** With the dialog open, a synthetic `setVerifiedLocation` call (a pin about 300 m away and
  a new photo) moves the marker, updates the details and shows the new photo within a few seconds,
  without a reload.
- **AC41 [W]** After the dialog closes:
  - the network panel shows the Firestore `Listen` channel for that document closed;
  - a second CI save causes no dialog render and no `getVendorLocationPhoto` call.
- **AC42 [W]** "Store photo" next to "Print ID Card" opens the same dialog, and printing still works.
- **AC43 [W]** In the row editor, saving another field succeeds and keeps "Verified on site". No
  request goes to nominatim.openstreetmap.org during the whole check (network panel).

### Quality gates and scope
- **AC44** These pass:
  - portal: `npx tsc --noEmit`, `npx expo lint` and `npx jest`;
  - backend: `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator`.
- **AC45** This feature's diff touches none of these:
  - `citypass-portal/src/screens/sweepers/**`;
  - `citypass-portal/src/app/(app)/sweepers/**`;
  - `citypass-backend/functions/src/sweepers/**`;
  - any file under `citypass/` (Q1).
- **AC46** No new dependency in any `package.json`, and no change to `firestore.rules` or
  `storage.rules`.

## Test plan
- **Backend unit (Vitest):**
  - `test/unit/update-vendor.test.ts` (AC1–AC4).
  - `test/unit/validation.test.ts` (AC5).
  - `test/unit/import-vendors.test.ts` (AC7).
  - `test/unit/business-location.test.ts`, rewritten to expect the lock and the issue refusal.
- **Backend emulator:**
  - `ci-location.test.ts` (AC8–AC10; pins seeded with the Admin SDK).
  - `callables.test.ts` (AC6, AC7, AC11).
  - `rules.test.ts` (AC12, `onSnapshot` with `assertSucceeds` / `assertFails`).
- **Portal Jest** (fakes only, no network):
  - Services and utils:
    - `services/__tests__/vendors.firebase.test.ts` (AC13–AC14);
    - `utils/__tests__/validation.test.ts` and `hooks/__tests__/use-vendor-form.test.ts` (AC16);
    - `utils/__tests__/business-location.test.ts`, with the geocoding cases removed;
    - `utils/__tests__/location-source.test.ts`, with the `pinChanged` cases removed.
  - Hook: `hooks/__tests__/use-vendor-live-location.test.tsx` (AC29 cache patch, AC32).
  - Components in `VendorRegistration/__tests__/`:
    - `BusinessLocationField.test.tsx`, rewritten (AC17, AC19–AC20);
    - `VendorLocationDialog.test.tsx` (AC25–AC31, AC33);
    - `StorePhotoView.test.tsx` (AC34);
    - `LocationSourceBadge.test.tsx`, updated (AC22, AC23, AC35);
    - `VendorEditPanel.location-lock.test.tsx` (AC19–AC22);
    - `IdCardPreviewPanel.test.tsx` (AC37);
    - `VendorRegistrationScreen.test.tsx` (AC36, screen unmount for AC31).
  - The Leaflet module is replaced through the existing `loadLocationMap` mock.
- **Web:** AC24 and AC38–AC43. Screenshots and the synthetic CI-save script go in
  `docs/features/ci-location-live-view/`, using emulator endpoints only.

## Expected changed files

### Backend (`citypass-backend/`)
- `functions/src/vendors/update-vendor.ts`
- `functions/src/vendors/issue-vendor.ts`
- `functions/src/vendors/import-vendors.ts` (doc comment only)
- `functions/src/lib/validation.ts`
- `functions/test/unit/update-vendor.test.ts`
- `functions/test/unit/validation.test.ts`
- `functions/test/unit/import-vendors.test.ts`
- `functions/test/unit/business-location.test.ts`
- `functions/test/emulator/ci-location.test.ts`
- `functions/test/emulator/callables.test.ts`
- `functions/test/emulator/rules.test.ts`

### Portal (`citypass-portal/`)
- **Services, hooks, utils and fakes:**
  - `src/services/vendors.ts`
  - `src/services/vendors.firebase.ts`
  - `src/services/firebase/vendor-backend.ts`
  - `src/services/firebase/dto.ts`
  - `src/services/__tests__/vendors.firebase.test.ts`
  - `src/services/__tests__/firebase-config.test.ts` (only if its fixture type changes)
  - `src/hooks/use-vendors.ts`
  - `src/hooks/use-vendor-form.ts`
  - `src/hooks/__tests__/use-vendor-form.test.ts`
  - `src/hooks/__tests__/use-vendor-live-location.test.tsx` (new)
  - `src/utils/validation.ts` and `src/utils/__tests__/validation.test.ts`
  - `src/utils/location-source.ts` and `src/utils/__tests__/location-source.test.ts`
  - `src/utils/business-location.ts` and `src/utils/__tests__/business-location.test.ts`
  - `jest/fakes/vendors.ts`
- **Screens and components** (all paths below are under
  `src/screens/vendors/VendorRegistration/`):
  - `VendorRegistrationScreen.tsx`
  - `VendorFormFields/VendorFormFields.tsx` and `VendorFormFields/index.ts`
  - `VendorEditPanel/VendorEditPanel.tsx`
  - `IdCardPreviewPanel/IdCardPreviewPanel.tsx` and `IdCardPreviewPanel/card-side-fields.ts`
  - `LocationSourceBadge/LocationSourceBadge.tsx`, `LocationSourceBadge/index.ts` and
    `LocationSourceBadge/styles.ts`
  - `LocationSourceBadge/StorePhotoDialog.tsx` (deleted)
  - In `LocationPicker/`:
    - `LocationPickerDialog.tsx` (deleted)
    - `index.ts`, `styles.ts` and `types.ts`
    - `LeafletLocationMap.web.tsx`
    - `LocationMap.tsx` and `LocationMap.web.tsx` (props type only)
  - `VendorLocationDialog/{VendorLocationDialog.tsx,LocationDetails.tsx,StorePhotoView.tsx,styles.ts,index.ts}`
    (new)
- **Component tests** (in `src/screens/vendors/VendorRegistration/__tests__/`):
  - `BusinessLocationField.test.tsx`
  - `VendorLocationDialog.test.tsx` (new)
  - `StorePhotoView.test.tsx` (new)
  - `VendorEditPanel.location-lock.test.tsx` (new)
  - `LocationSourceBadge.test.tsx`
  - `IdCardPreviewPanel.test.tsx`
  - `VendorRegistrationScreen.test.tsx`
  - `card-side-fields.test.ts`
- **Docs:** `docs/features/ci-location-live-view/feature-plan.md` (this file), plus the QA report,
  script and screenshots added later.

### Not changed (scope guard)
- `citypass/**` (inspector app; Q1)
- `citypass-backend/firestore.rules` and `citypass-backend/storage.rules`
- `src/screens/sweepers/**`, including `RouteMap/leaflet-chunk.web.ts` and `RouteMap/map-style`
- `src/screens/vendors/VendorRegistration/LocationPicker/load-location-map.ts`
- `src/screens/vendors/VendorRegistration/AddVendorDialog/**` and `RegistrationForm/**` (their source
  is unchanged; Add Vendor changes only through `VendorFormFields`)
- `citypass-backend/functions/src/vendors/set-verified-location.ts`, `get-vendor-location*.ts`

## Addendum B: live editor until verified, and address lookup on CI save (2026-12-15)

**Request (verbatim):** "Please when editing is opened, please make utilize the real time listening for GSP if not yet verified on site. Please also update the Business Address the moment saving location. in the backend API search the location name based on the lat long coordinates and update the Business Address field."

**Behaviour**
1. **Live row editor.**
   - While the vendor row editor (`VendorEditPanel`) is open for a vendor with no on-site verification, it listens to that vendor's document in real time. It reuses `VendorService.watchLocation` / `useVendorLiveLocation`.
   - When an inspector saves a CI location, the editor updates in place with no reload:
     - the locked Business Address field shows the new address
     - the pin helper shows the new coordinates
     - the badge changes to "Verified on site" with "View store photo"
     - the "Store photo" button in the print preview becomes available
   - The officer's other unsaved edits in the form are kept.
   - Once the vendor is verified on site, the editor stops listening, because there is nothing left to wait for. The location dialog keeps its own listener while it is open.
   - Unsubscribe when the editor closes, unmounts or switches to another vendor.
   - Only one listener per vendor: the editor and the dialog may share one subscription, or the editor's may be paused while the dialog is open. Either way it must be tested.
2. **Address lookup on CI save (backend).**
   - `setVerifiedLocation` reverse-geocodes the saved lat/lng to a readable place name and writes it to `businessAddress` in the same save.
   - Use OpenStreetMap Nominatim `reverse` (`format=jsonv2`, `zoom=18`, `addressdetails=1`, `accept-language=en`).
   - Identify the app with a generic `User-Agent` of `CityPass/1.0 (+https://cebu.citypass.ph)`. Send no personal data; only the coordinates go out.
   - Time out after 4 s. Run the lookup **before** the transaction and never inside it.
   - Build a short address in the same style the old portal helper used: house number and road, then neighbourhood or suburb or village, then city. Trim it to the 200-character limit.
   - If the lookup fails, times out or returns nothing usable, the location still saves and the existing `businessAddress` stays unchanged. Log a warning without the coordinates.
   - Record `locationVerification.addressSource: "lookup" | "kept"` and append the previous address to the location history entry.
   - The geocoder is injected or configurable. Unit and emulator tests use a fake and **never** reach the network. In the emulator the real lookup is off by default, controlled by a config or env flag.
   - Nominatim's usage policy allows at most 1 request per second. CI saves are human-paced; note this as a risk and add no queue.
3. **App.** No change is required. After saving, the CI Location success state may show the returned address if `setVerifiedLocation` returns it; this is optional. Do it only if it's a trivial change to the response DTO and screen, and keep the existing tests passing.

**Acceptance criteria**
- **B1 [C]** With the editor open on an unverified vendor, a fake CI save (through `__setLocation`) updates the address field, the pin helper and the badge with no reload. An unsaved edit to another field such as Contact Number is kept.
- **B2 [C]** The editor's listener starts only for unverified vendors. It stops once the vendor is verified, and on close, unmount and vendor switch. Checked with `__activeWatches`.
- **B3 [C]** No more than one listener is active per vendor while both the editor and the dialog are open (or the documented sharing rule holds).
- **B4 [U]** The address-formatting helper gives the expected short address from sample Nominatim responses (full, partial, empty) and trims it to 200 characters.
- **B5 [U/E]** `setVerifiedLocation` with a fake geocoder that returns an address writes `businessAddress`, `addressSource:"lookup"`, and the history entry with the previous address.
- **B6 [U/E]** If the geocoder fails, times out or returns nothing, the location still saves, the address is unchanged and `addressSource` is `"kept"`.
- **B7 [U]** The real geocoder sends the documented URL, parameters and `User-Agent`, honours the 4 s timeout, and isn't called inside the transaction. Tested with a mocked `fetch`.
- **B8 [Q]** The portal passes jest, `tsc` and lint. The backend passes `npm test`, lint, build and `test:emulator`. No test reaches the network.
- **B9 [W]** On the web, with the editor open on an unverified synthetic vendor, calling `setVerifiedLocation` on the emulator (with the geocoder faked or off) updates the editor live.
