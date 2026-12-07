# Feature plan: card-auto-flip

- **Date:** 2026-11-27
- **Scope:** web portal first (Vendor Registration screen). Native renders the same components; native testing is deferred (portal testing is web-first).
- **Related plans:** `docs/features/id-card-flip/feature-plan.md` (flip animation, floating flip button, Amendment A), `docs/features/id-card-back/feature-plan.md` (back content, emergency contact fields).

## Request
The user said: "Please fix and improve. When editing the Emergency Contact while showing Printed Card on front, please call the function flip at once to the back. Likewise from back portion then editing front details, flip back to front."

In the inline row editor on the Vendor Registration screen, when the officer starts editing a field that is printed on the other side of the card from the one the "Printable ID Card Preview" is showing, the preview turns to that side straight away, using the existing flip animation. Fields printed on neither side leave the card as it is. The floating flip button and click-to-flip keep working.

## What each side prints (from the components)
Taken from `src/components/IdCard/IdCard.tsx`, `src/components/IdCardBack/IdCardBack.tsx` and the helpers in `src/utils/id-card-html.ts`:

| Card data | Front (`IdCard`) | Back (`IdCardBack`) |
|---|---|---|
| `vendorId` | ID NO (not editable in the form) | – |
| `fullName` | name (upper case), initials avatar, a11y label | a11y label only (not printed) |
| `associationName` / `associationCode` | association line (`cardAssociation`) | terms of use bullets (`cardTerms`) |
| `businessType` | gold line (`cardBusinessType`) | – |
| `expiryDate` | "Valid Until", QR placeholder ("New QR is generated when you save") | – |
| `photoUri` | photo frame | – |
| `qrToken` | QR tile | – |
| `emergencyContactName/Address/Number` | – | emergency block (`cardEmergencyContact`) |
| fixed text (titles, signatories) | yes | yes |

The form fields are mapped to sides like this. It goes in one constant (step 1) and is checked against `VendorFormField` at compile time:

