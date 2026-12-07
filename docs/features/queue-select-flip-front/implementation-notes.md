# Implementation notes: queue-select-flip-front

- **Date:** 2026-11-30
- **Plan:** `feature-plan.md` (QF1–QF11), with the plan defaults for Q1 (re-selecting the selected row flips to the front), Q2 (ImportSummary "View vendor" and Add-dialog issue do not change the side) and Q3 (opening the editor with the Edit toggle shows the front).

## Files changed
- `src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`
  - Moved the `cardSide` `useState` above `onToggleEdit`, so it is declared before it is used, and updated its comment.
  - Added `onSelectVendor(id)`, which calls `setCardSide('front')` and then `showVendor(id)`. It is passed to `BatchQueue` as `onPreview`.
  - `onToggleEdit`: the open branch calls `setCardSide('front')` before `showVendor(id)`. The collapse branch is unchanged.
  - `onSaved`, `onIssued` and `ImportSummary onViewVendor` still call `showVendor` directly.
- `src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`
  - New `describe('queue select flips to front')` with 11 tests, placed before `add dialog preview`.
  - Existing tests are unchanged: the diff only adds lines.

Not changed: `IdCardPreviewPanel/*`, `BatchQueue/*`, `AddVendorDialog/*`, `VendorEditPanel/*`, `ImportSummary/*`, `card-side-fields.ts`, `use-vendor-workspace`, `styles.ts`, `packages/*`, `citypass-backend/` and `citypass/`. The account menu, role refresh and vendor dialog preview code is not touched.

## Tests added (QF1–QF9)
- **QF1**
  - Back by the flip button, then a press on another row: the preview shows the new vendor. Rotation is between 90 and 180 at 25 % of the turn, between 0 and 90 at 75 %, and 0 at the end. The button reads "Show back of card" with the hint "Showing front".
  - The same check after a card press and after an editor auto-flip.
- **QF2** Back, then a press on the already selected row: it turns to the front.
- **QF3** Front, then presses on the selected row and on other rows: rotation stays 0 during the flip duration.
- **QF4** Back, then the Edit toggle opens a row: it turns to the front. Back again, then the toggle collapses the row: the side stays on the back. Reopening the row turns it to the front.
- **QF5** An opened editor still auto-flips on Contact Person focus. A press on that row's summary turns it to the front, and the next emergency-field change turns it back.
- **QF6** With reduced motion, a press on another row, a press on the selected row and the Edit toggle each give rotation 0 after one frame (3 cases).
- **QF7** Back, then each of these keeps the side and the previewed vendor: a row checkbox (twice), "Select all rows" (on and off), typing in queue search and clearing it, and Save in the row editor.
  - Save uses a stubbed `vendorService.update` that returns the stored vendor, so the shared fake is not changed.
- **QF8** Page card on the back, then the Add dialog opens and its own preview flips to the back. The page side is unchanged, and it is still on the back after Cancel closes the dialog.
- **QF9** After a flip caused by the Edit toggle or a row press:
  - the Edit toggle and the checkbox are the same host instances, so they are not remounted and keep focus
  - the flip button's `focusable` is unchanged and it has no `autoFocus`.

**Sanity check:** with the original screen and the new tests, 10 of the 11 new tests fail. QF3 and the QF8 guard pass either way because they test that nothing changes. With the change, all pass.

## Commands and results (run from `citypass-portal/`)
| Command | Result |
|---|---|
| `npx jest src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx` | 69 / 69 passed, including `card auto-flip` AC11 and "Save persists…" |
| `npx jest` (full) | 66 suites, 694 / 694 tests passed |
| `npx tsc --noEmit` | exit 0, no errors |
| `npx expo lint` | exit 0, no warnings or errors |

Backend was not changed, so no backend build was run. Nothing was deployed or committed. The dev server on :8092 was not touched.

## Deviations
- **QF7 save uses Charlie, not Bravo.** An earlier test in the file ("emulators on: a past expiry…") leaves Bravo with a past expiry, so the editor rejects a Bravo save on validation. Charlie has a valid 2028 expiry. The save is stubbed so no data changes, as the plan asks ("do not save in it").
- The `cardSide` state moved up in the component. The plan allows this ("Move the `cardSide` `useState` above `onToggleEdit` if needed"). Hook order is still unconditional.
- QF9 "nothing scrolls to the preview" is covered by code inspection: no `scrollTo` or `scrollIntoView` was added. It cannot be observed in Jest, so it is left to browser QA.

## Browser QA checklist (`/vendors`, dev server + Firebase emulators)
Run at 1440 px (two columns) and at 375 px (preview above the queue).

- [ ] **QF1**
  - Flip the page card to the back with the flip button, then click a different queue row: the preview shows that vendor and makes one ~450 ms Y-axis turn to the front.
  - Repeat with the back reached by clicking the card, and by focusing an emergency-contact field in an open editor.
- [ ] **QF2** Back showing, click the already selected row: it turns to the front.
- [ ] **QF3** Front showing, click any row, including the selected one: no motion.
- [ ] **QF4**
  - Back showing, click an Edit toggle (pencil): that vendor's front shows with the turn.
  - Repeat from the keyboard: Tab to the toggle, then press Enter, and also Space.
  - Collapse the open row with its toggle while on the back: it stays on the back.
- [ ] **QF5** In an open editor, focus Contact Person: it turns to the back. Click that row's summary: it turns to the front. Type in Contact Person: it turns to the back again.
- [ ] **QF6** Turn on OS or browser reduced motion (DevTools > Rendering > `prefers-reduced-motion: reduce`). QF1, QF2 and QF4 switch instantly, with no tween.
- [ ] **QF7**
  - Back showing, click a row checkbox: it must not count as a row press, and the side stays on the back.
  - The same for "Select all", typing in search and clearing it, and saving in the row editor.
  - Print Selected and paging also do not change the side.
- [ ] **QF8** Page card on the back, open Add vendor, flip the dialog card, then close the dialog: the page card is still on the back. The dialog preview reopens on its front, unchanged behaviour.
- [ ] **QF9**
  - After a keyboard Edit toggle or a checkbox, focus stays on that control. A pointer row press leaves focus where it was.
  - The page does not scroll to the preview, especially at 375 px where the preview is above the queue.
  - The flip button gets no focus ring.
- [ ] **Regression**
  - Card auto-flip in the row editor still works.
  - The account menu, role refresh and Add-dialog preview behave as before.
