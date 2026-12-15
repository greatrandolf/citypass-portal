# Feature plan: vendor deactivate / restore and table clean-up

## Request (2026-12-11)
1. Remove the "ID & QR" column from the vendor table; give Full name the room so it is not truncated.
2. In the Action column, show a Deactivate button when the row's checkbox is checked. Confirm first. Deactivated rows show light red with white text.
3. In the row editor (right side: Cancel, Save Changes), show "Restore vendor" on the left side when the vendor is deactivated, with a confirmation.
4. In the row editor, the first field (before "Vendor Full Name") shows the vendor ID, e.g. CEB-VND-2026-0136 (replacing the removed column).

## Existing pieces
- `Vendor.status: 'active' | 'revoked'` (portal `src/services/vendors.ts`, backend `lib/types.ts`). Vendor docs are written only by Cloud Functions (`firestore.rules`: vendors `allow write: if false`).
- The Verifier path already handles revoked: `verifyPass`, `lookupPass` and `getPublicPass` return `revoked` for `status: "revoked"`.
- Shared `src/components/ConfirmDialog` (title, message, confirm label/variant, busy, error).
- Table: `src/screens/vendors/VendorRegistration/BatchQueue/{BatchQueue,BatchQueueRow,styles}.tsx`; editor: `VendorEditPanel`; fields: `VendorFormFields`.

## Approach
### Backend (citypass-backend/functions)
- New callable `setVendorStatus({ vendorId, active: boolean }) → VendorDto`, officer-only (same guard as `updateVendor`), exported from `src/index.ts`.
  - Deactivate: `status: "revoked"`, `deactivatedAt`, `deactivatedBy`, `updatedAt`, `updatedBy`. Restore: `status: "active"`, `deactivatedAt/By: null`, `updatedAt/By`. In a transaction; `not-found` for an unknown ID; `invalid-argument` for a bad ID or non-boolean `active`. Idempotent (setting the current state succeeds and returns the vendor).
  - QR token, expiry and other fields unchanged, so a restored card scans valid again.
- Unit tests (vitest), like `update-vendor` tests.

### Portal
- Service: `setVendorStatus(vendorId, active)` in the vendor backend + service layer, with the mock/emulator paths used elsewhere; the vendor list cache updates with the returned vendor.
- Table: remove the ID & QR column (header and rows, wide and compact layouts). Name column takes the freed width; the full name wraps instead of truncating (no single-line limit).
- Action column: when the row is checked AND active, a "Deactivate" button (danger style) sits beside the Edit toggle. Press → ConfirmDialog "Deactivate <name>?", message: their ID will scan as revoked in the Verifier until restored. Confirm → call; busy and error states in the dialog.
- Deactivated rows: red background (light red tone, but dark enough that white text reaches 4.5:1 contrast), all row text and icons white, plus a "Deactivated" label in the name block (not colour alone). Selected/previewed states stay visible on red rows.
- Printing: deactivated vendors are skipped by Print selected / Export Print Batch, with a note giving the count when any selected vendor is skipped.
- Row editor: footer keeps Cancel and Save Changes on the right; when the vendor is deactivated, "Restore vendor" on the left. Press → ConfirmDialog "Restore <name>?", message: their ID will scan as valid again. Confirm → call.
- Row editor fields: a read-only "Vendor ID" field first, before "Vendor Full Name" (value `vendor.id`, monospace). Not in the Add vendor dialog (no ID yet).

## Acceptance criteria
- **AC1** No "ID & QR" column or label in the table (wide or compact). Long names show in full (wrapped), no ellipsis.
- **AC2** Deactivate appears only for checked, active rows; Cancel in the dialog changes nothing; Confirm calls `setVendorStatus(id, false)` and the row turns deactivated without reload; failures show in the dialog.
- **AC3** Deactivated rows: red background with white text ≥ 4.5:1 and a "Deactivated" label.
- **AC4** For a deactivated vendor the editor shows "Restore vendor" on the left of the footer (Cancel and Save Changes stay right); confirm calls `setVendorStatus(id, true)` and the row returns to normal. Active vendors do not see Restore.
- **AC5** The editor's first field is read-only "Vendor ID" showing the vendor's ID, before "Vendor Full Name".
- **AC6** Backend `setVendorStatus`: officer-only, validates input, sets/clears status and audit fields, not-found for unknown IDs, idempotent; a deactivated vendor's QR verifies as `revoked`, a restored one as valid (tests).
- **AC7** Deactivated vendors are not printed; a note says how many selected vendors were skipped.
- **AC8** Gates: portal native and web-router jest, tsc, lint; backend vitest and build. Web-first UI check on the emulators with synthetic data.

