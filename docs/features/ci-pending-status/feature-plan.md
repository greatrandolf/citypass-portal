# Feature plan: CI pending status ("Pending CI" until the location is verified on site)

## Request
The user's message (verbatim):

> "Please when scanning please show the registered ID but below color yellow warning box with message
> that location is pending for credit investigation. Card status is also pending not yet active.
> "Active" means location is already verified on site."

A vendor is **Active** only after an inspector has verified the vendor's location on site with the
CI Location tab. In practice this means `vendors/{id}.locationVerification` is set (see the rule in
D1). Until then, a vendor that would show as Active is shown as **Pending CI**, in the inspector app
(Scanner result and the Results tab) and in the portal. This is a display change only. The stored
`status` and every validity, printing, expiry and deactivation rule stay the same. The public QR
pass page (`getPublicPass` and the public page) does not change.

Builds on `ci-location-verification` (with Addendum A) and `ci-location-live-view` (with Addendum
B). Both are uncommitted. Addendum B is being built right now (see "Overlap with work in
progress").

## Decisions (orchestrator-given, and defaults chosen here)
- **D1. One "verified" rule, the same everywhere.** A vendor is location-verified when it has a
  parseable pin **and** a well-formed on-site verification. This is exactly the existing "on-site"
  source:
  - backend: `toCiLocationDto(...).source === "on-site"` (`lib/ci-location.ts:188-200`);
  - portal: `locationSource(vendor) === 'on-site'` (`src/utils/location-source.ts:11-14`).

  `setVerifiedLocation` always writes both the pin and the verification, and the portal can no
  longer change the pin. So in practice the rule means "`locationVerification` is non-null". Reusing
  the existing source rule means "Verified on site" and "Active" can never disagree.
- **D2. Pending CI** = the vendor is not deactivated (`status !== 'revoked'`) **and** is not
  location-verified (D1).
  - The single-status chips show it only where they would otherwise say Active (`valid` in the app,
    `active` expiry status in the portal).
  - Chip priority in the portal: Deactivated > No expiry > Expired > Expiring Soon > **Pending CI** >
    Active.
  - In the app: every non-`valid` status keeps its current chip and banner.
- **D3. Backend.**
  - `verifyPass` adds `locationVerified: boolean` whenever the response has a `vendor` (any status
    that returns a vendor). It is absent when there is no vendor.
  - The change is additive: existing keys and the scanner-safe `PassVendorSummary` do not change. No
    coordinates, names or paths are added. Older app builds ignore the key.
  - **`lookupPass` is unchanged**, because the inspector app no longer calls it (`grep lookupPass
    citypass/src` finds nothing).
  - The `scans/{id}` audit doc gets no new field.
- **D4. Results tab (scan history).** The history is the app's in-memory list of `ScanResult`s
  (`use-scan-history.tsx`), and its row chip comes from `statusContent(result).label`, which would
  otherwise say "Active Pass". So the flag goes on `ScanResult` (client side, from the `verifyPass`
  response), and the history row shows "Pending CI" too. **No server change is needed for history.**
  The flag is a snapshot from scan time and is not refreshed.
- **D5. Older backend, newer app.** If `locationVerified` is absent, the app treats the vendor as
  before: "Active Pass" and no warning. Only an explicit `false` means pending. The backend is
  deployed first (see the step order).
- **D6. App result screen, top to bottom:**
  1. `StatusBanner`: unchanged ("Valid & Registered ID", success);
  2. the off-site banner, unchanged;
  3. `VendorCard`, with the pill "Pending CI" in warning colours;
  4. **the yellow warning box, directly under `VendorCard` and above `CardChecks`;**
  5. `CardChecks`, `ResultActions` and so on, unchanged.

  The box is the existing `Banner` with a **new `warning` variant**. The app's `Banner` has only
  success, error and info. It uses `warningContainer`, `onWarningContainer` and a `warning` border,
  and a new `warning` icon (SF `exclamationmark.triangle`, Material `warning`). It has `testID
  pending-ci-banner` and no title. The message is exactly: "Location pending credit investigation.
  An inspector must verify this vendor's location on site with CI Location."
- **D7. Off-site and "location not checked" for a pending vendor:**
  - **Off-site (a pin set in the portal before live-view):** the server still runs the 300 m check
    and logs the report. The red off-site banner shows as today **and** the yellow pending box shows
    under the card. Both are facts the inspector needs.
  - **Location not checked (info banner `area-not-checked`):**
    - **Hidden** when the vendor is pending. Without a verified location there is no trusted
      designated area, and the yellow box already says so. This avoids three stacked banners and
      the misleading "check that the vendor is within 300 m" hint for vendors that have no pin.
    - Unchanged for verified vendors and for expired vendors.
- **D8. Status chip tone in the app.** `StatusContent` gains `labelTone: StatusTone`, which equals
  `tone` except for pending (`warning`). The `VendorCard` pill and the `HistoryRow` label use
  `labelTone`. The icon, the banner, the photo border and the expiry row keep `tone` (success).
- **D9. Portal places:**
  - **ID card preview chip** (`card-status`, `add-preview-status`): "Pending CI" (warning) or
    "Active" (success).
    - The **Add Vendor** preview shows "Pending CI" for a valid expiry. Every newly issued vendor
      starts with no pin (live-view D1), so this is what the vendor will be.
  - **Pass view** (`/vendors/[id]`) "Status" badge: same rule.
  - **Queue rows:** they show no "Active" today. They gain a small "Pending CI" text marker in the
    name block (`pending-ci-label-<id>`, `Typography.labelMd`, `theme.warning`, like the
    "Deactivated" marker) for every pending vendor, including expiring and expired ones. This makes
    the marker agree with the filter (D10).
  - **Row editor:** `LocationSourceBadge` adds a "Pending CI" warning badge
    (`edit-location-source-pending`) in its badge row when the source is not on-site. Today the "no
    pin" case renders nothing, so it would render just this badge. A verified vendor keeps "Verified
    on site".
  - **Inspection report detail:** the "Active pass" badge becomes "Pending CI" for an active,
    unverified vendor.
    - Additive backend field: `ReportVendorDto.locationVerified`, in `toReportVendor`.
    - If the field is absent (older backend), the badge says "Active pass".
  - **Printed ID card: unchanged.** `id-card-html.ts`, `IdCard` and `IdCardBack` never print
    "Active" or any status, only "Valid Until".
- **D10. Status filter** (the queue's "Vendor" header, `vendor-status-filter.ts`). There are now
  four options, which split the list into non-overlapping groups:
  - **All Vendors**
  - **Active Vendors:** not deactivated and verified (changed meaning)
  - **Pending CI Vendors:** new; not deactivated and not verified
  - **Deactivated Vendors**

  Keeping "Active Vendors" as "not deactivated" would list Pending CI vendors under "Active", which
  contradicts the user's definition. The print and export selection still follows the visible filter
  exactly as before (`selectedForPrint` is unchanged; only `matchesStatus` changes). Deactivated
  vendors are still never printed. There are no status counts anywhere in the vendor portal, so
  nothing else changes.
- **D11. Live.** The chips read the cached vendor list. `patchCachedVendorLocation`
  (`use-vendors.ts:101-119`) already writes `locationVerification` into the list and detail caches
  on every snapshot from `useVendorLiveLocation`. That covers both the location dialog and the
  Addendum B editor listener. The queue marker, the preview chip and the editor badge therefore flip
  from Pending CI to Active as soon as one of those listeners sees the CI save. **No new listener is
  added.**
  - When no listener is open, the list updates on its next refetch, as today.
  - The pass view and the report detail are not live.

## Open questions (answered with a default; the user can overrule them)
- **Q1. "Active Vendors" filter meaning (D10).** Default: verified only. The alternative is to keep
  "not deactivated" and add "Pending CI" as a subset. Either way, printing follows the visible
  filter.
- **Q2. Expiring Soon vs. Pending CI.** Default: the chip keeps "Expiring Soon" (and "Expired"),
  because expiry is more urgent. The queue marker still says "Pending CI".
- **Q3. Hide "location not checked" for a pending vendor (D7).** Default: hide it.
- **Q4. Report detail badge (D9).** Default: included, because it is the only other place that
  says "Active". It can be dropped without affecting anything else.
- **Q5. App Results history is a scan-time snapshot (D4).** A vendor verified after the scan still
  shows "Pending CI" on that old row until a new scan. Default: accept this.

## Architecture notes

### Backend (`citypass-backend/functions/src/`)
- New file `lib/location-status.ts`. It is kept separate so that `lib/ci-location.ts`, which
  Addendum B is editing, is only imported and not edited.
  - It provides `isLocationVerified(doc: Pick<VendorDoc, "businessLocation" |
    "locationVerification">): boolean`, which returns `latLngOf(normalizePin(doc.businessLocation))
    !== null && isVerification(doc.locationVerification)`.
  - If `latLngOf` or `normalizePin` are not exported, the developer imports what *is* exported
    (`parseBusinessLocation`) and says so in the commit. `lib/ci-location.ts` must not be edited.
- `lib/types.ts`:
  - `VerifyPassDto.locationVerified?: boolean`, with a doc comment ("D1; only with `vendor`").
  - `ReportVendorDto.locationVerified: boolean`.
  - `LookupPassDto` inherits the optional key; `lookupPass` never sets it.
- `vendors/verify-pass.ts`:
  - Extract the response assembly into a pure, exported `toVerifyPassDto(decision, { now, scanId,
    printedId, offSite })`. The callable calls it, so the behaviour is unchanged apart from the new
    key.
  - The new key is set: `if (decision.vendor) result.locationVerified =
    isLocationVerified(decision.vendor)`.
  - `decidePass`, the `scans` write and `offSiteFinding` are untouched.
- `scans/report-store.ts`: `toReportVendor` adds `locationVerified:
  isLocationVerified(doc)`.

### Inspector app (`citypass/`)
- `services/firebase/dto.ts`: `VerifyPassDto.locationVerified?: boolean`.
- `services/scans.ts`: `ScanResult.locationVerified?: boolean`, documented as "false = the vendor's
  location is not verified on site yet (Pending CI); absent = unknown (an older backend), shown as
  before".
- `services/scans.firebase.ts` `toScanResult`: `if (typeof dto.locationVerified === 'boolean')
  result.locationVerified = dto.locationVerified`.
- `utils/scan-status.ts`:
  - `PENDING_CI_LABEL = 'Pending CI'`.
  - `PENDING_CI_TEXT`, with the message in D6.
  - `isPendingCi(result: Pick<ScanResult, 'status' | 'locationVerified'>) = result.status ===
    'valid' && result.locationVerified === false`.
  - `statusContent` accepts `locationVerified` in its `Pick`, and every case returns `labelTone`.
  - `valid`: `label = isPendingCi ? 'Pending CI' : 'Active Pass'`, and `labelTone = isPendingCi ?
    'warning' : 'success'`. The title and text are unchanged.
- `screens/scanner/ScanResult/VendorCard/VendorCard.tsx`:
  - The pill colours come from `toneColors(content.labelTone)`.
  - The `result` prop's `Pick` adds `locationVerified`.
- `screens/scanner/ScanResult/ScanResultScreen.tsx`:
  - After `<VendorCard …/>` and before `CardChecks`, render `{isPendingCi(result) ? <Banner
    variant="warning" message={PENDING_CI_TEXT} testID="pending-ci-banner" /> : null}`.
  - The `area-not-checked` condition adds `&& !isPendingCi(result)`.
- `screens/scanner/ScanHistory/HistoryRow/HistoryRow.tsx`: the label colour is
  `toneColors(content.labelTone).accent`. The icon tile keeps `tone`.
- `packages/ui/src/Banner/Banner.tsx`: `BannerVariant` adds `'warning'` (tonal colours as in D6;
  polite live region; no `alert` role).
- `packages/ui/src/Icon/icons.ts`: `warning: { ios: 'exclamationmark.triangle', material:
  'warning' }`. The `satisfies` check against `SFSymbol` and `AndroidSymbol` proves that both names
  exist (`tsc`).
- `jest/fakes/scans.ts`: `__setLocationVerified(vendorId, value: boolean | undefined)`. When it is
  set, `save()` adds `locationVerified` for results with that vendor. The default is unset, so every
  existing test keeps its "Active Pass" output.

### Portal (`citypass-portal/`)
- New `src/utils/vendor-display-status.ts` (pure):
  - `isLocationVerified(v) = locationSource(v) === 'on-site'`.
  - `isPendingCi(v: Pick<Vendor, 'status' | 'businessLocation' | 'locationVerification'>) =
    v.status !== 'revoked' && !isLocationVerified(v)`.
  - `type CardStatus = ExpiryStatus | 'pending-ci'`.
  - `cardStatus(expiry: ExpiryStatus | null, verified: boolean): CardStatus | null`. It returns
    `'pending-ci'` only when `expiry === 'active' && !verified`; otherwise it returns `expiry`.
  - `CARD_STATUS_LABEL: Record<CardStatus, string>` = `{ ...EXPIRY_STATUS_LABEL, 'pending-ci':
    'Pending CI' }`. `EXPIRY_STATUS_LABEL` itself is unchanged.
- `IdCardPreviewPanel`:
  - The `status` prop type becomes `CardStatus | null`.
  - `STATUS_VARIANT` gains `'pending-ci': 'warning'`.
  - It uses `CARD_STATUS_LABEL`.
  - The Deactivated and No-expiry branches are unchanged.
- `VendorRegistrationScreen`: `status = cardStatus(getExpiryStatus(...), previewVendor ?
  isLocationVerified(previewVendor) : false)`.
- `AddVendorDialog`: `status={cardStatus(getExpiryStatus(form.values.expiryDate, new Date()),
  false)}`.
- `VendorPassScreen`: `cardStatus(status, isLocationVerified(vendor))`, plus the same
  variant/label maps.
- `BatchQueueRow`:
  - Exports `PENDING_CI_LABEL = 'Pending CI'`.
  - Renders `pending-ci-label-${vendor.id}` in the name block when `isPendingCi(vendor)`.
  - Deactivated rows never show it.
  - The row is `memo`ized, and a cache patch produces a new `vendor` object, so the row re-renders.
- `utils/vendor-status-filter.ts`:
  - `VendorStatusFilter = 'all' | 'active' | 'pending-ci' | 'deactivated'`, with that menu order.
  - Label: "Pending CI Vendors".
  - `matchesStatus`'s parameter becomes `Pick<Vendor, 'status' | 'businessLocation' |
    'locationVerification'>` (all optional, to keep the tolerant signature). The rules are as in
    D10.
- `BatchQueue.noMatchText`: the `'pending-ci'` state reads "No pending CI vendors." (and its
  association and search variants).
- `VendorStatusMenu`: the `accessibilityHint` becomes "Choose All, Active, Pending CI or
  Deactivated vendors". There is no structural change; the menu already maps
  `VENDOR_STATUS_FILTERS`.
- `LocationSourceBadge`:
  - The `vendor` `Pick` adds `status`.
  - When `isPendingCi(vendor)`, the badge row renders `Badge` "Pending CI" (variant `warning`,
    `style={styles.badgeInRow}`, testID `${testID}-pending`).
  - For `source === 'none'`, it renders only that row, instead of `null`.
  - The D9 layout rules (a row, centred, wrapping) still apply.
- Reports:
  - `services/reports.ts`: `ReportVendor.locationVerified?: boolean`.
  - The matching DTO in `services/firebase/dto.ts`.
  - `ReportDetailScreen` badge:
    - `vendor.status === 'revoked'`: "Revoked pass" (error);
    - `locationVerified === false`: "Pending CI" (warning);
    - otherwise: "Active pass" (success).
- No change to `services/vendors.ts`, `vendors.firebase.ts`, `use-vendors.ts`, `VendorEditPanel`,
  `VendorLocationDialog`, `id-card-html.ts`, `IdCard` or `IdCardBack`.

## Overlap with work in progress (Addendum B of live-view)
- **Not edited by this feature** (Addendum B owns them):
  - portal `VendorEditPanel.tsx` and `hooks/use-vendors.ts`;
  - backend `vendors/set-verified-location.ts` and `lib/ci-location.ts`.

  This feature only *reads* `patchCachedVendorLocation`'s result and imports `isVerification` and
  the pin helpers.
- **Shared files** (edit after B lands, or rebase carefully):
  - backend `lib/types.ts`: B may touch the verification or DTO types; this feature adds two
    optional or boolean keys.
  - portal `LocationSourceBadge.tsx`: B's live editor drives it.
  - portal `jest/fakes/vendors.ts`: only used, not changed, unless fixtures need a verified vendor
    (see risks).
- **Dependency:** AC29 (the live flip in the editor) needs Addendum B's editor listener. If B is not
  merged when this feature is built, AC29 is reported as BLOCKED (not PASS). AC28 (the dialog
  listener) covers the live path on its own.
- **Order:** implement this feature **after** Addendum B is committed, or at least after its
  `use-vendors.ts` and `types.ts` changes, to avoid conflicting edits.

## Affected areas
- **Screens:**
  - app: `ScanResultScreen` and `ScanHistory` (via `HistoryRow`);
  - portal: `VendorRegistrationScreen`, `AddVendorDialog`, `VendorPassScreen` and
    `ReportDetailScreen`.
- **Components:**
  - app: `VendorCard`, `HistoryRow`, and `Banner` (new variant);
  - portal: `IdCardPreviewPanel`, `BatchQueueRow`, `BatchQueue` (no-match text),
    `VendorStatusMenu` (hint) and `LocationSourceBadge`.
- **Hooks, services and types:**
  - app: `scans.ts`, `scans.firebase.ts`, `firebase/dto.ts`, `utils/scan-status.ts` and the fake;
  - portal: `utils/vendor-display-status.ts` (new), `utils/vendor-status-filter.ts`,
    `services/reports.ts` and `services/firebase/dto.ts`.
- **Navigation:** none.
- **APIs:**
  - `verifyPass` gets an additive `locationVerified`;
  - `getScanReport` (and the summary list, through `toReportVendor`) gets an additive
    `vendor.locationVerified`.
  - `lookupPass`, `getPublicPass` and the rules are unchanged.

## Dependencies and risks
- **Packages:** none new.
- **Native / dev build needed:** no.
  - The new icon is an SF Symbol / Material Symbol name resolved by the existing `expo-symbols`
    setup. It is checked by `tsc` against the installed `sf-symbols-typescript` and `AndroidSymbol`
    types.
  - No other Expo or React Native API is used.
  - I had no docs-fetch tool in this session. If the developer touches any other Expo API, they
    must check it against https://docs.expo.dev/versions/v58.0.0/, as `AGENTS.md` requires.
- **Risks:**
  - **Almost every vendor becomes "Pending CI" at once.** All existing vendors without a CI visit,
    including those with old portal pins, are now pending. This is the intended product change, but
    officers will see it immediately, so it should be called out in the release notes.
  - **Filter meaning change (Q1).** An officer who batch-prints with "Active Vendors" selected now
    prints only verified vendors. Mitigation: the "Pending CI Vendors" and "All Vendors" options,
    and the release note.
  - **Existing portal tests that assert "Active" for fake vendors without a verification:**
    - `VendorRegistrationScreen.test.tsx:595,1759,1786`;
    - `VendorDeactivate.test.tsx:96`;
    - `IdCardPreviewPanel.test.tsx:106,458`;
    - `VendorStatusFilter.test.tsx:83,85`, which assert `matchesStatus({status:'active'},'active')`
      and `matchesStatus({}, 'active')` and must now pass a verified vendor;
    - the report detail tests.

    Fix them by giving the fixture vendor an on-site verification and a pin where "Active" is
    meant, or by expecting "Pending CI". Do not weaken the assertions.
  - **App history is a snapshot (Q5).**
  - **Older app builds** ignore the new key. **Older portal builds** ignore the new report key.
    Both keep their old "Active" text until they are updated (accepted).
  - **Offline / slow network:** no new requests. The app flag arrives with the existing
    `verifyPass` response.
  - **Privacy:** the only new data is one boolean per scan or report. No coordinates, verifier name
    or photo path are added to `verifyPass` or report payloads (AC4).
  - **Performance:** `isPendingCi` is O(1) per row. `locationSource` parses the pin string once per
    row render, and rows are memoized. This is negligible for the queue sizes in use.
  - **Scope checks:** these trees are untracked in git, so `git diff --stat` cannot prove scope. The
    reviewer checks the developer's change list against "Expected changed files" and runs `find …
    -newer docs/features/ci-pending-status/feature-plan.md` (excluding `node_modules`, `lib`, `dist`
    and `.expo`).

## Implementation steps
Each step is one reviewable commit. The backend comes first (D5).

1. **Backend helper.** Add `lib/location-status.ts` with `isLocationVerified`, plus
   `test/unit/location-status.test.ts` (AC1).
2. **Backend `verifyPass`.**
   - Extract `toVerifyPassDto` and add `locationVerified`.
   - Add the `VerifyPassDto` type key.
   - Unit tests in `test/unit/scanner.test.ts`, or a new `test/unit/verify-pass-dto.test.ts`
     (AC2, AC4).
3. **Backend reports.** `ReportVendorDto.locationVerified` and `toReportVendor`, with unit tests in
   `test/unit/scan-reports.test.ts` (AC5).
4. **Backend emulator tests.**
   - `test/emulator/ci-location.test.ts`: `verifyPass` before and after `setVerifiedLocation`, using
     a fake or disabled geocoder as Addendum B sets up; plus the portal-pin off-site case (AC3).
   - `test/emulator/scan-reports.test.ts`: the report vendor flag (AC5).
   - Run `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator`.
5. **App service layer.**
   - The DTO key, the `ScanResult` key and the `toScanResult` mapping.
   - The fake's `__setLocationVerified`.
   - `scans.firebase.test.ts` (AC7).
6. **App status texts.** `PENDING_CI_*`, `isPendingCi`, and `labelTone` in `statusContent`, with
   tests in `scan-status.test.ts` (AC8, AC9).
7. **App Banner `warning` variant and icon.** Tests in `packages/ui/src/__tests__/primitives.test.tsx`
   (AC16).
8. **App result screen and history.**
   - `VendorCard` pill tone, the pending box placement, the `area-not-checked` rule, and the
     `HistoryRow` label tone.
   - Tests in `ScanResultScreen.test.tsx` and `ScanHistoryScreen.test.tsx` (AC10–AC15, AC17).
9. **Portal display helper.** `utils/vendor-display-status.ts` and its test (AC18).
10. **Portal chips.** `IdCardPreviewPanel`, `VendorRegistrationScreen`, `AddVendorDialog` and
    `VendorPassScreen`. Update the existing "Active" assertions as described in the risks (AC21,
    AC22, AC26, AC30).
11. **Portal queue marker and filter.**
    - `BatchQueueRow` marker.
    - `vendor-status-filter.ts`.
    - `noMatchText` and the menu hint.
    - Tests: `VendorStatusFilter.test.tsx`, `BatchQueue` / `VendorRegistrationScreen` tests, and the
      `vendor-search` test (AC19, AC20, AC23, AC24).
12. **Portal row editor badge.** `LocationSourceBadge` "Pending CI", with
    `LocationSourceBadge.test.tsx` (AC25).
13. **Portal reports.** The `ReportVendor` type and DTO, and the `ReportDetailScreen` badge, with
    its test (AC27).
14. **Portal live tests.** The dialog case (AC28) and, once Addendum B is in, the editor case (AC29),
    in `VendorRegistrationScreen.test.tsx` or a new `PendingCiLive.test.tsx`. A print-HTML check
    covers AC31.
15. **Checks.**
    - Run all quality gates (AC35).
    - Web check AC32–AC33 against the local emulators with synthetic data.
    - Manual Android check AC34.

## Acceptance criteria
Test levels:
- **[U]** unit test: backend Vitest, or app/portal Jest for pure code.
- **[C]** component test: RNTL with the in-memory fakes.
- **[E]** backend emulator test: `npm run test:emulator`, a `demo-` project, synthetic vendors.
- **[W]** web check: the portal dev server with `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` against
  `npm run serve`, using synthetic data only.
- **[M]** manual check on an Android phone (dev build) against the local emulators, with synthetic
  vendors.

### Backend
- **AC1 [U]** `isLocationVerified(doc)` returns:
  - `true` for pin `"10.293400,123.901200"` with a well-formed on-site verification (Timestamp
    `at`);
  - `false` when `locationVerification` is absent, `null`, or malformed (no `at`, wrong `method`,
    or non-numeric `accuracyM`);
  - `false` for a verification with no pin, or with an unparseable pin;
  - `false` for a pin with no verification (a pin set in the portal).
- **AC2 [U]** `toVerifyPassDto(...)`:
  - With a vendor, the result has `locationVerified` equal to `isLocationVerified(vendor)`, for the
    statuses `valid`, `expired`, `revoked`, `mismatch` and `id-mismatch`.
  - Without a vendor (`tampered`, `not-registered`), the result has **no** `locationVerified` key.
  - Every other key (`status`, `checkedAt`, `scanId`, `printedId`, `vendor`, `ownerStatus`,
    `fieldChecks`, `offSite`) is exactly what the pre-change code produced for the same input.
- **AC3 [E]** `verifyPass` with synthetic vendors:
  - An issued vendor with no pin returns `status: "valid"` and `locationVerified: false`.
  - After `setVerifiedLocation` on that vendor (geocoder faked or off), the same token returns
    `locationVerified: true`.
  - An expired vendor carries the flag.
  - A vendor whose pin was seeded with the Admin SDK but has no verification returns
    `locationVerified: false`. A scan 400 m away (accuracy 10 m) still returns `offSite`.
- **AC4 [U][E]**
  - The `verifyPass` response contains no `businessLocation`, no `lat`/`lng`, no `byName`, no
    `photoPath` of the store photo, and no `locationVerification` object.
  - The written `scans/{id}` doc has no `locationVerified` field.
  - `PassVendorSummary` is unchanged.
- **AC5 [U][E]**
  - `toReportVendor(doc).locationVerified === isLocationVerified(doc)`.
  - `getScanReport` for a report on an unverified vendor returns `vendor.locationVerified: false`,
    and on a verified vendor returns `true`.
- **AC6 [U]** `lookup-pass.ts` is unchanged (file check), and `get-public-pass.ts` and the
  `PublicPassDto` type are unchanged.

### Inspector app
- **AC7 [U]** `toScanResult` maps the flag:
  - `locationVerified: false` gives `result.locationVerified === false`;
  - `true` gives `true`;
  - an absent value, or a non-boolean such as `"no"`, gives no key on the result.
- **AC8 [U]** `statusContent` returns:
  - for `{status:'valid', locationVerified:false}`: `label 'Pending CI'`, `labelTone 'warning'`,
    `tone 'success'`, `title 'Valid & Registered ID'`, and the text unchanged;
  - for `valid` with `true` or with the key absent: `label 'Active Pass'` and `labelTone 'success'`;
  - for `expired`, `revoked`, `mismatch`, `tampered`, `not-registered` and `id-mismatch` with
    `locationVerified:false`: exactly the same title, text, label and tone as without the flag,
    with `labelTone === tone`.
- **AC9 [U]** `isPendingCi` is true only for `status 'valid'` with `locationVerified === false`.
- **AC10 [C]** A pending scan (the fake vendor with `__setLocationVerified(id, false)`, scanned
  with the location on and within 300 m) opens the result, which shows:
  - `status-success` with "Valid & Registered ID";
  - the `vendor-card` pill text "Pending CI", whose flattened style has
    `backgroundColor === Colors.light.warningContainer`;
  - `pending-ci-banner` with exactly "Location pending credit investigation. An inspector must
    verify this vendor's location on site with CI Location.";
  - the card checks when card details were read.

  In the rendered tree order, `pending-ci-banner` comes after `vendor-card` and before the
  `CardChecks` root and `scan-next`.
- **AC11 [C]** With `__setLocationVerified(id, true)`, and separately with the flag unset (an older
  backend), the pill reads "Active Pass" with success colours and `pending-ci-banner` is absent.
- **AC12 [C]** An expired vendor with `locationVerified:false` shows "Expired" and
  "Accreditation Expired" and no `pending-ci-banner`. With `locationChecked:false`,
  `area-not-checked` still shows.
- **AC13 [C]** For a pending vendor with an off-site result:
  - `off-site-banner` and `pending-ci-banner` both render;
  - the follow-up shows "Off-site report logged" as today.
- **AC14 [C]** For a pending vendor checked without location (`locationChecked:false`),
  `area-not-checked` is absent. For a verified vendor checked without location, `area-not-checked`
  shows with the same text as today.
- **AC15 [C]** In the Results tab, after a pending scan and a verified scan:
  - the pending `history-<scanId>` row shows "Pending CI" in `Colors.light.warning`;
  - its accessibility label contains "Pending CI";
  - the verified row shows "Active Pass" as today.
- **AC16 [C]** `Banner variant="warning"`:
  - renders `warningContainer` as its background and `warning` as its border, with the `warning`
    icon;
  - has `accessibilityLiveRegion="polite"` and no `alert` role on the message;
  - the `success`, `error` and `info` variants render exactly as before.
- **AC17 [C]** Every existing `ScanResultScreen`, `ScanHistoryScreen`, `ResultActions`,
  `ReportPhotoViewer` and `scan-status` test passes without edits, apart from adding `labelTone`
  where a test compares a whole `StatusContent` object.

### Portal
- **AC18 [U]** `vendor-display-status`:
  - `isLocationVerified` matches `locationSource(v) === 'on-site'`.
  - `isPendingCi` is false for `status 'revoked'`, whether verified or not.
  - `cardStatus` maps:
    - `('active', false)` → `'pending-ci'` and `('active', true)` → `'active'`;
    - `('expiring-soon', false)` → `'expiring-soon'`, `('expired', false)` → `'expired'` and
      `(null, false)` → `null`.
  - `CARD_STATUS_LABEL['pending-ci'] === 'Pending CI'`, and `EXPIRY_STATUS_LABEL` is unchanged
    (the existing `expiry.test.ts:57` passes).
- **AC19 [U]**
  - `VENDOR_STATUS_FILTERS` equals `['all','active','pending-ci','deactivated']`, and
    `vendorStatusLabel('pending-ci') === 'Pending CI Vendors'`.
  - `matchesStatus`:
    - `active` matches only non-revoked verified vendors;
    - `pending-ci` matches only non-revoked unverified vendors (a missing `status` counts as
      active);
    - `deactivated` matches revoked vendors whether verified or not;
    - `all` matches every vendor.
  - For any vendor, exactly one of `active`, `pending-ci` and `deactivated` matches.
- **AC20 [U]**
  - `selectedForPrint(..., 'pending-ci')` returns only the selected, non-revoked, unverified vendors
    shown by the search and association.
  - With `'all'`, the result is identical to before.
  - A revoked vendor is never returned.
- **AC21 [C]** The preview `card-status`:
  - **Active expiry, no verification:** "Pending CI" in the warning variant
    (`Colors.light.warningContainer`).
  - **Active expiry, with a pin and a verification:** "Active" (success).
  - **Expiring soon or expired, unverified:** "Expiring Soon" and "Expired".
  - **Revoked:** "Deactivated".
  - **No vendors:** "No expiry".
- **AC22 [C]** In the Add Vendor dialog, with a valid future expiry, `add-preview-status` reads
  "Pending CI". After Generate, the issued vendor's `card-status` reads "Pending CI".
- **AC23 [C]** In the queue:
  - `pending-ci-label-<id>` ("Pending CI") renders for non-revoked unverified vendors, including
    expiring and expired ones;
  - it is absent for verified vendors and for deactivated rows;
  - the "Deactivated" marker is unchanged.
- **AC24 [C]** The status menu:
  - shows four radios, in the order All, Active, Pending CI, Deactivated;
  - choosing "Pending CI Vendors" shows only the pending rows, and the header reads "Pending CI
    Vendors";
  - with no pending vendors, it shows "No pending CI vendors." and the "all statuses" reset;
  - the trigger's hint reads "Choose All, Active, Pending CI or Deactivated vendors".
- **AC25 [C]** `LocationSourceBadge`:
  - **No pin, not revoked:** only `…-row` with `…-pending` "Pending CI" (warning), and the
    `alignSelf: 'center'` badge style.
  - **Portal pin:** "Set in portal" and "Pending CI" in the same row.
  - **On-site:** "Verified on site" (and "View store photo"), with no `…-pending`.
  - The D9 checks of live-view AC23 still pass.
- **AC26 [C]** The pass view's "Status" badge reads "Pending CI" for an active unverified vendor and
  "Active" for a verified one. Expiring Soon and Expired are unchanged.
- **AC27 [C]** The report detail's QR owner badge reads:
  - "Pending CI" (warning) for `status 'active'` with `locationVerified:false`;
  - "Active pass" (success) for `true` or an absent value;
  - "Revoked pass" (error) for revoked vendors, whatever the flag.
- **AC28 [C]** Live through the location dialog:
  - **Setup:** a pending vendor previewed and its `VendorLocationDialog` open (from "Store photo").
  - **When:** the fake `__setLocation(id, { businessLocation, locationVerification: {…} })` fires.
  - **Then:** without closing the dialog, `card-status` changes from "Pending CI" to "Active" and
    `pending-ci-label-<id>` disappears. `vendorService.list` is not called again (no refetch).
- **AC29 [C]** Live through the editor (needs Addendum B's editor listener):
  - **Setup:** the row editor is open on a pending vendor, with an unsaved Contact Number edit.
  - **When:** `__setLocation` fires with a verification.
  - **Then:**
    - `edit-location-source-pending` is replaced by "Verified on site";
    - `card-status` reads "Active";
    - the queue marker is gone;
    - the Contact Number edit is kept.
  - If Addendum B is not merged, this AC is reported as BLOCKED.
- **AC30 [C][U]** Display only:
  - Printing a pending vendor from the preview calls `printCards` with that vendor, as before.
  - Deactivate and Restore are offered as before.
  - `vendors.firebase.ts`, `services/vendors.ts` and the `Vendor.status` union are unchanged (file
    check).
  - No request sends `locationVerified` or a display status to the server.
- **AC31 [U]** The printed card HTML (`id-card-html.ts` output for a pending vendor and for a
  verified vendor) is byte-identical, and contains neither "Pending" nor "Active".

### Web check (portal, local emulators, synthetic data)
- **AC32 [W]** With one synthetic unverified vendor and one verified vendor (verified through the
  `setVerifiedLocation` emulator script from live-view):
  - the queue shows "Pending CI" only on the unverified row;
  - previewing each shows "Pending CI" and "Active";
  - the "Pending CI Vendors" filter lists only the unverified vendor;
  - the pass view shows the same badges.

  Screenshots at 1440 px (light) and 390 px (dark).
- **AC33 [W]** With the location dialog open on the unverified vendor, a synthetic
  `setVerifiedLocation` call flips the preview chip to "Active" and removes the queue marker within
  a few seconds, without a reload. If Addendum B is in, the same works with the row editor open.

### Manual (Android)
- **AC34 [M]** On the phone, with the dev build against the emulators:
  1. Scan a synthetic unverified vendor's QR in the Scanner tab. The result shows "Valid &
     Registered ID", the "Pending CI" pill and the yellow box under the vendor card, and the
     Results tab row says "Pending CI".
  2. Verify the vendor in CI Location and scan again. The result shows "Active Pass" with no yellow
     box.
  3. The yellow box is readable in light and dark mode.

### Quality gates and scope
- **AC35** These pass:
  - `citypass/` and `citypass-portal/`: `npx tsc --noEmit`, `npx expo lint` and `npx jest`;
  - `citypass-backend/functions/`: `npm run build`, `npm run lint`, `npm test` and
    `npm run test:emulator`.

  No test reaches the network.
- **AC36** None of these change:
  - any street-sweepers file (`citypass-portal/src/screens/sweepers/**`,
    `citypass-portal/src/app/(app)/sweepers/**`, `citypass/src/screens/sweepers/**`,
    `citypass-backend/functions/src/sweepers/**`);
  - the public pass (`get-public-pass.ts` and the public pass page);
  - `firestore.rules` and `storage.rules`;
  - any `package.json`;
  - `lookup-pass.ts`, `id-card-html.ts`, `IdCard` and `IdCardBack`;
  - the Addendum B files listed under the overlap section (except the shared ones named there).

## Test plan
- **Backend unit (Vitest):**
  - `test/unit/location-status.test.ts` (new; AC1).
  - `test/unit/verify-pass-dto.test.ts` (new) or `scanner.test.ts` (AC2, AC4).
  - `test/unit/scan-reports.test.ts` (AC5).
- **Backend emulator:**
  - `test/emulator/ci-location.test.ts` (AC3, AC4).
  - `test/emulator/scan-reports.test.ts` (AC5).
- **App Jest:**
  - `src/services/__tests__/scans.firebase.test.ts` (AC7).
  - `src/utils/__tests__/scan-status.test.ts` (AC8, AC9).
  - `packages/ui/src/__tests__/primitives.test.tsx` (AC16).
  - `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx` (AC10–AC14).
  - `src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx` (AC15).
  - The full suite for AC17.
- **Portal Jest:**
  - `src/utils/__tests__/vendor-display-status.test.ts` (new; AC18).
  - `VendorStatusFilter.test.tsx` and the `vendor-search` tests (AC19, AC20, AC24).
  - `IdCardPreviewPanel.test.tsx` and `VendorRegistrationScreen.test.tsx` (AC21, AC22, AC23, AC28,
    AC29, AC30).
  - `VendorDeactivate.test.tsx` (fixture update).
  - `LocationSourceBadge.test.tsx` (AC25).
  - The `VendorPassScreen` test (AC26) and the `ReportDetailScreen` test (AC27).
  - An `id-card-html` test (AC31).
- **Web:** AC32–AC33, with screenshots and scripts in `docs/features/ci-pending-status/`, using
  emulator endpoints only.
- **Manual:** AC34.

## Expected changed files

### Backend (`citypass-backend/functions/`)
- `src/lib/location-status.ts` (new)
- `src/lib/types.ts` (shared with Addendum B)
- `src/vendors/verify-pass.ts`
- `src/scans/report-store.ts`
- `test/unit/location-status.test.ts` (new)
- `test/unit/verify-pass-dto.test.ts` (new), or `test/unit/scanner.test.ts`
- `test/unit/scan-reports.test.ts`
- `test/emulator/ci-location.test.ts`
- `test/emulator/scan-reports.test.ts`

### Inspector app (`citypass/`)
- `src/services/firebase/dto.ts`
- `src/services/scans.ts`
- `src/services/scans.firebase.ts`
- `src/services/__tests__/scans.firebase.test.ts`
- `src/utils/scan-status.ts`
- `src/utils/__tests__/scan-status.test.ts`
- `src/screens/scanner/ScanResult/ScanResultScreen.tsx`
- `src/screens/scanner/ScanResult/VendorCard/VendorCard.tsx`
- `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx`
- `src/screens/scanner/ScanHistory/HistoryRow/HistoryRow.tsx`
- `src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx`
- `packages/ui/src/Banner/Banner.tsx`
- `packages/ui/src/Icon/icons.ts`
- `packages/ui/src/__tests__/primitives.test.tsx`
- `jest/fakes/scans.ts`

### Portal (`citypass-portal/`)
- `src/utils/vendor-display-status.ts` (new)
- `src/utils/__tests__/vendor-display-status.test.ts` (new)
- `src/utils/vendor-status-filter.ts`
- `src/services/reports.ts`
- `src/services/firebase/dto.ts`
- In `src/screens/vendors/VendorRegistration/`:
  - `IdCardPreviewPanel/IdCardPreviewPanel.tsx`
  - `VendorRegistrationScreen.tsx`
  - `AddVendorDialog/AddVendorDialog.tsx`
  - `BatchQueue/BatchQueueRow.tsx`
  - `BatchQueue/BatchQueue.tsx` (`noMatchText` only)
  - `BatchQueue/VendorStatusMenu.tsx` (hint only)
  - `LocationSourceBadge/LocationSourceBadge.tsx` (shared with live-view/Addendum B)
- `src/screens/vendors/VendorPass/VendorPassScreen.tsx`
- `src/screens/vendors/ReportDetail/ReportDetailScreen.tsx`
- Tests:
  - In `src/screens/vendors/VendorRegistration/__tests__/`: `VendorStatusFilter.test.tsx`,
    `IdCardPreviewPanel.test.tsx`, `VendorRegistrationScreen.test.tsx`,
    `VendorDeactivate.test.tsx` and `LocationSourceBadge.test.tsx`.
  - The existing `VendorPassScreen`, `ReportDetailScreen`, `vendor-search` and `id-card-html`
    tests (wherever they live), or new ones next to those files.
- `jest/fakes/reports.ts`, only if its fixtures need `locationVerified`.
- `docs/features/ci-pending-status/feature-plan.md` (this file), plus the QA report, scripts and
  screenshots added later.

### Not changed (scope guard)
- Backend:
  - `citypass-backend/functions/src/vendors/lookup-pass.ts` and `get-public-pass.ts`;
  - `set-verified-location.ts` and `lib/ci-location.ts` (Addendum B);
  - `firestore.rules` and `storage.rules`.
- Portal:
  - `src/hooks/use-vendors.ts` and `VendorEditPanel/**` (Addendum B);
  - `VendorLocationDialog/**`;
  - `services/vendors.ts` and `vendors.firebase.ts`;
  - `src/utils/id-card-html.ts`, `src/components/IdCard*`, and `src/utils/expiry.ts`.
- All street-sweepers files in all three projects.
