# Fix report: inspector-reports-log, cycle 1

- **Date:** 2026-12-08
- **Input:** `acceptance-review.md` (cycle 1 FAIL, defects 1–9) and `ui-test-report.md` (BUG-1 to BUG-4).
- **Scope:** defects 1–9. Defect 10 is a process note (`expo export` is now run, see the gates).
- **Constraints:** no new dependencies, nothing committed or deployed, and no servers started or stopped. The shared dev server and emulators were only read from.
- **"Fails before the fix":** checked for every regression test by running it on the unfixed code. The original files were backed up to the scratchpad (`fix1-orig/`) and swapped back in where needed.

| # | Severity | Status |
|---|---|---|
| 1 | major | FIXED |
| 2 | major | FIXED |
| 3 | minor | FIXED |
| 4 | minor | FIXED |
| 5 | minor | FIXED |
| 6 | minor | FIXED |
| 7 | minor | FIXED |
| 8 | minor | FIXED |
| 9 | nit | FIXED |

---

## Defect 1 [major]: web keyboard cannot activate `role="link"` Pressables (BUG-1, AC11/AC17)

**Status:** FIXED

**Reproduced:**
- In a new web-router test (jsdom), Enter on the focused report row, "All reports", "Open vendor pass" and the "Inspection Reports" sidebar item left the URL unchanged in all 4 cases.
- In Chromium against the running dev server, the elements were `DIV role=link` with no `href`.

**Root cause:**
- react-native-web's `PressResponder` does not call `onPress` on keyup when the target has `role="link"`. It treats a link as a native interactive element and leaves activation to the browser.
- A browser only activates an `<a href>` on Enter. A `div role="link"` gets no click, so `onPress` never ran.

**Why not `Link asChild`:** `expo-router` `Link asChild` was checked (SDK 58 source and docs) and not used.
- Its Radix Slot merges `style` as `{...slot, ...child}`, which turns the Pressable/Button function styles into `{}`.
- react-native-web's Pressable spreads its own `onClick` after the props, which drops the Link's client-side `onClick`. The result would be a full page load.

**Fix:**
- Give the Pressable an `href`. react-native-web then renders a real `<a href>`.
- `onPress` calls `preventDefault()` and navigates with the router on a plain click or Enter.
- Modified clicks (Ctrl/Cmd/Shift/Alt, or a non-primary button) are left to the browser.
- The maps link is an external `<a href target="_blank" rel="noopener noreferrer">`. On web the browser opens it; on native it still uses `Linking.openURL`.

**Files changed:**
- `citypass-portal/src/utils/web-link.ts` (new): `webHref(href)`, `webExternalHref(url)`, `onLinkPress(navigate)`. These are web-only props, the same pattern as the existing `ariaCurrentPage`.
- `citypass-portal/packages/ui/src/Button/Button.tsx`: new optional `linkProps`, spread onto the Pressable. Existing callers are unaffected.
- `citypass-portal/src/screens/vendors/Reports/ReportRow/ReportRow.tsx`: the row is an anchor to `/vendors/reports/<scanId>`.
- `citypass-portal/src/screens/vendors/ReportDetail/ReportDetailScreen.tsx`: "All reports" and "Open vendor pass" are anchors. "Open in Google Maps" is an external anchor that opens a new tab.
- `citypass-portal/src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx`: the shared `SubItem` has an optional `href`, used only by "Inspection Reports". The other existing sidebar items are unchanged.

**Regression test:** `citypass-portal/src/screens/vendors/Reports/__tests__/reports-keyboard-web.router.test.tsx` (web-router project, 4 tests).
- Each test presses Enter on a focused report row, "All reports", "Open vendor pass" or the "Inspection Reports" sidebar item, and expects navigation.
- jsdom does not fire the browser's click when Enter is pressed on an `<a href>`, so the test fires that click itself.
- It also checks the maps link's `href`, `target` and `rel`.
- Before the fix: 4/4 fail. The structural checks fail, and with those removed, the navigation waits time out ("at /vendors/reports"). After the fix: 4/4 pass.

**Browser check (Chromium, running dev server, 1440 px, officer):**
- Enter on a row opens the detail, and Enter on "All reports" goes back.
- Enter on "Open vendor pass" (report C) opens `/vendors/CEB-VND-2026-0001`.
- A mouse click on a row or the sidebar item navigates without a page reload. A page marker survived.
- The map link opened exactly one new tab, and the portal stayed on the report.
- Anchors have no underline (react-native-web sets `textDecoration: none`).

