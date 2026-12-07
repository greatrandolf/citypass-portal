# Feature plan: queue-select-flip-front

- **Date:** 2026-11-30
- **Scope:** web portal first (Vendor Registration screen, `/vendors`). Native runs the same code; native testing is deferred because portal testing is web-first.
- **Related plans:** `docs/features/id-card-flip/feature-plan.md` (flip animation, flip button), `docs/features/card-auto-flip/feature-plan.md` (controlled `side`, auto-flip from the row editor, D6 "side is kept when the preview changes"), `docs/features/vendor-editing/feature-plan.md` (row editor, Edit toggle).

## Request
The user said, with a screenshot of /vendors: "when item is click and preview is at the back portion, make it front animated."

When the officer selects a vendor in the "Google XLS Batch Queue" and the "Printable ID Card Preview" is showing the back, the preview turns to the front using the existing flip: a ~450 ms Y-axis turn, or an instant switch with reduced motion. This replaces card-auto-flip D6 for queue selection only. Today the side is kept when the previewed vendor changes.

## How selection works today (from the code)
- `BatchQueueRow` (`BatchQueue/BatchQueueRow.tsx`): pressing the row calls `onPreview(vendor.id)`. In the screen, `onPreview` is `ws.showVendor`. The row Pressable is `accessible={false}`, so it is a pointer-only shortcut.
- The **Edit toggle** (`edit-toggle-<id>`, label "Edit <name>") is the accessible and keyboard equivalent. It calls `onToggleEdit(id)`. When it opens a row, `onToggleEdit` resets the edit form, sets `editingId` and calls `showVendor(id)`. When it collapses the open row, it only clears `editingId`.
- There is **no separate "Preview <name>" control** in the current code. The row press and the Edit toggle are the only queue paths that select a vendor for preview.
- Other `showVendor` callers are not queue selection: `onSaved` (after a row-editor save), `onIssued` (after the Add dialog issues an ID), and `ImportSummary` "View vendor" (`onViewVendor`).
- `cardSide` is state in `VendorRegistrationScreen`, passed to `IdCardPreviewPanel` as `side`/`onSideChange`. The panel's rotation effect animates on any `side` change. It returns early when the rotation already matches the target, and it honours `useReducedMotion`.

## Decisions
- **D1 What counts as selecting.** Each of these sets `cardSide` to `'front'`:
  - a press on a queue row (pointer, `queue-row-<id>`)
  - the Edit toggle when it **opens** a row's editor, the keyboard and screen-reader path (Enter/Space on the focused toggle)

  These do **not** change the side:
  - the Edit toggle when it collapses the open row
  - the row checkbox and the "Select all" checkboxes
  - search, paging and Print Selected
  - save (`onSaved`)
  - `onIssued`
  - ImportSummary "View vendor" (see Q2)
- **D2 Re-selecting the selected row also flips to the front.** Recommended because it gives one simple rule: "clicking a row shows its front". It is also the only way to get the front back with a row click once the officer is already on that vendor. If the front is already showing, nothing animates, because the panel effect's `rotation === target` guard applies.
- **D3 Where it lives: the screen, not the panel.**
  - Add `onSelectVendor(id)` in `VendorRegistrationScreen`. It calls `setCardSide('front')` and then `showVendor(id)`, and it is passed to `BatchQueue` as `onPreview`.
  - In `onToggleEdit`, add `setCardSide('front')` on the open branch only.
  - Both state updates are batched into one render, so the new vendor's data and the turn start together. No `useEffect` on the preview id is used. That would wrongly flip on save, issue and default-vendor changes, and would miss re-selecting the same row.
  - `IdCardPreviewPanel`, `BatchQueue` and `BatchQueueRow` do not change.
- **D4 Row editor.**
  - Opening an editor (Edit toggle) shows the front first.
  - Card-auto-flip still works afterwards: focusing or changing an emergency field turns the card to the back, and front fields turn it to the front.
  - If an editor is open and the back is showing because of an emergency field, a press on that row's summary turns the card to the front. The next focus or change on an emergency field turns it back.
  - Pressing another row while editing still previews that vendor, which now shows its front. The editor's auto-flip still applies only while `isEditingPreview` (card-auto-flip AC11).
