# Feature plan: vendor-edit-save-state

> **Amended 2026-11-27 (Amendment 1).** The save toast (success and error) now floats at the top of the screen's visible viewport instead of sitting inside the edit panel. Where Amendment 1 conflicts with an earlier section, Amendment 1 wins. Changed items are marked **[A1]**.

## Request
In the inline vendor edit panel (Vendor Registration queue row), "Save changes" is disabled until something differs from the saved data. A successful save shows a solid green, full-width "Successfully Saved" toast with an "X" dismiss button. **[A1]** The toast floats at the top of the visible screen, whatever the scroll position (originally it was at the top of the edit panel). The panel stays open with the saved values, and Save is disabled again. A failed save shows an error message **[A1]** as a floating toast in the same place and leaves the edits in place so the officer can retry.

## Open questions
Each question has a default the developer follows unless the orchestrator or user decides otherwise.

1. **Page-level notice.** Today a successful edit also shows the page banner "Saved changes to {name}." (`page-notice`). Should it stay? *Default: remove it for edit saves so the officer does not get two success messages. The toast replaces it. The Add Vendor "ID … issued" notice does not change.*
2. **Auto-dismiss.** **[A1]** Should the toast close by itself? *Default: the success toast closes after 5 s (`SAVE_TOAST_MS = 5000`, exported so tests can use it), and also on X, on the next Save, when the edit session ends (Cancel, the row's Edit toggle collapses it, or another row is opened), and when the screen unmounts. The error toast never auto-dismisses. See Amendment 1, decision D3.*
3. **Visibility of a toast at the top of a tall panel.** **[A1] Resolved by Amendment 1.** User feedback: the in-panel toast was only seen after scrolling back up. The toast now floats over the top of the scroll viewport.
4. **Leading icon.** The screenshot shows only text and an X. *Default: the solid style has no leading icon. The text "Successfully Saved" carries the meaning, so color is not the only signal.*
5. **Dark mode.** The `success` / `onSuccess` tokens in dark mode are light green (#86EFAC) with dark text (#14532D), not green with white text. *Default: use the tokens as they are (no hard-coded colors). The light theme matches the screenshot: #166534 with white, about 7:1 contrast.*
6. **Active search plus rename.** If a queue search is active and the officer renames the vendor so it no longer matches, the row (and the panel) disappears after the save because the list is filtered. *Default: keep the current filtering behavior. This is out of scope and listed as a risk.* **[A1]** The floating success toast still shows in this case, because it no longer depends on the panel being mounted.
7. **[A1, new] Page-level notice placement.** The Add Vendor "ID … issued" `page-notice` and the import summary are still inside the ScrollView and have the same visibility problem when the page is scrolled. *Default: out of scope. They stay where they are. Moving them into the new toast host is a possible follow-up.*
8. **[A1, new] Stale-save failure.** If a save fails after the officer has opened another row, nothing is shown today (D1 guard), and the edits for the first vendor are gone because the edit form is shared. A screen-level toast could now say "Changes to {name} could not be saved." *Default: keep the current behavior (no toast for any stale save) so this amendment stays a placement change. Flagged for product as a follow-up.*

## Architecture notes
- Reuses:
  - `useVendorForm`. `hasFieldChanges` and `hasPhotoChange` compare against a baseline, and `reset(next)` sets a new baseline and clears `showErrors` and server errors. No hook change is needed.
  - `vendorToFormValues` from `src/hooks/use-vendor-form.ts`.
  - `Button` (`disabled`, `loading`, `accessibilityHint` already supported) from `@packages/ui/Button`.
  - `Banner` from `@packages/ui/Banner`. It already has `success | error | info` variants, a 44x44 "Dismiss message" button (`MinTouchTarget`), `accessibilityLiveRegion` (polite for success, assertive for error), and an `alert` role on error text.
  - The theme tokens `success`, `onSuccess`, `error`, `onError`, `inverseSurface`, `inverseOnSurface`, and `Typography.titleMd` from `src/constants/theme.ts`.
  - `useUpdateVendor` and `useUpdateVendorPhoto`. Both already write the saved vendor into the list and detail cache (`storeVendors`), so the row, the preview, and the `vendor` prop update without the panel remounting (rows are keyed by `v.id`).
- New:
  - No new files or packages. The toast is a new `appearance?: 'tonal' | 'solid'` prop on the existing `Banner` (default `'tonal'`, so current callers do not change). This follows the ui-design-system rule to extend shared components in `packages/ui` and use tokens. A separate Toast component is not needed for one call site.
  - **[A1]** The toast state and timer move from `VendorEditPanel` to `VendorRegistrationScreen`, which renders the toast in an absolutely positioned host outside the ScrollView. See Amendment 1.
- Photo baseline (avoids a still-changed state and a flicker):
  - The saved vendor's `photoUri` from `vendorService.updatePhoto` is a Firebase Storage download URL (`toVendor` → `photoUrl(path)`). The form's `photoUri` after picking is a local `data:` URI.
  - Re-baselining to the download URL would swap the image source and reload it over the network, which flickers in the panel and in the live card preview.
  - Rule: re-baseline the photo to the `form.photoUri` value captured when Save was pressed. That is the data URI the server now stores, or `null` after a removal, or the unchanged URL when only details were saved. `hasPhotoChange` becomes false and the image does not reload.
  - When the row is reopened later, `onToggleEdit` re-baselines from `vendor.photoUri` (the URL) as it does today.
- Field baseline: re-baseline the values to `vendorToFormValues(saved)`, the server's returned vendor. The panel then shows exactly what was stored, including any normalization the server applies, and `hasFieldChanges` becomes false.

## Affected areas
- Screens: `VendorRegistrationScreen`. In `onSaved`, remove `setEditingId(null)` and the page-level success notice, and keep `showVendor(vendor.id)`. **[A1]** It also owns the edit toast state and timer and renders the floating toast host.
- Components:
  - `VendorEditPanel`:
    - Save is disabled when there are no changes.
    - Success: re-baseline the form, **[A1]** report the success toast to the screen, and keep the panel open.
    - Error: **[A1]** report the error toast to the screen. Remove the in-panel `edit-notice` banner. Server field errors stay inline.
    - Remove the "No changes to save." info path and the `NO_CHANGES_TEXT` export.
  - `Banner`: add the `appearance` prop.
- Hooks / services / types: none changed. `BannerProps` gains `appearance`, and `BannerAppearance` is exported from `packages/ui/src/Banner/index.ts`. **[A1]** `VendorEditPanel` exports an `EditToast` type.
- Navigation: none. (**[A1]** The `PortalNavigator` shell is not changed. The toast host lives in the screen.)
- APIs: none. This does not touch `updateVendor` or `setVendorPhoto` in `citypass-backend/functions/src/`.

## Dependencies and risks
- Packages: none.
- Native / dev build needed: no. Only core RN `View` / `Pressable` / `Text` are used, plus `setTimeout`. Expo SDK 58 (`expo ~58.0.26`, RN 0.88.1, react-native-web ~0.21.4). No Expo module API is involved. `accessibilityLiveRegion` and `accessibilityRole` are already used by `Banner` on web (react-native-web maps them to `aria-live` / `role`). **[A1]** The overlay uses only core layout styles (`position: 'absolute'`, `zIndex`, style-level `pointerEvents: 'box-none'`, and `boxShadow` via the existing `Shadows` token). These are already used in this codebase or are core RN 0.88 / RNW 0.21 styles. No Expo API.
- Risks:
  - **Photo re-baseline**: see Architecture notes. If the developer uses `saved.photoUri`, the photo reloads and can flash the initials placeholder. AC9 covers this.
  - **Edits typed while saving.** The fields stay editable during the request. Re-baselining to the server vendor overwrites any keystrokes typed during the save. This is accepted, since a save is usually under a second. Save itself is disabled while `saving` (`loading`).
  - **Validation path.** Save must stay enabled when changes exist even if they are invalid, so pressing it still reveals inline errors (existing VE3 behavior). Disabling must depend only on "has changes", not on validity.
  - **Revert-to-original.** Editing a field back to its saved value makes `hasFieldChanges` false again, so Save is disabled again. This is intended and covered by AC3.
  - **Photo picked then removed.** If the vendor had no photo and the officer picks one and then removes it, `hasPhotoChange` is false and Save is disabled. This is intended.
  - **Timer leaks.** **[A1]** The auto-dismiss timer now lives in the screen. It must be cleared on screen unmount, on dismiss, when a new save starts, and when the edit session ends. Otherwise there is a setState-after-unmount warning, or a late timer hides a newer error.
  - **Tests rely on the old behavior.** Several screen tests expect the collapse after save, "Saved changes to …", and "No changes to save.", and some reopen the row with the "Edit {name}" toggle after a save. That toggle now collapses the row instead, so those tests must be rewritten (step 5). **[A1]** Tests also query `edit-toast` / `edit-notice` inside `editor(id)` and must be updated (step A4).
  - **Offline / slow network.** Failures surface as `VendorError` (`unknown` / network message). The error toast shows, the edits remain, and Save stays enabled for a retry. The button shows "Saving…" while pending.
  - **[A1] Overlay covers content.** The toast covers the top ~56 px of the scroll viewport (for example, the sticky queue header) while it is shown. The success toast leaves after 5 s and both kinds have an X. The host uses `pointerEvents: 'box-none'`, so the gutters around the toast stay clickable.
  - **[A1] Keyboard / screen reader.** Focus is not moved to the toast. It is announced through its live region (polite for success, assertive plus `role="alert"` for error). The X comes after the page content in tab order. This is accepted for a transient status message.

## Implementation steps
1. **Banner `appearance` prop** (`packages/ui/src/Banner/Banner.tsx`, `styles.ts`, `index.ts`).
   - Add `export type BannerAppearance = 'tonal' | 'solid'` and `appearance?: BannerAppearance` (default `'tonal'`).
   - For `'solid'`, use these token colors (background = border):
     - success: `success` / `onSuccess`
     - error: `error` / `onError`
     - info: `inverseSurface` / `inverseOnSurface`
   - Solid has no leading icon. The message uses `Typography.titleMd`, and the root is vertically centered (`alignItems: 'center'`, via a `styles.solid` entry).
   - Keep the 44x44 dismiss `Pressable` with `accessibilityLabel="Dismiss message"`, and the X icon in the foreground color.
   - Pressed state on solid: a translucent overlay (opacity or a `StyleSheet` value) instead of `surfaceContainerHigh`, which would clash with the solid background.
   - Keep the live-region and alert-role behavior identical for both appearances. For solid success, also set `accessibilityRole`/`role` `"status"`-equivalent semantics only if RN 0.88 types allow it on `View`; otherwise the polite live region is enough.
   - Tonal rendering must not change.
2. **Banner tests** (`packages/ui/src/__tests__/primitives.test.tsx`). Add cases:
   - A solid success banner renders its message, has no `alert` role, uses `Colors.light.success` as its background, has a dismiss button named "Dismiss message" with 44x44 size that calls `onDismiss`, and renders no leading icon.
   - The default (tonal) appearance is unchanged. Existing tests keep passing.
3. **VendorEditPanel save state** (`src/screens/vendors/VendorRegistration/VendorEditPanel/VendorEditPanel.tsx`, `styles.ts` if needed). **[A1] The notice state, timer, and rendering parts of this step are superseded by step A2.**
   - Derive `const hasChanges = form.hasFieldChanges || form.hasPhotoChange`.
   - Button: `disabled={!hasChanges}` (keep `loading={saving}`), plus `accessibilityHint={hasChanges ? undefined : 'Edit a detail or the photo to enable saving'}`.
   - Remove `NO_CHANGES_TEXT`, the `'info'` notice variant, and the info branch in `save()`. Keep a silent early `return` guard if nothing changed.
   - ~~Change the notice state to `{ kind: 'success' } | { kind: 'error'; message: string } | null`~~ **[A1]** (now the exported `EditToast` type, reported to the screen), and export `SAVED_TOAST_TEXT = 'Successfully Saved'` and `SAVE_TOAST_MS = 5000`.
   - In `save()`:
     - Clear the notice and any pending toast timer first. **[A1]** Now `onToast(null)`.
     - Capture `const photoAtSave = form.photoUri` before any `await`.
     - On success, call `form.reset({ values: vendorToFormValues(saved), photoUri: photoAtSave })`, **[A1]** call `onToast({ kind: 'success' })`, then call `onSaved(saved)`.
     - Keep the error path (`form.setServerErrors`, error message). **[A1]** The message goes to `onToast({ kind: 'error', message })`.
   - ~~Clear the timer on unmount (`useEffect` cleanup with a `useRef` timer handle) and on X.~~ **[A1]** Moved to the screen.
   - ~~Render at the top of the panel …~~ **[A1]** The panel renders no Banner.
   - Update the component doc comment to describe the new behavior.
4. **Screen keeps the panel open** (`src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`).
   - `onSaved` keeps only `showVendor(vendor.id)`. Remove `setEditingId(null)` and the `setNotice({ variant: 'success', message: 'Saved changes to …' })` call (Open question 1 default).
   - Keep `setNotice` in the dependencies only if it is still used elsewhere (`onIssued` uses it).
5. **Update and add screen tests** (`src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`). **[A1]** Toast queries change as described in step A4.
   - Replace "Save without changes says so and calls nothing" with "Save is disabled until a detail or photo changes". It covers: disabled on open; enabled after a text edit; disabled again after reverting to the original value; enabled after picking a photo; pressing while disabled calls neither `update` nor `updatePhoto`.
   - "Save persists through update…" (VE3/VE5): expect `edit-toast` with "Successfully Saved". Expect the panel `edit-panel-${charlie}` to still be present, with the field values equal to the saved values ("Charlie Renamed", "2028-01-31"), and Save disabled. Remove the "Saved changes to Charlie Renamed." and panel-null assertions. The row, preview, QR, and status assertions stay.
   - "uploads, replaces and removes a photo" (VE4): after each save, wait for the toast and for Save to be disabled. Do not press "Edit Delta Testvendor" between steps, because it now collapses the row. Keep the panel open and continue with Replace / Remove. Assert that `edit-photo` keeps the data-URI source after the upload save (no swap to the URL).
   - The AC29 photo test and the emulator past-expiry test: replace the "Saved changes to …" waits with waits for the `edit-toast`.
   - New: a failed save (mock `vendorService.update` to reject with `new VendorError('unknown')`) shows the error toast with the error text and no `edit-toast`. The panel stays open, the edited value is kept, and Save stays enabled.
   - New: pressing "Dismiss message" on the toast removes it, and the panel stays open. With `jest.useFakeTimers()`, the toast disappears after `SAVE_TOAST_MS`.
   - New: after a save, pressing Cancel collapses the row, and reopening it shows the saved values with Save disabled.
6. **Verify.**
   - In `citypass-portal/`: `npx tsc --noEmit`, `npx expo lint`, `npx jest src/screens/vendors/VendorRegistration packages/ui`.
   - Manual web check on the `citypass-web` dev server (port 8091) against the running Firebase emulators, in light and dark mode, at about 1280 px and about 390 px wide. **[A1]** Include the scrolled-down checks in step A5.

## Amendment 1 (2026-11-27)

### Reason
User feedback (verbatim): "Please the toast at the top of all view. the toast under the scrollview can't see during successfully saved. I just saw it when I scroll back to the top". Save is at the bottom of a tall panel, so the in-panel toast (first child of `VendorEditPanel`, inside `registration-scroll`) is off-screen when it appears. Save errors (`edit-notice`, also at the top of the panel) have the same problem.

### Decisions
- **D1: Where "top of the screen" is.** `PortalNavigator` already applies `insets.top` to the shell root and renders `AppBar` (below 1024 px) and `TopBar` above `<Slot />`. The screen's own root is the top of the content viewport, directly under the top bar. The toast host is anchored there:
  - `top: Spacing.sm`.
  - No extra `insets.top`. The shell already applied it, and adding it again would double the offset on notched devices.
  - It never covers the AppBar or TopBar controls, and it stays clear of the safe area.
- **D2: Architecture: lift the state to the screen. No provider.** The panel cannot render outside the ScrollView. A toast provider or host in `packages/ui` / `src/components` would be a new cross-cutting API for a single call site: nothing in `packages/ui/src` or `src/components` has a toast or portal today, and `ws.notice` is a plain in-flow Banner. Lifting the state is the smallest change:
  - `VendorEditPanel` gets a required prop `onToast: (toast: EditToast | null) => void` and exports `type EditToast = { kind: 'success' } | { kind: 'error'; message: string }`.
  - It drops its `notice` state, `toastTimer` ref, `clearToastTimer`, the unmount-cleanup effect, `dismissNotice`, and the `Banner` import.
  - The `activeVendorId` / `isStale()` guard and `onSavingChange` do not change.
  - The screen owns `editToast` state plus a `useRef` timer, and a stable `showEditToast(toast)` callback (`useCallback`, empty deps). It clears any pending timer, sets the state, and starts a `SAVE_TOAST_MS` timer only for `kind: 'success'`.
  - A `useEffect` cleanup clears the timer on screen unmount.
  - Generalizing the host into a shared `ToastHost` (and moving `page-notice` into it) is a follow-up (Open question 7).
- **D3: Error toast lifetime: stays until dismissed or until the edit context changes.** It closes only on:
  - its X;
  - the next Save press (`onToast(null)` at save start);
  - the end of the edit session (Cancel, the row's Edit toggle collapsing it, or another row being opened);
  - screen unmount.

  It does **not** auto-dismiss, and it does **not** close on field edits. Reasons:
  - Error text (for example, a network failure or "Check the highlighted fields.") is what the officer acts on while correcting fields. A timer or the first keystroke could hide it before it is read, especially for screen-reader users and on slow connections.
  - Tying it to the edit session means an error for vendor A can never float over vendor B's panel.
- **D4: Success toast lifetime.** Auto-dismiss after `SAVE_TOAST_MS` (5000 ms). It also closes on X, the next Save press, the end of the edit session (same triggers as D3), and screen unmount.
  - Both kinds are cleared on session end by calling `showEditToast(null)` explicitly in `onToggleEdit` (both branches) and in the `onCancel` handler. Use explicit calls rather than an effect on `editingId`, to avoid set-state-in-effect.
  - If the panel unmounts because a search filter hides the renamed row (Open question 6), the success toast still shows for its 5 s. The save did happen.
- **D5: Stale saves show no toast (unchanged).** A save that settles after its panel closed or switched vendors still returns early via `isStale()` and never calls `onToast`.
  - The message reads "Successfully Saved" with no vendor name. Shown while another row is open, it would imply the open row was saved.
  - The saved data is already visible in the queue row through the React Query cache.
  - Session-end clearing (D4) plus the stale guard together guarantee that a toast always belongs to the currently open row (or to the row just closed by the search filter).
  - Stale failures: see Open question 8.
- **D6: Remove the in-panel `edit-notice` banner.** The panel renders no Banner. The error toast replaces it. This avoids two messages with the same content, and an in-panel banner would have the same off-screen problem. Inline server field errors (`form.setServerErrors`) stay inline in the panel.
- **D7: Appearance and layout.**
  - Host: a `View`, `testID="edit-toast-host"`, rendered after the ScrollView inside a new screen root `View` (`styles.screen: { flex: 1 }`). The ScrollView keeps `styles.scroll` (`flex: 1`), `testID="registration-scroll"`, and its `onLayout`. The `AddVendorDialog` Modal can stay inside the ScrollView.
  - Host style `styles.toastHost`:
    - `position: 'absolute'`, `top: Spacing.sm`, `left: 0`, `right: 0`, `zIndex: 10`;
    - `alignItems: 'center'`;
    - `paddingHorizontal` equal to the content padding (`Spacing.lg` when `isFormTwoCol`, else `Spacing.md`), so the gutters line up with the page column;
    - `pointerEvents: 'box-none'` as a style, not the deprecated prop.

    The host is rendered only while a toast exists.
  - Toast: a `Banner` with `appearance="solid"` and `style={[{ width: '100%', maxWidth: MaxContentWidth, boxShadow: Shadows.card }]}` (shadow from the existing token; the sticky queue header is `zIndex: 2`, so 10 sits above it).
    - Success: `variant="success"`, `message={SAVED_TOAST_TEXT}`, `testID="edit-toast"`.
    - Error: `variant="error"`, `message={editToast.message}`, `testID="edit-error-toast"`. The new testID makes it explicit that `edit-notice` is gone.
    - Both use `onDismiss={() => showEditToast(null)}`.
  - Accessibility: unchanged from Banner. Success uses a polite live region and has no alert role. Error uses an assertive live region and `role="alert"` on the message.

### Amended implementation steps
- **A1. Screen styles** (`src/screens/vendors/VendorRegistration/styles.ts`). Add `screen` and `toastHost` (D7). Import `Shadows` only where the toast style is built.
- **A2. Panel reports instead of renders** (`VendorEditPanel.tsx`, `VendorEditPanel/index.ts`).
  - Add the `onToast` prop and the `EditToast` type (D2), and export `type EditToast` from `index.ts`.
  - In `save()`, replace `dismissNotice()` with `onToast(null)`, `setNotice({ kind: 'success' })` plus the timer with `onToast({ kind: 'success' })`, and the error `setNotice` with `onToast({ kind: 'error', message })`.
  - Keep both `isStale()` returns before any `onToast` call (D5).
  - Remove the notice state, the timer, the Banner render, and the Banner import (D6).
  - Update the doc comments: `SAVE_TOAST_MS` is now "used by the screen's toast host", and the component comment says the panel reports the toast.
- **A3. Screen owns and renders the toast** (`VendorRegistrationScreen.tsx`).
  - Add the `editToast` state, the timer ref, `showEditToast`, and the unmount cleanup (D2).
  - Pass `onToast={showEditToast}` to `VendorEditPanel`.
  - Call `showEditToast(null)` in `onToggleEdit` and in the `onCancel` handler (D4).
  - Wrap the return in `<View style={styles.screen}>`, keeping the ScrollView, and render the host and toast after it (D7).
  - Update the `onSaved` comment: the toast is shown by the screen.
- **A4. Tests** (`__tests__/VendorRegistrationScreen.test.tsx`).
  - Replace every `editor(id).findByTestId('edit-toast')` / `getByTestId('edit-toast')` with `screen.findByTestId` / `screen.getByTestId`.
  - Replace `edit-notice` with `edit-error-toast` (AC12 test, D1 stale-failure test, N1 and other `queryByTestId('edit-notice')` null checks).
  - New, placement (AC20):
    - after a successful save, `edit-toast` is inside `edit-toast-host` and is **not** inside `registration-scroll` or `edit-panel-{id}`;
    - `StyleSheet.flatten(host.props.style)` has `position: 'absolute'`, `top: Spacing.sm`, and `zIndex` greater than the sticky queue header's `zIndex`;
    - the same holds for `edit-error-toast` after a failed save.
  - New, error lifetime (AC22):
    - after a failed save, advancing fake timers by `SAVE_TOAST_MS * 2` keeps `edit-error-toast`;
    - changing a field keeps it;
    - pressing Save again removes it before the request settles;
    - a second failure followed by Cancel removes it;
    - a third failure followed by its X removes it.
  - New, session end (AC23): a success toast followed by opening another row removes `edit-toast`.
  - The existing stale tests keep asserting that there is no `edit-toast` / `edit-error-toast` (AC24).
  - Add `rg`-style code checks as plain assertions only if needed. AC25 is checked by review.
- **A5. Manual web check** (port 8091, emulators, light and dark).
  - At 1280x800 and at 390x844: scroll to the bottom of an open edit panel, edit, and press Save.
  - The toast is visible at the top of the content area without scrolling, sits below the top bar, has side gutters, and does not move when the page is scrolled.
  - Repeat with the emulator stopped (network failure) for the error toast.
  - Confirm that clicks in the gutters next to the toast reach the content beneath.

## Acceptance criteria
- AC1: Given the officer expands a vendor row's editor, when the panel first renders, then "Save changes" (`edit-save`) is disabled (`accessibilityState.disabled === true`, not pressable) and looks disabled.
- AC2: Given the editor is open with no changes, when the officer changes any text, select, radio, or date field, then "Save changes" becomes enabled.
- AC3: Given the officer changed a field, when they change it back to its saved value (and nothing else differs), then "Save changes" is disabled again.
- AC4: Given the editor is open, when the officer uploads, replaces, or removes the photo (so it differs from the saved photo), then "Save changes" becomes enabled.
- AC5: Given "Save changes" is disabled, when it is pressed, then neither `vendorService.update` nor `vendorService.updatePhoto` is called and no message appears. The text "No changes to save." no longer exists anywhere in `src/`.
- AC6: Given there are changes, some of them invalid (for example, an empty Full Name), when the officer presses "Save changes", then the button is enabled, inline errors appear, and no request is sent (existing VE3 behavior still holds).
- AC7 **[A1, changed]**: Given valid changes, when the officer presses "Save changes" and the save succeeds, then a toast (`edit-toast`) reading exactly "Successfully Saved" appears in the floating toast host (`edit-toast-host`) at the top of the screen's content viewport. It is not inside the edit panel or the ScrollView (see AC20). In light theme its background is the `success` token (#166534) and its text and X icon use `onSuccess` (#FFFFFF). It has a dismiss button at the right with the accessible name "Dismiss message" and a touch target of at least 44x44. It is announced politely (live region polite, not `role="alert"`).
- AC8: Given a successful save, then the edit panel stays expanded (`edit-panel-{id}` still rendered and the row's Edit toggle still `expanded`). The fields show the saved values returned by the server, and "Save changes" is disabled again.
- AC9: Given a successful save that included a newly picked photo, then the panel photo (`edit-photo`) and the card preview keep showing the same image without reloading (the source stays the picked `data:` URI). "Save changes" is disabled, and the queue row no longer shows "No photo".
- AC10: Given a successful save, then the queue row and the ID card preview show the saved values. A changed expiry shows a QR again (no "New QR is generated when you save" placeholder). No page-level "Saved changes to {name}." banner appears.
- AC11 **[A1, changed]**: Given the success toast is visible, when the officer presses its X, then the toast disappears and the panel stays open. When the officer does nothing, the toast disappears by itself after `SAVE_TOAST_MS` (5000 ms), and the panel stays open.
- AC12 **[A1, changed]**: Given valid changes, when the save fails (a network or server `VendorError`), then a solid error toast (`edit-error-toast`, `error` / `onError` tokens) appears in the floating toast host and shows the error message with `role="alert"` (assertive live region). No success toast appears. No error banner renders inside the edit panel (`edit-notice` no longer exists). The panel stays open, the edited values remain, server field errors show inline in the panel, and "Save changes" stays enabled for a retry.
- AC13: Given a save is in progress, then "Save changes" shows "Saving…", is busy and disabled, and a second press sends no second request.
- AC14: Given a successful save, when the officer then edits another field, then "Save changes" is enabled again. A second save sends only the new state and shows the toast again.
- AC15: Given a successful save, when the officer presses Cancel, then the row collapses **[A1]** and the toast is removed. Reopening the row shows the saved values with "Save changes" disabled.
- AC16 (code): `Banner` has an `appearance?: 'tonal' | 'solid'` prop defaulting to `'tonal'`. It uses only theme tokens (no hex literals in the Banner files), and every existing `Banner` call site renders exactly as before.
- AC17 (code) **[A1, changed]**: The auto-dismiss timer lives in `VendorRegistrationScreen`. It is cleared on screen unmount, on dismiss, when a new save starts, and when the edit session ends (Cancel, toggle, or opening another row). `VendorEditPanel` has no timer and no toast state. No React "state update on an unmounted component" or act warnings appear in the test run.
- AC18 (gates): `npx tsc --noEmit`, `npx expo lint`, and the Jest suites under `src/screens/vendors/VendorRegistration` and `packages/ui` pass, with the tests updated as in step 5 **[A1]** and step A4.
- AC19 (dark mode) **[A1, changed]**: In dark theme, the success toast uses the dark `success` / `onSuccess` tokens and the error toast uses the dark `error` / `onError` tokens. In both, the text and X are legible (contrast of at least 4.5:1).
- AC20 **[A1, new] (placement)**: Given the officer has scrolled down so the top of the edit panel is off-screen, when they press "Save changes" and it succeeds or fails, then the toast is visible at the top of the content viewport without any scrolling, and it stays put when the page is scrolled.
  - Code: the toast is a descendant of `edit-toast-host`, which is a sibling rendered after `registration-scroll` (not inside it).
  - The host style has `position: 'absolute'`, `top: Spacing.sm`, and a `zIndex` greater than the sticky queue header's.
- AC21 **[A1, new] (layout)**:
  - At about 1280 px and about 390 px wide, the toast sits below the AppBar/TopBar (it covers none of their controls) and does not add a second safe-area top inset.
  - It spans the content column width (capped at `MaxContentWidth`) with side gutters equal to the page content padding (`Spacing.lg` two-column, `Spacing.md` compact).
  - Its text is on one line at 1280 px and wraps without clipping at 390 px.
  - Taps or clicks in the gutters beside it reach the content underneath (`pointerEvents: 'box-none'` on the host).
- AC22 **[A1, new] (error lifetime)**: Given the error toast is visible, then:
  - it is still visible after 10 s (no auto-dismiss);
  - it is still visible after the officer edits a field;
  - it disappears when the officer presses its X, presses Save again (before the new request settles), presses Cancel, collapses the row, or opens another row.
- AC23 **[A1, new] (session end)**: Given a toast (success or error) is visible for vendor A, when the officer opens vendor B's editor or collapses A's row, then the toast disappears. No toast ever appears while a different vendor's panel is open than the one that was saved.
- AC24 **[A1, new] (stale saves)**: Given a save for vendor A is in flight, when the officer opens vendor B before it settles, then neither `edit-toast` nor `edit-error-toast` appears when it settles, whether the save succeeded or failed. A's saved data still shows in A's queue row, and B's panel values and baseline are untouched (existing D1/N1 tests still pass).
- AC25 **[A1, new] (code)**:
  - `VendorEditPanel.tsx` no longer imports or renders `Banner`, and the string `edit-notice` no longer exists anywhere in `src/`.
  - The panel reports toasts only through `onToast`, and no `onToast` call is reached after an `isStale()` early return.
  - No new package, provider, or shared toast component is added, and `PortalNavigator` is not changed.

## Expected changed files
- `citypass-portal/packages/ui/src/Banner/Banner.tsx`
- `citypass-portal/packages/ui/src/Banner/styles.ts`
- `citypass-portal/packages/ui/src/Banner/index.ts`
- `citypass-portal/packages/ui/src/__tests__/primitives.test.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorEditPanel/VendorEditPanel.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorEditPanel/index.ts` **[A1]** (export `EditToast`)
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorEditPanel/styles.ts` (only if panel spacing needs a style after the banner is removed)
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/styles.ts` **[A1]** (`screen`, `toastHost`)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`

No backend (`citypass-backend/`), hook (`src/hooks/`), service, navigation (`src/navigations/`, including `PortalNavigator`), `packages/ui` toast/provider, or `app.json` changes are expected.