**Side effects checked:**
- `Button` callers that don't pass `linkProps` are unchanged.
- The existing native tests for row press, back, the vendor pass and `Linking.openURL` (native) still pass.

**Out of scope (pre-existing):** the other sidebar items still have the same problem. These are the module items and the Registration, Pass View and sweeper sub-items. Each can opt in with the same `href` prop.

---

## Defect 2 [major]: a fixable queued report can't be acted on after a restart or re-sign-in (Verifier)

**Status:** FIXED

**Reproduced:** with an empty session history (a fresh app start) and a queued item whose photo was refused ("fixable"):
- The Results tab offered only a hint to "open" the report.
- No result screen could be opened, because the history was empty.

**Root cause:**
- "Send without photo" existed only on the result screen, which needs the session history.
- `ReportOutboxBanner` showed only a count and a "Send now" for the whole list, and `retryAll` skips fixable items.

**Fix:**
- `ReportOutboxBanner` lists every queued item with its label and state ("Not sent yet", or the photo-refused message).
- Each item has its own action: "Send without photo" for fixable items, "Send now" for the rest.
- The accessible names are "Send without photo: <label>" and "Send now: <label>". Buttons are at least 44 px tall.
- The overall "Send now" button and the count stay. The photo hint now points to "Send without photo".

**Files changed:**
- `citypass/src/screens/scanner/ScanHistory/ReportOutboxBanner/ReportOutboxBanner.tsx`
- `citypass/src/screens/scanner/ScanHistory/ReportOutboxBanner/styles.ts`

**Regression test:** `citypass/src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx`, "after a restart, each queued report is listed with its own action (Send without photo / Send now)".
- Setup: a fresh render with `history-empty` visible, one fixable item and one retry item.
- "Send without photo" sends with the note and location but no photo.
- The per-item "Send now" sends the other item. The banner then disappears and the folder is empty.
- Before the fix: fails ("Unable to find report-outbox-item-scan-1"). After the fix: passes.

**Test edits:** the existing test "a report whose photo was refused is not resent by Send now…" is renamed to "…the banner offers Send without photo". Its assertions are unchanged: the hint is read from the constant, and there is still no overall "Send now".

---

## Defect 3 [minor]: the 24 h expiry ran only on load (Verifier)

**Status:** FIXED

**Root cause:** `partitionReportOutbox` ran only in the load effect. An item that turned 24 h old while the app was running was still sent by a foreground resend or by "Send now".

**Fix:** a new `purgeExpired()` in the provider deletes expired items (files included) and shows the once-per-app-start notice. It runs:
- at the start of `retryAll`
- on AppState `active`, for any signed-in user (it then resends only for users who can scan)
- in `send()`, which refuses an expired item and deletes it

**Files changed:** `citypass/src/hooks/use-report-outbox.tsx`

**Regression tests:** `citypass/src/hooks/__tests__/use-report-outbox.test.tsx`, block "expiry while the app runs" (3 tests):
- foreground after +24 h: deleted, notice shown, not sent
- `retryAll` deletes the expired item and sends the fresh one
- a single `send` of an expired item rejects and deletes it

Before the fix: 3/3 fail (the item was sent, or the send resolved). After the fix: 3/3 pass.

---

## Defect 4 [minor]: sends continued after sign-out or unmount; no owner check; repeated sign-out (Verifier)

**Status:** FIXED

**Root cause:**
- The `retryAll` loop did not check whether the provider was still mounted or the user unchanged.
- `send()` sent any item in `itemsRef` without checking its owner.
- Every `not-authorized` result called `signOut`, even when a parallel send had already signed out.

**Fix:**
- A `uidRef` tracks the signed-in user.
- `retryAll` stops when the provider unmounts or the uid changes.
- `send` rejects when the provider is unmounted, the user is signed out, or `ownerUid ≠ uid`.
- On `not-authorized`, the app signs out only if the item's owner is still the signed-in user. `uidRef` is cleared first, so a concurrent refusal does not sign out again, and the loop stops.

**Files changed:** `citypass/src/hooks/use-report-outbox.tsx`

**Regression tests:** `citypass/src/hooks/__tests__/use-report-outbox.test.tsx`, block "send stops with the session" (4 tests):
- unmounting during a held send stops the loop, and the second item stays on disk
- `not-authorized` during "Send now" signs out once and doesn't send the other item
- two parallel `not-authorized` sends sign out once
- `send` refuses an item of another user