## Risks
- Another session is editing street-sweeper files in the portal: touch only vendor, service and backend files listed here.
- Deploy needs both the backend function (staging and prod) and the portal; deploy only when asked.

## Amendment A (2026-12-11): light red rgb(255, 218, 214)
Request: "update the red row including the gray of entire edit rgb(255, 218, 214)".
- `deactivatedRow` = #FFDAD6 (both themes); the open editor of a deactivated vendor uses the same background instead of grey. A previewed deactivated row keeps #FFDAD6 (the left bar marks it); only a press deepens it (#FFC4BD).
- Text and icons on it switch from white to the theme's dark red #93000A (7.6:1; white would be 1.3:1, unreadable).
- **AC9** Deactivated row (rest and previewed) and its whole editor are rgb(255, 218, 214) with dark red text ≥ 4.5:1; active vendors' editors keep the grey.

## Amendment B (2026-12-11): medium red row, separate editor red, Deactivate in place of Edit
Supersedes Amendment A's colours (AC9 is replaced by AC10). Light and dark themes both covered.
- Row tokens, both themes: `deactivatedRow` #D63A3A, `deactivatedRowPressed` #BF3030, `onDeactivatedRow` #FFFFFF (white 4.64:1 rest, 5.71:1 pressed). Name, subtitle (association and business type), "Deactivated" label, "No photo", expiry, icons, borders and the previewed bar are white. A previewed row keeps #D63A3A; only a press deepens it.
- New token `deactivatedEditor` for the open editor of a deactivated vendor: light #FFDAD6, dark #93000A (the theme's errorContainer), so the editor's normal text roles stay readable. Light: onSurface 13.21:1, onSurfaceVariant 7.24, primary 11.70, error 5.00, warning 5.49. Dark: onSurface 7.24, onSurfaceVariant 5.48, primary 5.49, error 5.51, warning 6.49.
- Action column has a fixed width (128 px, header and rows) so the full "Deactivate" button fits. A checked active row shows Deactivate in place of the Edit chevron; an unchecked row, or a deactivated vendor, shows the Edit chevron as before (Restore stays reachable in the editor). The compact card layout follows the same rule.
- **AC10** In both themes the deactivated row (rest and previewed) is #D63A3A with white text, icons, borders and previewed bar (≥ 4.5:1; pressed #BF3030); the deactivated vendor's editor uses `deactivatedEditor` (light #FFDAD6, dark #93000A) with every editor text colour ≥ 4.5:1; active vendors' editors keep the grey.
- **AC11** In table and compact layouts, a checked active row shows a full "Deactivate" button in place of the Edit chevron; unchecked rows and deactivated vendors show the Edit chevron. The Action column header and rows share the same width.

## Amendment C (2026-12-11): final colours and action width (replaces AC10's row colours)
Requests: "reduce the action width to stay one line of expiry"; "revert row red to rgb(255, 218, 214)"; then, after white text proved unreadable on it, "revert it back to where it was started about red fonts".
- Row `deactivatedRow` #FFDAD6 (both themes), press #FFC4BD; text, icons, borders and previewed bar dark red `onDeactivatedRow` #93000A (7.24:1 / 6.18:1). Editor keeps `deactivatedEditor` (light #FFDAD6, dark #93000A) from Amendment B.
- Action column 128 → 112 px (fits the 106 px Deactivate button); the expiry date never wraps (`numberOfLines={1}`).
- **AC12** Deactivated row is rgb(255, 218, 214) with dark red text ≥ 4.5:1 in both themes; the open editor is rgb(255, 218, 214) in light theme with readable content in both themes.
- **AC13** Action column 112 px; the expiry stays on one line; a checked active row shows Deactivate instead of the Edit chevron (AC11 unchanged).