| `VendorFormField` | testID suffix | Side |
|---|---|---|
| `fullName` | `-name` | front |
| `associationCode` | `-association` | front (also in the back's terms, see Q3) |
| `businessType` | `-business-type` | front |
| `expiryDate` | `-expiry` | front |
| `businessAddress` | `-business-address` | none |
| `contactNumber` | `-phone` | none |
| `sex` | `-sex` | none |
| `birthDate` | `-birth-date` | none |
| `civilStatus` | `-civil-status` | none |
| `birthPlace` | `-birth-place` | none |
| `residentialAddress` | `-residential-address` | none |
| `registeredBarangay` | `-barangay` | none |
| `emergencyContactName` | `-emergency-name` | back |
| `emergencyContactNumber` | `-emergency-number` | back |
| `emergencyContactAddress` | `-emergency-address` | back |
| photo (Upload / Replace / Remove in `PhotoPickerRow`) | – | front |

## Decisions (defaults; see open questions)
- **D1 Trigger: focus, plus change.**
  - Text fields (`TextField`) flip on **focus**, so the card turns "at once" when the officer clicks or tabs into the field, before typing. The officer then sees the side being edited as they type.
  - Every field also flips on **change** (the shared `set(field)` wrapper in `VendorFormFields`). This covers controls without a focus event: the association `SelectField` (on choosing an option), the sex `SegmentedControl` (maps to none, so no-op), and changes without focus such as browser autofill and RNTL `changeText`. If the officer flips the card by hand while a field is focused, the next keystroke turns it back to that field's side. That matches the request ("editing front details, flip back to front").
  - `DateField` (expiry) flips on **focus** (a new optional `onFocus` prop, step 2) and on change.
  - Photo: **pressing** Upload/Replace Photo or Remove flips to the front straight away, even if the file picker is then cancelled. Harmless, and it is "at once".
  - Calling the same side again does nothing (React bails out when the state is unchanged, and the panel's effect returns early when `rotation === target`), so a change event on every keystroke costs nothing and never restarts the animation.
- **D2 Architecture: optionally controlled side.**
  - `IdCardPreviewPanel` gets optional props `side?: CardSide` and `onSideChange?: (side: CardSide) => void`.
  - When `side` is passed the panel is controlled: the flip button and card press call `onSideChange(next)`. When `side` is not passed it keeps its own `useState('front')`, so existing panel tests and any other use keep working unchanged.
  - The rotation effect stays keyed on the resolved side, so it does not matter where the change came from: auto, button or card press all run the same animation and respect reduced motion.
  - `VendorRegistrationScreen` owns `cardSide` state (default `'front'`) and passes it to the panel.
  - The panel stays the single place that animates. There is no imperative ref or "requested side" signal, because a controlled value cannot loop: an effect sets the shared value only when the target differs.
- **D3 Event path.**
  - `VendorFormFields` gets an optional `onFieldEdit?: (field: VendorFormField) => void`.
  - `VendorEditPanel` gets an optional `onCardSideRequest?: (side: CardSide) => void`. It maps fields through the constant, passes `onFieldEdit` down, and calls `onCardSideRequest('front')` from the photo actions.
  - The screen passes `onCardSideRequest` and applies it only while the preview shows the vendor being edited (`isEditingPreview`). If the officer previews another row while editing, that other vendor's card is not flipped.
- **D4 Add Vendor dialog: no auto-flip.** The preview does not show the Add Vendor form's values: `previewData` is built from `editForm` only, and the dialog is a modal over the screen. `RegistrationForm` does not pass `onFieldEdit`, so the Add flow behaves as it does today. See Q2.
- **D5 Focus is never moved.** Auto-flip only changes the state and the shared value. It does not focus, scroll to or announce the preview, and it does not change the flip button's focusability. Focus, caret and selection stay in the input. Screen readers already hear the change through the flip button's label and hint ("Show front of card" / "Showing back") the next time they reach it. No live-region announcement is added (see Q4).
- **D6 Persistence of the side:**
  - The side stays as it is when the edit panel opens, closes or is cancelled, and when the previewed vendor changes. That is today's behaviour, because the panel stays mounted.
  - Saving does not change the side.

## Open questions (with defaults used by this plan)
- **Q1 Focus or first change?** Default: focus for text and date fields, plus change for all fields (D1). Alternative: change only, so tabbing through the form never turns the card.
- **Q2 Should the Add Vendor dialog drive the preview?** Default: no. The preview does not show the draft and the dialog covers it. If the user wants a live draft preview inside the dialog, that is a separate feature.
- **Q3 The association appears on both sides** (front line and back terms). Default: front, because that is where it is primary and the user lists it as a front detail. Alternative: none, so the card does not turn.
- **Q4 Announce auto-flips to screen readers?** Default: no. That would be noisy on every focus, and the flip button's label already reflects the side.
- **Q5 Should `fullName` count as back?** No. The back does not print it; it is only in the back's accessibility label.

## Architecture notes
- Reuses:
  - `IdCardPreviewPanel` (its rotation effect, `FLIP_DURATION_MS`, `useReducedMotion`, the `FlipButton` and `CardFace` hidden-face handling)
  - `CardSide`
  - `VendorFormFields`' `set(field)` wrapper
  - `TextField`'s existing `onFocus` passthrough
  - `VendorFormField` (`src/utils/validation.ts`)
- New:
  - `src/screens/vendors/VendorRegistration/IdCardPreviewPanel/card-side-fields.ts`:
    - `CARD_SIDE_BY_FIELD: Readonly<Record<VendorFormField, CardSide | null>>`. A `Record` over the field union makes TypeScript reject a new form field until it is mapped.
    - `PHOTO_CARD_SIDE: CardSide = 'front'`
    - `cardSideForField(field)`
  - It is exported from `IdCardPreviewPanel/index.ts`.
- No new packages, no native modules, no new Expo APIs. The plan uses React Native core `TextInput.onFocus` (already used by `TextField`), Reanimated 4.7.1 (`withTiming`, `useReducedMotion`, already used), and DOM `onFocus` on the web date `<input>`. Expo SDK is `~58.0.26`. If the developer touches any Expo API beyond this, they must check `https://docs.expo.dev/versions/v58.0.0/` first, as `AGENTS.md` requires.

## Affected areas
- Screens: `VendorRegistrationScreen` (owns `cardSide`, wires the panel and the edit panel).
- Components:
  - `IdCardPreviewPanel` (optionally controlled `side`)
  - `VendorFormFields` (`onFieldEdit` on focus and change)
  - `VendorEditPanel` (passes the callback through, photo actions)
  - `packages/ui` `DateField` (optional `onFocus`, web and native)
- Hooks / services / types: new constant module. `VendorFormField` and `CardSide` are reused. No hook or service changes.
- Navigation: none.
- APIs / backend: none.

## Dependencies and risks
- Packages: none.
- Native / dev build needed: no.
- Risks:
  - **Concurrent uncommitted work.** `vendor-edit-save-state` has uncommitted changes in `VendorRegistrationScreen.tsx`, `styles.ts`, `VendorEditPanel` and `BatchQueue`. The user may be hand-editing `VendorRegistration/styles.ts` (toast width).
    - This feature must **not** touch `styles.ts`, `BatchQueue`, or the toast and save code.
    - Edits to `VendorRegistrationScreen.tsx` and `VendorEditPanel.tsx` stay small and additive: one state hook, props on two JSX elements, one new optional prop, and three call sites.
    - The developer applies them on top of the working tree as it is. Do not stash, revert or reformat those files.
  - **Animation churn.** Focus and change events fire often. Mitigation: request a side only when the mapping is non-null, and rely on the same-value bailout plus the existing `rotation.get() === target` guard. Tabbing quickly across front and back fields retargets `withTiming` mid-turn. That is acceptable: it settles on the last field's side with no loop.
  - **Focus loss on re-render.** Lifting state re-renders the screen on a side change, about once per side switch. `TextInput` keeps focus because its tree is stable; no keys change. An AC verifies it on web.
  - **Web date input.** The `<input type="date">` focus event fires on click and on Tab. Opening the browser calendar must still work after the flip, which it does because no element is re-mounted.
  - **One-column layout** (preview above the queue): the card may flip while scrolled out of view. That is harmless; no scrolling is added.
  - **Reduced motion.** It is handled by the existing effect for every source of change, and an AC covers auto-flip with reduced motion on.
  - **Conflicting tests.** In the existing screen test "Save persists…" (around lines 458-481), the officer changes the name and expiry while the front shows, presses "Show back of card", types the emergency fields, then presses "Show front of card". That sequence still works: every edit happens on its own side, and the manual presses toggle as before. Check it stays green.

## Implementation steps
1. **Mapping constant.**
   - Add `IdCardPreviewPanel/card-side-fields.ts` with `CARD_SIDE_BY_FIELD`, `PHOTO_CARD_SIDE` and `cardSideForField`, exactly as in the mapping table, with a comment pointing at `IdCard` and `IdCardBack` as the source of truth.
   - Export it from `IdCardPreviewPanel/index.ts`.
   - Unit test in `__tests__/card-side-fields.test.ts`: every key of `VendorFormValues` is mapped; the emergency fields map to back; name, association, business type and expiry map to front; the personal and contact fields map to null.
2. **`DateField` `onFocus`.**
   - Add optional `onFocus?: () => void` to `packages/ui/src/DateField/types.ts`.
   - Web: call it in the `<input>` `onFocus` alongside `setFocused(true)`.
   - Native: pass it to `TextField` `onFocus`.
   - Extend `packages/ui/src/__tests__/DateField.test.tsx` to show it fires on focus.
3. **Optionally controlled `IdCardPreviewPanel`.**
   - Add `side?: CardSide` and `onSideChange?: (side: CardSide) => void`.
   - Resolve `const current = side ?? internalSide`.
   - `flip` computes the next side from `current` and calls `onSideChange?.(next)`, and updates the internal state only when uncontrolled.
   - The rotation effect, `FlipButton` and `CardFace` use `current`.
   - Existing panel tests must pass unchanged. Add controlled-mode tests:
     - a prop change animates (full turn with motion, instant with reduced motion)
     - the button calls `onSideChange` with the opposite side
     - re-rendering with the same `side` starts no animation (rotation stays at rest)
4. **`VendorFormFields` `onFieldEdit`.**
   - Add an optional `onFieldEdit?: (field: VendorFormField) => void`.
   - Call it inside `set(field)` before `form.setField`, so every control reports changes.
   - Add `onFocus={() => onFieldEdit?.(field)}` to every `TextField`, and `onFocus` to the `DateField`.
   - Nothing changes when the prop is omitted (the Add dialog).
5. **`VendorEditPanel` side requests.**
   - Add optional `onCardSideRequest?: (side: CardSide) => void`.
   - Pass `onFieldEdit={(f) => { const s = cardSideForField(f); if (s) onCardSideRequest?.(s); }}` to `VendorFormFields`.
   - Call `onCardSideRequest?.(PHOTO_CARD_SIDE)` at the start of `pick` and in `onReset`.
   - Do not touch the save, toast or `activeVendorId` logic.
6. **Screen wiring.**
   - In `VendorRegistrationScreen`, add `const [cardSide, setCardSide] = useState<CardSide>('front')`.
   - Pass `side={cardSide}` and `onSideChange={setCardSide}` to `IdCardPreviewPanel`.
   - Pass `onCardSideRequest` to `VendorEditPanel`. It calls `setCardSide(side)` only when `isEditingPreview` is true. Use a `useCallback` that reads `isEditingPreview`; it must not be stale across preview changes.
   - Do not touch toast or save code, or `styles.ts`.
7. **Screen tests** (`__tests__/VendorRegistrationScreen.test.tsx`, new `describe('card auto-flip')`):
   - focus or change on an emergency field flips the front to the back
   - a front field (name, business type, expiry, association select, photo Upload/Remove) flips the back to the front
   - none-fields keep the side
   - no flip while already on the right side
   - no auto-flip when the preview shows another vendor
   - no auto-flip from the Add Vendor dialog
   - the manual flip button still toggles after an auto-flip
   - the input keeps focus
   - reduced motion is instant (mock `useReducedMotion` as the panel test does)
8. **Verification:**
   - Run `npx jest`, `npx tsc --noEmit` and `npx expo lint` from `citypass-portal/`.
   - Do a web smoke test on the dev server with the Firebase emulators. Follow the steps in the ACs at 1440 px and 375 px.

## Acceptance criteria
- **AC1** Given the row editor is open for the previewed vendor and the preview shows the front, when the officer focuses (clicks or tabs into) Contact Person (`edit-emergency-name`), then the card turns to the back straight away (a single ~450 ms Y-axis turn) before any text is typed. The flip button then reads "Show front of card" with the hint "Showing back".
- **AC2** Same as AC1 for Contact Person's Number (`edit-emergency-number`) and Contact Person's Address (`edit-emergency-address`), on focus and on change.
- **AC3** Given the preview shows the back, when the officer focuses or changes Vendor Full Name (`edit-name`), Type of Business (`edit-business-type`) or Accreditation Expiry Date (`edit-expiry`, the web date input), then the card turns to the front.
- **AC4** Given the preview shows the back, when the officer chooses an association in the Association select (`edit-association`), then the card shows the front once the option is chosen.
- **AC5** Given the preview shows the back, when the officer presses Upload/Replace Photo or Remove in the edit panel, then the card turns to the front.
- **AC6** Given either side is showing, when the officer focuses or changes Business Address, Contact Number, Sex, Date of Birth, Civil Status, Place of Birth, Residential Address or Registered Barangay, then the side does not change.
- **AC7** Given the card already shows the side a field belongs to, when the officer focuses or types in that field, then no animation starts: rotation stays at rest at 0° or 180°, with no frames of motion. Typing several characters never makes the card wobble or turn.
- **AC8** Given an auto-flip happens, then keyboard focus, caret and selection stay in the input the officer is editing. Typing continues without another click, and Tab goes to the next form field, not to the flip button.
- **AC9** Given reduced motion is on (OS or browser `prefers-reduced-motion`), when any auto-flip fires, then the side switches instantly with no tween, as with a manual flip.
- **AC10** Given an auto-flip has happened, when the officer presses the floating flip button or clicks the card, then it toggles to the other side as before. After that, editing a field turns the card to that field's side again.
- **AC11** Given the officer is editing vendor A but previews vendor B (row press), when they focus or change any field in A's editor, then B's card does not change side.
- **AC12** Given the Add Vendor dialog is open, when the officer edits any field including the emergency contact, then the preview card's side does not change. The dialog behaves exactly as before.
- **AC13** Rule (code): the field-to-side mapping lives in one constant, `CARD_SIDE_BY_FIELD`, typed `Record<VendorFormField, CardSide | null>`, so adding a form field without mapping it fails `tsc`. Its values match the mapping table above, and a unit test covers every field.
- **AC14** Rule (code): `IdCardPreviewPanel` works uncontrolled when `side` is not passed, and all existing `IdCardPreviewPanel.test.tsx` tests pass without edits. In controlled mode, the button and card press call `onSideChange` with the opposite side and do not change side by themselves.
- **AC15** Rule (code / scope): no changes to `src/screens/vendors/VendorRegistration/styles.ts`, `BatchQueue/`, or the toast or save logic in `VendorRegistrationScreen.tsx` and `VendorEditPanel.tsx`. The diff to the in-progress `vendor-edit-save-state` files is additive only.
- **AC16** Printing (single and Print Selected), Full Pass View and live preview content are unchanged, and print still outputs both sides whichever side is showing.
- **AC17** `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass. New tests cover AC1-AC12, and the existing screen test "Save persists…" still passes.

## Expected changed files
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/card-side-fields.ts` (new)
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/index.ts`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorFormFields/VendorFormFields.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorEditPanel/VendorEditPanel.tsx` (additive; file has unrelated in-progress changes)
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx` (additive; file has unrelated in-progress changes)
- `citypass-portal/packages/ui/src/DateField/types.ts`
- `citypass-portal/packages/ui/src/DateField/DateField.web.tsx`
- `citypass-portal/packages/ui/src/DateField/DateField.tsx`
- `citypass-portal/packages/ui/src/__tests__/DateField.test.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/card-side-fields.test.ts` (new)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/IdCardPreviewPanel.test.tsx` (new controlled-mode tests only; existing tests unchanged)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx` (new `card auto-flip` block)

Not expected to change: `VendorRegistration/styles.ts`, `BatchQueue/*`, `AddVendorDialog/*`, `RegistrationForm/*`, `PhotoPickerRow/*`, `src/components/IdCard*`, `src/utils/id-card-html.ts`, and anything in `citypass-backend/`.