Before the fix: 4/4 fail for the defect reasons (checked one by one). After the fix: 4/4 pass.

---

## Defect 5 [minor]: orphaned `.jpg` files were never swept (Verifier)

**Status:** FIXED

**Root cause:**
- `ReportOutboxFiles.list()` lists only `.json` files, and `load()` deleted only items whose `.json` is invalid.
- A `.jpg` was never deleted in these cases:
  - with no `.json` (the app stopped between the photo write and the meta write)
  - next to an item that has no photo
  - after its item's `.json` was lost
- The age of the `.jpg` was never checked.

**Fix:**
- New `ReportOutboxFiles.listPhotos()` returns every `.jpg` (safe ID) with its last write time. Native uses expo-file-system `File.lastModified` (SDK 58); web and the Jest fake are in memory.
- `createReportOutbox().load(now)` deletes any photo that has no valid item with `hasPhoto`, or that is older than 24 h.

**Files changed:**
- `citypass/src/utils/report-outbox.ts`
- `citypass/src/services/report-outbox-files.ts`
- `citypass/src/services/report-outbox-files.web.ts`
- `citypass/jest/fakes/report-outbox-files.ts` (adds `listPhotos` and a `seedPhoto` helper)

**Regression tests:**
- `citypass/src/utils/__tests__/report-outbox.test.ts`, "load deletes photos without a valid item that has a photo, and photos older than 24 h". Before: fails (4 stray files left). After: passes.
- `citypass/src/services/__tests__/report-outbox-files.test.ts` (new, expo-file-system mocked): `listPhotos` lists safe `.jpg` files with `lastModified`, skips other entries, and returns nothing when the folder is missing. This tests the new method, so it has no "before" state.

---

## Defect 6 [minor]: a not-found report was fetched twice (BUG-4)

**Status:** FIXED

**Root cause:** the app's `QueryClient` retries once (`retry: 1` outside Jest). The detail and photo queries had no retry override, so deterministic answers were retried.

**Fix:**
- `useReportQuery` and `useReportPhoto` use a retry function that never retries the `ReportError` codes `not-found`, `not-authorized` and `invalid`.
- Other errors follow the client's default: one retry in the app, none under Jest. So photo `UNAVAILABLE` / network errors still retry once.

**Files changed:** `citypass-portal/src/hooks/use-reports.ts`

**Regression tests:** `citypass-portal/src/hooks/__tests__/use-reports.test.tsx`, block "retries (production policy)", using a client with `retry: 1`:
- detail and photo × 3 final codes: 1 request each
- network: still 2 requests
- the test client still makes no retries

Before the fix: the 6 final-code cases fail with 2 requests. After the fix: all pass.

---

## Defect 7 [minor]: no in-app reason before the location prompt; the iOS string mentioned only sweeping (Verifier)

**Status:** FIXED

**Root cause:** `reportPermissionGranted()` called `requestForegroundPermissionsAsync()` directly while permission was undetermined, without the short reason required by plan D9.

**Fix:**
- While permission is undetermined, the Verifier first shows a short non-cancelable `Alert`: "Add where this report was made". It says that location is optional and the report is sent either way, and has one "Continue" button. The system prompt follows.
- Nothing is shown when permission is granted or denied.
- `citypass/app.json` `locationWhenInUsePermission` (config text only) now reads: "Allow CityPass Verifier to use your location to verify street-sweeping check-ins and, if you choose, to add where an inspection report was made." Like any native string change, it takes effect with the next native build.

**Files changed:**
- `citypass/src/services/location.ts` (`REPORT_LOCATION_RATIONALE`, `explainReportLocation`)
- `citypass/app.json` (string only)

**Regression tests:** `citypass/src/services/__tests__/location-report-fix.test.ts`, block "in-app reason before the system prompt":
- undetermined: the reason (title, "optional", one "Continue" button, not cancelable) comes before the system request
- granted and denied: no reason shown

Before the fix: the undetermined case fails (no Alert). After the fix: passes.

**Test edits (needed by the new D9 step; assertions not weakened):**
- The existing tests "undetermined: asks once…" in `location-report-fix.test.ts` and in `report-note-queue.test.tsx` now acknowledge the reason with an `Alert.alert` spy. Without that, the dialog never resolves in Jest.
- The screen test also now checks that the reason is shown once, before the system prompt, and not again after a denial.