## Amendment D (2026-12-11): icon-only Deactivate, full-width date (replaces AC13's width)
Request: "remove the 'Deactivate' word, only the icon … wider for expiry so whole words of date will be shown in one line".
- The row's Deactivate button is a 32 px red square with the person-off icon only (accessible name "Deactivate <name>" unchanged), the same size as the Edit toggle it replaces.
- Action column 112 → 48 px; Expiry column min width 124 px and does not shrink, so "Dec 09, 2027" shows whole on one line.
- **AC14** Checked active row: an icon-only Deactivate button in place of the Edit chevron; the expiry date shows in full on one line; colours as AC12.

## Amendment E (2026-12-11): restore first, then edit
Request: "if deactivated, show icon with check mark and orange button, that way restore first before editing / regenerating QR Code."
- **Row:** a deactivated row has no Edit chevron. When it is checked, its Action cell shows an orange (accent/tonal, same family as the earlier "Restore vendor" button) 32 px icon-only Restore button with the `person-check` icon, accessible name "Restore <name>", in place of the chevron. Press → the existing Restore confirmation → `setStatus(id, true)`. Unchecked deactivated rows show no action (empty cell). Compact layout follows the same rule.
- **Editing locked:** a deactivated vendor's editor cannot be opened (no chevron; any open editor closes when the vendor is deactivated). The editor footer's "Restore vendor" button is removed (unreachable). After restore, the Edit chevron returns.
- **Backend guard (so it cannot be bypassed):** `updateVendor` and `regenerateVendorQr` reject a vendor with `status: "revoked"` with `failed-precondition` "Restore the vendor before editing it." (no write). `setVendorPhoto` likewise, if it changes the card. The portal maps that error to a readable message.
- **AC15** Deactivated rows: no Edit chevron; checked → orange check-icon Restore button with confirmation; restore brings the chevron back.
- **AC16** The editor of a deactivated vendor cannot be opened; an open editor closes on deactivation; no Restore in the editor footer.
- **AC17** Backend rejects edits, photo changes and QR regeneration of a deactivated vendor (`failed-precondition`, nothing written); tests.

## Amendment F (2026-12-11): status filter in the "Vendor" column header
Request: change the header "Vendor" to "All Vendors", shown as plain text; on hover, show a dropdown to filter: All Vendors, Active Vendors, Deactivated Vendors.
- The Vendor column header reads the current choice ("All Vendors" by default, else "Active Vendors" / "Deactivated Vendors"), styled as the plain header text (no border/box; a small chevron may appear on hover/focus only).
- Web: hovering the header opens a small menu with the three options (current one checked); moving away closes it. It also opens on click/tap and on keyboard focus + Enter/Space (Escape closes), so it works without a mouse and on touch. Selecting an option filters the queue and closes the menu.
- The status filter combines with the search and the association filter. Select-all and the selected-count act on the visible rows; selected vendors hidden by the status filter are not printed, with the existing "hidden by the filters" note. Printing still skips deactivated vendors (AC7).
- Empty result: "No active vendors match." / "No deactivated vendors." style message, with a way back to All Vendors.
- Resets to All Vendors when the queue unmounts. Compact (card) layout: same control above the cards.
- **AC18** Header shows "All Vendors" as plain text; hover (and click/keyboard) opens All / Active / Deactivated; choosing filters the list; the header shows the chosen label.
- **AC19** The filter combines with search and association; selection/printing rules hold; empty state offers All Vendors.

## Amendment G (2026-12-11): restored row goes back to plain
Request: "once the row item is tapped restore and restored successfully, remove the check mark or unchecked the selection. so it would look like plain row."
- **AC20** After a successful row Restore the row is unchecked: no Restore, no Deactivate, the Edit toggle is back, plain styling. A cancelled or failed restore leaves the selection as it was. Deactivate is unchanged (the row stays checked and shows Restore).