- **D5 Add Vendor dialog.** Its own preview (`testIDPrefix="add-preview"`) keeps its own side. It is not affected, and no dialog code changes.
- **D6 Accessibility.**
  - Focus never moves: it stays on the row's checkbox or Edit toggle, or wherever it was.
  - Nothing is scrolled to the preview.
  - No live-region announcement is added. The flip button's label and hint ("Show back of card" / "Showing front") already reflect the side.
  - Reduced motion makes the switch instant.

## Open questions (defaults used by this plan)
- **Q1** Re-selecting the selected row: flip to the front (D2). Alternative: ignore it.
- **Q2** ImportSummary "View vendor" and the vendor shown after Add-dialog issue: default is no change, to keep scope to the queue. They can be added later with one `setCardSide('front')` each.
- **Q3** Opening the editor via the Edit toggle shows the front (D1). This follows "selecting a row should show the front first".

## Architecture notes
- Reuses: the `cardSide` state, the `IdCardPreviewPanel` controlled `side` with its rotation effect, `FLIP_DURATION_MS` and `useReducedMotion`, `ws.showVendor`, and `onToggleEdit`.
- New: nothing. These are two small edits in one file.
- Expo / React Native APIs: none new. Reanimated (`withTiming`, `useReducedMotion`) is already used inside the panel and does not change. Expo SDK is 58. If the developer touches any Expo API, check `https://docs.expo.dev/versions/v58.0.0/` first, as `AGENTS.md` requires.

## Affected areas
- Screens: `VendorRegistrationScreen` (`onSelectVendor`, and `setCardSide('front')` in the open branch of `onToggleEdit`).
- Components: none changed.
- Hooks / services / types: none.
- Navigation / APIs / backend: none.

## Dependencies and risks
- Packages: none. Native / dev build needed: no.
- Risks:
  - **Wrong trigger paths.** `showVendor` is also called by save, issue and ImportSummary. Mitigation: change only the queue `onPreview` prop and the open branch of `onToggleEdit`. Do not change `showVendor` in `use-vendor-workspace`. ACs cover save and the checkbox.
  - **Checkbox inside the row Pressable.** A checkbox press must not count as a row press. It does not today, because the inner Pressable takes the responder. QA checks this on web.
  - **Content swaps mid-turn.** The new vendor's data renders as the turn starts, so the first half of the turn shows the new vendor's back. This is acceptable and matches how a manual flip renders.
  - **Existing tests.**
    - card-auto-flip AC11 (`VendorRegistrationScreen.test.tsx` ~1262) presses Bravo's row while the front is showing and only then turns to the back. It stays green.
    - The "Save persists…" test (~458-492) flips by hand and saves. Save does not change the side, so it stays green.
    - Check both are still passing.
  - **Test order.** The `add dialog preview` describe mutates data and runs last. Put the new describe before it, and do not save in it.

## Implementation steps
1. **Screen wiring** (`VendorRegistrationScreen.tsx`):
   - Add `const onSelectVendor = useCallback((id: string) => { setCardSide('front'); showVendor(id); }, [showVendor]);`. Declare it after the `cardSide` state.
   - Pass `onPreview={onSelectVendor}` to `BatchQueue`.
   - In `onToggleEdit`'s open branch, call `setCardSide('front')` next to `showVendor(id)`. `setCardSide` is a stable setter, so it needs no new dependency. Move the `cardSide` `useState` above `onToggleEdit` if needed for declaration order.
   - Update the `cardSide` comment: "reset to the front when a queue row is selected or its editor opens; kept on save, close and other preview changes."
   - Do not touch the toast or save code, or `styles.ts`.
