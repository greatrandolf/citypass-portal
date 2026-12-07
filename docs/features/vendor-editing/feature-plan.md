# Feature plan: vendor-editing

## Request (user, 2026-11-25, with screenshot of /vendors after importing 135 vendors)
The user commented out the inline registration form (`{/* {form$} */}` twice in `src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`). They want:
1. **Inline edit per row:** a collapsible form inside each queue row to edit that vendor, especially to upload/replace the photo.
2. **Add vendor in a dialog:** the registration form opens as a modal dialog when the admin adds a new vendor.
3. **Newest first:** the queue is sorted by newest added, and the latest vendor is shown first (and is the default preview).
4. **Sticky preview:** the "Printable ID Card Preview" panel stays visible while the queue scrolls.

## Backend (`citypass-backend`)
- New callable `updateVendor({ vendorId, patch })` (officer only, region asia-southeast1). `patch` may contain any editable field: fullName, associationCode, businessType, businessAddress, contactNumber, sex, birthDate, civilStatus, birthPlace, residentialAddress, registeredBarangay, expiryDate. Same server validation as `issueVendor` (returns `invalid-argument` with `details.fieldErrors`), duplicate check against **other** vendors (`already-exists`), `not-found` for unknown ids. Sets `updatedAt`, `updatedBy`. If `expiryDate` changes, re-sign `qrToken` (reuse regenerate logic so the old token becomes `mismatch`). Returns the updated `VendorDto`. Vendor `id`, `issuedAt`, `source` are immutable.
- Unit + emulator tests (validation, permission, duplicate, not-found, expiry change re-signs token and old token → `mismatch`).

## Portal (`citypass-portal`)
- **Sorting:** queue sorted newest first — `issuedAt` desc, tie-break `id` desc (an import batch shares a timestamp, so the last imported row is first). New vendors (manual or import) appear at the top. Default preview = first (newest) vendor.
- **Row editing:** each row gets an "Edit" toggle (chevron, accessible name "Edit <name>", `aria-expanded`). Expanding shows an inline collapsible panel under the row with: the photo row (current photo/initials, Upload/Replace, Remove) and all editable fields (same component as registration, prefilled), plus Save and Cancel. Only one row expanded at a time. Expanding a row loads it into the preview, and the preview reflects unsaved edits live. Save → `updateVendor` (+ photo upload → `setVendorPhoto`); success banner "Saved changes to <name>."; field errors inline; Cancel restores values. The existing per-row quick Upload button stays.
- **Add dialog:** an "Add vendor" primary button in the queue header (and an empty-state action) opens a modal dialog containing the full registration form (photo + fields + "Generate QR & Issue ID"). Success closes the dialog, shows the success banner, puts the new vendor at the top, and previews it. Dialog: accessible title "New Vendor Registration", focus moves into it, Escape/Cancel closes (with a confirm only if the form has changes), scrollable on small screens, full-screen below 640 px.
- Remove the commented-out `form$` slots from the page layout (the form now lives in the dialog and rows). Layout at ≥1200 px: queue (left, wider) + preview (right). Below 1200: preview above the queue.
- **Sticky preview (web, ≥1200 px):** the preview column stays pinned below the top bar while the page scrolls (`position: sticky`, `alignSelf: 'flex-start'`, `top` = top bar height + spacing); if the panel is taller than the viewport it scrolls inside itself rather than being clipped. Native/narrow: not sticky.
- Keep: theme modes, aria-checked, titles, overflow fix, ID card design, web-only import, signed QR.

## Acceptance criteria
- **VE1:** Queue order is newest first; after importing, the last imported row is first; after adding a vendor, it is first and previewed.
- **VE2:** Each row has an Edit toggle; expanding shows the prefilled form with photo controls; only one open at a time; `aria-expanded` reflects state.
- **VE3:** Saving edits persists through `updateVendor` (verify in Firestore emulator), shows the success banner, and the row/preview update; invalid input shows inline errors and nothing is saved; Cancel discards.
- **VE4:** Uploading/replacing/removing a photo from the edit panel updates the row thumbnail, preview, and print.
- **VE5:** Changing expiry re-signs the QR; `verifyPass` on the new token → `valid`, old token → `mismatch`.
- **VE6:** "Add vendor" opens a modal dialog with the full form; issuing closes it and the vendor appears first; Escape/Cancel closes; dialog is usable at 375 px.
- **VE7:** At ≥1200 px the ID card preview stays visible while scrolling the 135-row queue; no horizontal overflow at 320–1440 px.
- **VE8:** Portal `npm test`, `npx tsc --noEmit`, `npx expo lint`, web export pass; backend build, lint, `npm test`, `npm run test:emulator` pass. Tests use synthetic data only.

## Amendment C (2026-11-26): the expanded row sticks while editing
**Request (user, with screenshot of the batch queue with one row expanded into its edit panel):** "if a row is dropped down / editing, make the row sticky. Likewise, if it's collapsed, it's not sticky."

**Scope (web only; native unchanged):**
- While a row is expanded (`editingId === v.id`), its summary row (checkbox, vendor, ID, expiry, collapse chevron) in `BatchQueueRow.tsx` is `position: sticky`. It pins right under the sticky queue header (title, buttons, search, column header row) as the user scrolls the edit form, so the vendor name and collapse button stay visible.
- `top` = the sticky queue header's measured height (`onLayout` in `BatchQueue.tsx`, passed to rows as `stickyTop`), so it stays right when the header wraps at narrow widths.
- zIndex 1, just below the header's 2. Opaque background (`surfaceContainerLowest`, or `surfaceContainerLow` while previewed/pressed) and a 1 px `outlineVariant` bottom border so the form doesn't show through.
- The sticky containing block is the row's own wrapper (summary + editor). Once the user scrolls past the end of the editor, the row scrolls away with it.
- On web the table uses `overflow: 'clip'` instead of `hidden`. `hidden` makes the table a scroll container, so the row would never stick. `clip` still clips the rounded corners.
- A collapsed row is a normal row (transparent background, not sticky). Only one row can be expanded at a time, as today.
- Keep: card-list layout below 640 px / narrow cards, no horizontal overflow at 320 / 375 / 1440 px, `aria-expanded` on the chevron.

**Acceptance criteria:**
- **VE-C1:** On web, the expanded row's summary is `position: sticky` with `top` equal to the measured sticky-header height (it updates when the header height changes), with zIndex below the header's, an opaque background and a bottom border. This holds in both the table and the card layouts.
- **VE-C2:** Collapsed rows have no sticky styles. Collapsing the expanded row removes them.
- **VE-C3:** The summary row and its editor share one wrapper, so the row stops sticking after the editor ends. Verified in the browser at 1440 px and 375 px.
- **VE-C4:** Native: no sticky styles and no header measuring.
- **VE-C5:** No horizontal overflow at 320 / 375 / 1440 px. `aria-expanded` is unchanged.
- **VE-C6:** Portal `npm test`, `npx tsc --noEmit`, `npx expo lint` pass.