**Not covered by a test:** the `app.json` string, which is static config.

---

## Defect 8 [minor]: a failed thumbnail looked like a placeholder (BUG-3)

**Status:** FIXED

**Reproduced:** in Chromium on report H (missing photo object), the thumbnail showed only the generic photo icon, and the row label had no suffix.

**Root cause:**
- `ReportThumb` used the same icon for the error state as for the fallback.
- `ReportRow` built its label from `hasPhoto` only, so it couldn't tell that the photo had failed.

**Fix:**
- New `useThumbUnavailable(scanId, hasPhoto)`. It shares the thumbnail query, so there are no extra requests.
- When the report has a photo and the query errored or returned no photo, the thumbnail shows the text "Photo unavailable". Soft hyphens let it fit the 56 px frame: in the browser it renders as "Photo / unavail- / able", scrollWidth 54 ≤ 56.
- The row label gets ", photo unavailable".

**Files changed:**
- `citypass-portal/src/screens/vendors/Reports/ReportThumb/ReportThumb.tsx`
- `citypass-portal/src/screens/vendors/Reports/ReportThumb/index.ts`
- `citypass-portal/src/screens/vendors/Reports/ReportRow/ReportRow.tsx`

**Regression test:** `citypass-portal/src/screens/vendors/Reports/__tests__/ReportsScreen.test.tsx`, "a thumbnail that cannot be loaded says "Photo unavailable", and so does the row label". Before: fails ("Unable to find … Photo unavailable"). After: passes.

**Browser check:** H shows "Photo unavailable", and its `aria-label` ends with ", photo unavailable".

---

## Defect 9 [nit]: the table header was clipped (BUG-2)

**Status:** FIXED

**Reproduced:** in Chromium at 1440 px:
- the header box was y 341–355
- the "Today" group started at y 351
- `margin-bottom` was -4px

**Root cause:** `tableHeader` had `marginBottom: -Spacing.xs`. The next, opaque day header was pulled up over the bottom 4 px of the column titles.

**Fix:** the negative margin is removed.

**Files changed:** `citypass-portal/src/screens/vendors/Reports/styles.ts`

**Regression test:** `ReportsScreen.test.tsx`, "the table header does not overlap the first day header". It checks that the header's flattened margins are ≥ 0. Before: fails (-4). After: passes.

**Browser check (after the fix):** the header is y 341–355, the "Today" group starts at y 355 (it used to start at 351), and `margin-bottom` is 0px.

---

## Gates (this cycle, run one at a time)

| Project | Command | Exit | Result |
|---|---|---|---|
| Backend | `npm run lint` | 0 | |
| Backend | `npm run build` | 0 | |
| Backend | `npm test` | 0 | 25 files, 529 tests |
| Backend | `npm run test:emulator` | 0 | 31 files, 757 tests. Isolated ports from `firebase.test.json` (15001/18080/19099/19199, hub 14400), project `demo-citypass`. The shared emulators were not touched. |
| Portal | `npx jest --ci --selectProjects native` | 0 | 97 suites, 1167 tests (was 1157) |
| Portal | `npx jest --ci --selectProjects web-router` | 0 | 8 suites, 19 tests (was 7 / 15) |
| Portal | `npx tsc --noEmit` | 0 | |
| Portal | `npx expo lint` | 0 | |
| Portal | `npx expo export -p web --output-dir <scratchpad>/fix1/web-export` | 0 | Not exported into `dist/` |
| Verifier | `npx jest --ci` | 0 | 69 suites, 907 tests (was 68 / 894) |
| Verifier | `npx tsc --noEmit` | 0 | |
| Verifier | `npx expo lint` | 0 | |

**Warning:** the portal native run still prints the "worker failed to exit gracefully" warning. It was there before this feature (see `implementation-notes.md`).

**Backend:** no backend code changed in this cycle.

## Notes for the release review

- **No plan change was needed.**
- **Behaviour changes from the plan text:**
  - Defect 7 adds the D9 reason dialog.
  - Defect 2 adds per-item actions to the banner.
- **Expiry notice:** it is still shown at most once per app start (AC21 wording). If an item expires mid-session after a notice was already shown at load, it is deleted silently.
- **Sidebar items:** the remaining existing sidebar items without `href` are pre-existing and out of scope (see defect 1).