2. **Tests** (`__tests__/VendorRegistrationScreen.test.tsx`, new `describe('queue select flips to front')`, placed before `add dialog preview`):
   - Reuse the `rotation()`, `showing()`, `finishFlip()` and `oneFrame()` helpers. Copy them from `card auto-flip` or hoist them.
   - Cover QF1-QF9.
3. **Verification:**
   - Run `npx jest`, `npx tsc --noEmit` and `npx expo lint` from `citypass-portal/`.
   - Do browser QA on `/vendors` with the dev server and Firebase emulators, at 1440 px (two columns) and 375 px (preview above the queue). Check QF1-QF10, including OS/browser reduced motion.

## Acceptance criteria
- **QF1** Given the page preview shows the back (by the flip button, a card click or auto-flip), when the officer presses a different queue row, then the preview shows that vendor and turns to the front with a single ~450 ms Y-axis turn. Rotation goes from 180° to 0° through intermediate values, and the flip button then reads "Show back of card" with the hint "Showing front".
- **QF2** Given the preview shows the back of vendor A, when the officer presses vendor A's own (already selected) row, then the card turns to the front.
- **QF3** Given the preview shows the front, when the officer presses any queue row, including the selected one, then no animation starts: rotation stays at 0° with no frames of motion.
- **QF4** Given the preview shows the back, when the officer opens a row's editor with the Edit toggle (pointer, or keyboard Enter/Space on the focused toggle), then the preview shows that vendor's front with the turn. Collapsing the open editor with its toggle does not change the side.
- **QF5** Given a row's editor was opened (front showing), when the officer focuses or changes an emergency-contact field, then the card still auto-flips to the back (card-auto-flip AC1/AC2 unchanged). When the officer then presses that row's summary, the card turns to the front.
- **QF6** Given reduced motion is on (`prefers-reduced-motion` / OS setting), when QF1, QF2 or QF4 happens, then the side switches to the front instantly, with rotation at 0° after one frame and no tween.
- **QF7** Given the preview shows the back, when the officer toggles a row checkbox or "Select all", types in the queue search, or saves in the row editor, then the side does not change.
- **QF8** Given the Add Vendor dialog is open with its preview on the back, the dialog preview's side is unchanged by anything in this feature. Closing the dialog does not change the page preview's side.
- **QF9** Given a selection flips the card, then keyboard focus does not move: it stays on the pressed control (Edit toggle or checkbox), or where it was for a pointer row press. Nothing scrolls to the preview, the flip button gets no `autoFocus`, and its focusability is unchanged.
- **QF10** Rule (code / scope):
  - Only `VendorRegistrationScreen.tsx` and its screen test change.
  - `IdCardPreviewPanel`, `BatchQueue/*`, `AddVendorDialog/*`, `card-side-fields.ts`, `use-vendor-workspace` and `styles.ts` are untouched.
  - `onSaved`, `onIssued` and `ImportSummary` still call `showVendor` directly.
- **QF11** `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass. New tests cover QF1-QF9, and the existing `card auto-flip` and "Save persists…" tests pass unchanged.

## Expected changed files
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx` (new describe; existing tests unchanged)

Not expected to change: `IdCardPreviewPanel/*` (including `card-side-fields.ts`), `BatchQueue/*`, `VendorEditPanel/*`, `VendorFormFields/*`, `AddVendorDialog/*`, `ImportSummary/*`, `src/hooks/use-vendor-workspace.tsx`, `VendorRegistration/styles.ts`, `packages/*`, and anything in `citypass-backend/`.

---

## Amendment A: scope update after BUG-1 (2026-11-30)
- QF10 and "Expected changed files" now also include `src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`. The BUG-1 fix (fix-report cycles 1–2) replaces the panel's wall-clock `withTiming` turn with a frame-stepped `withFlipTurn` (same 450 ms duration and easing at normal frame rates; each frame step is capped at 50 ms). The change does not alter the panel's API. It also applies to the Add Vendor dialog preview.
- Accepted trade-off: below 20 fps (throttled or background tabs) the turn takes longer than 450 ms instead of being skipped.
