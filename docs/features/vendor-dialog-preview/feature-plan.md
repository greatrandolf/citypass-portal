# Feature plan: vendor-dialog-preview

- **Date:** 2026-11-30
- **Scope:** web portal first (`/vendors`, the "New Vendor Registration" dialog, plus the two form fields shared with the row editor). Native renders the same components; native testing is deferred (portal testing is web-first).
- **Related plans:** `card-auto-flip` (field-to-side mapping, controlled `IdCardPreviewPanel`), `id-card-flip` (flip animation and button), `id-card-back` (back content), `vendor-editing` (row editor), `expiry-calendar` (`DateField`).
- **Verification:** browser QA by the orchestrator, plus `npx jest`, `npx tsc --noEmit` and `npx expo lint` from `citypass-portal/`. No backend change is planned, so there are no backend tests (see "Backend findings"). No deploys or commits.

## Request
The user sent a screenshot of the "New Vendor Registration" dialog and asked for three things:

1. "make it wider and should also include the printed ID Card preview with auto flip if entering value". Widen the dialog on desktop. Show the printable ID card preview inside it: beside the form on wide screens, stacked on narrow ones. The preview updates live as the officer types and turns to the side that prints the field being edited.
2. "birthdate please make it date picker similar to expiry". Date of Birth uses the same `DateField` as Accreditation Expiry Date. It stays optional and clearable, blocks future dates, and keeps the stored `YYYY-MM-DD` format.
3. Civil Status becomes a dropdown: Not set, Single, Married, Widowed, Separated, Annulled. Legacy free-text values must still display and save, and the XLS import must keep working.

## Findings from the code

### Does the Edit vendor form share this form?
- There is no Edit vendor *dialog*. Editing is the inline row editor in the queue (`VendorEditPanel`). Its preview is the page's "Printable ID Card Preview", which already updates live and auto-flips (`card-auto-flip`).
- The row editor and the Add dialog both render **`VendorFormFields`**. So:
  - **Items 2 and 3 (Date of Birth picker, Civil Status dropdown) apply to both** the Add dialog (`input-*` test IDs) and the row editor (`edit-*` test IDs). This is automatic and intended.
  - **Item 1 (wider dialog, in-dialog preview) applies to the Add dialog only.** The row editor has no dialog to widen, and it already drives the page preview. It is not changed.

### What each side of the card prints
These are the current `IdCard` / `IdCardBack` contents, and the mapping in `IdCardPreviewPanel/card-side-fields.ts` (`CARD_SIDE_BY_FIELD`):

| Field(s) | Printed on | Auto-flip |
|---|---|---|
| Full Name, Association, Type of Business, Accreditation Expiry, photo | front | front |
| Emergency contact name / number / address | back | back |
| Business Address, Contact Number, Sex, Date of Birth, Civil Status, Place of Birth, Residential Address, Registered Barangay | **neither side** | no change |

The back prints only the emergency contact, the association's terms and the fixed signatory. **The personal details are not printed on either side.** See Q1: this plan keeps the existing mapping, so editing a personal detail leaves the card on its current side. That is also how the row editor behaves today (`card-auto-flip` AC6).

### Backend findings (`citypass-backend/functions/src/`)
- `lib/validation.ts` `validateVendorFields` (used by `issueVendor` and `updateVendor`) checks `civilStatus` **only for length (≤ 40 after `cleanText`)**. `prepareImportRow` (XLS import) does the same. There is no allow-list, so any dropdown value and any legacy text is accepted. **No backend change is needed.**
- `birthDate` must be empty or a real past `YYYY-MM-DD` (`checkBirthDate`), on create, on update and on import (where invalid dates are stored empty with a warning). So stored birth dates are always ISO or null. The portal's import parser (`utils/association-sheet.ts` `normalizeBirthDate`) agrees.
- XLS import stores civil status as typed in the sheet, for example `SINGLE` or `MARRIED` (see `xls-import.web.test.ts`). The portal's `validateVendorForm` also checks only the length. Search (`utils/vendor-search.ts`) is case-insensitive.

## Decisions (defaults; see open questions)
- **D1 Layout of the Add dialog by window width** (`useBreakpoint`; the dialog is a full-window `Modal`, so window width applies):

  | Window | Dialog | Preview | Form |
  |---|---|---|---|
  | ≥ 1200 (e.g. 1440) | centered, `maxWidth` 1200 | beside the form, right pane 400 px | two columns |
  | 1024–1199 (e.g. 1024 → 976 px wide) | centered, fills the window minus the 24 px overlay padding | beside the form, right pane 340 px | two columns |
  | 640–1023 | centered, `maxWidth` 760 (unchanged) | stacked above the form, card max 360 px, centered | two columns |
  | < 640 (375, 320) | full-screen (unchanged) | stacked above the form, full width | one column |

  The side-by-side breakpoint is `Breakpoints.sidebar` (1024). The screen passes it as a new `previewBeside` prop. At 1440 the form pane stays about 750 px, which is today's dialog width, so the form does not get cramped. The "wider" space goes to the preview.
- **D2 Scrolling ("sticky" preview).**
  - Wide: `Dialog` gets an optional `aside` slot. It is rendered beside the scrolling body, outside it, in its own `ScrollView`, with a left border in `theme.outlineVariant`. The form scrolls on its own and the preview stays in place; this works on native too and needs no CSS `position: sticky`. If the preview is taller than the dialog body (e.g. 1024×768), the aside scrolls by itself.
  - Narrow: the preview is the first block in the dialog body and scrolls away with the form. It is not sticky, because a portrait card would take more than half of a 375 px screen. See Q2.
- **D3 Preview content (live draft).** A pure helper, `draftCardData(values, photoUri, nextId, associations)`, builds `IdCardData`:
  - `vendorId` = the next ID (`nextId`), or `—` while it loads or when no IDs are left
  - `fullName`, `businessType`, `expiryDate` and the emergency fields as typed
  - `associationName` looked up from `associations` by code (`''` when not found), `associationCode` as chosen
  - `photoUri` from the form
  - `qrToken: null`, so the card shows the existing `QR_PLACEHOLDER_TEXT` ("QR is generated when the ID is issued")

  The status badge uses `getExpiryStatus(values.expiryDate, new Date())`, as the page does.
- **D4 Preview panel in the dialog.** Reuse `IdCardPreviewPanel` unchanged in behaviour, with these additions:
  - `onPrint` and `onOpenPass` become optional. When neither is passed, the Print and Full Pass View buttons are not rendered (a draft cannot be printed with a QR or opened).
  - A new optional `testIDPrefix` (default `id-card`, so the page's IDs do not change). The dialog uses `add-preview`, so its panel-level test IDs (`add-preview-panel`, `add-preview-flip`, `add-preview-front`, `add-preview-back`, `add-preview-sides`, `add-preview-status`) do not clash with the page preview, which stays mounted behind the modal.
  - `compactCard` is `true` in the dialog (photo 120 px).
- **D5 Auto-flip in the dialog.**
  - `AddVendorDialog` owns `const [cardSide, setCardSide] = useState<CardSide>('front')` and passes `side` / `onSideChange` to its panel (controlled mode, as on the page).
  - `RegistrationForm` gets optional `onCardSideRequest?: (side: CardSide) => void`. It passes `onFieldEdit` to `VendorFormFields`, mapping fields through the existing `cardSideForField`, and calls `onCardSideRequest(PHOTO_CARD_SIDE)` from Upload/Replace and Remove photo. This is the same code path as `VendorEditPanel`: focus and change, no focus movement, same-side requests are no-ops, and reduced motion is respected by the panel's existing effect.
  - The side resets to front each time the dialog opens.
  - The page preview's `cardSide` is never changed by the dialog. `card-auto-flip` AC12 still holds for the page card.
- **D6 Date of Birth.** It uses `DateField` (web: `<input type="date">`; native: the existing `YYYY-MM-DD` text fallback) with:
  - label "Date of Birth"
  - `max` = today, local date (`toIsoDate(new Date())`), so the calendar disables future days
  - `min` = `1900-01-01`, a calendar bound only (validation unchanged)
  - helper "Optional"
  - `onFocus`, test ID `*-birth-date`
  - empty by default (unlike expiry, there is no default value)

  To make "clearable" reliable in every browser (Chrome's date input has no clear button), `DateField` gets an optional `clearable` prop. When the value is non-empty and the field is editable, it shows a small text button "Clear", with accessible name "Clear Date of Birth" and test ID `<testID>-clear`, which calls `onChange('')`. Existing validation still rejects a typed future date (`birthDatePast`), and the stored format stays `YYYY-MM-DD` or null.

  If a stored birth date is ever not a valid ISO date (should not happen, see backend findings), the web input would show blank. In that case the field shows `warning` text: "Saved value “<raw>” is not a valid date — pick a date or clear it". The value is untouched until the officer changes it, and Save then shows the existing `birthDateFormat` error.
- **D7 Civil Status dropdown.**
  - New module `src/utils/civil-status.ts`:
    - `CIVIL_STATUS_OPTIONS = ['Single', 'Married', 'Widowed', 'Separated', 'Annulled'] as const`
    - `matchCivilStatus(raw)` returns the option whose name equals `cleanText(raw)` case-insensitively, or `null`
    - `civilStatusChoices(raw)` returns `{ options, selected }` for the `SelectField`:
      - `options` = `''` (label "Not set"), then the five options, then the raw value itself when it is non-empty and matches no option (a **legacy** entry, label `"<raw> (current value)"`)
      - `selected` = the matched option, the legacy raw value, or `''`
  - The field is a `SelectField` with label "Civil Status", placeholder "Not set" and test ID `*-civil-status`. The form value, `toVendorDetails` (trimmed, `''` → null) and both validators are unchanged.
  - **Picking a new option stores its label** (e.g. `Single`). Picking the option that already matches the current raw value (e.g. `Single` when the stored value is `SINGLE`) is a no-op, so a legacy value is never rewritten unless the officer picks a *different* status, and Save stays disabled in the row editor. "Not set" stores `''`, which is saved as null.
  - Legacy values therefore display as follows:
    - `SINGLE` shows as "Single" with a check mark
    - an unknown value such as `LIVE-IN` shows as "LIVE-IN (current value)"
    - either is saved unchanged when other fields are edited
  - XLS import is untouched and keeps storing the sheet's text.
  - `onFieldEdit('civilStatus')` fires on change. It maps to null, so there is no flip.
- **D8 `SelectField` accessibility (small, shared).**
  - Trigger: today it is `role=button` with label, `accessibilityValue` and `expanded` state. The only change is that the empty value reads "Not set" (from `placeholder`) instead of "Not selected" when a placeholder is given.
  - Option sheet: gets `role="radiogroup"` with `aria-label={label}`. Options stay `role=radio` with `checked`.
  - Keyboard (web): Tab / Shift+Tab move through the options, Enter / Space choose one, and Escape closes the sheet.
  - When the sheet closes (by choosing, Escape or the backdrop), focus returns to the trigger. If react-native-web's `Modal` does not already restore it, add a trigger `ref` and `focus()` after close, on web only.
  - Escape inside the sheet must close only the sheet, not the surrounding Add dialog. The association select has the same nesting today; QA checks it (VD24). If Escape reaches the dialog, the fix is in `SelectField` (stop the key event while open), not in `Dialog`.
- **D9 Theming.** No new colours. The dialog, aside border and background, `DateField` (it already sets `colorScheme` for the calendar) and `SelectField` all use `useTheme()` tokens. The card keeps its fixed print colours in both themes.
- **D10 Expo / RN APIs.**
  - No new packages, native modules or Expo APIs. The plan uses only what is already used:
    - React Native `Modal`, `ScrollView` and `Pressable`
    - react-native-web 0.21.4
    - Reanimated 4.7.1 (`useReducedMotion` and `withTiming`, already in the panel)
    - the DOM `<input type="date">` with `min` / `max`
  - The Expo SDK is `~58.0.26`. The planner could not fetch the versioned docs in this session (no web access). If the developer touches any Expo API beyond the above, they must first check `https://docs.expo.dev/versions/v58.0.0/`, as `AGENTS.md` requires.

## Open questions (with defaults used by this plan)
- **Q1 Should personal details turn the card to the back?** The brief says "back fields (personal details, emergency contact …) show the back", but the back does not print any personal detail. Default: keep the existing mapping (personal fields → no flip), because the rule is "show the side that prints the field". Alternative: map the six personal fields to `'back'` in `CARD_SIDE_BY_FIELD`. That is a one-line change per field, but it also changes the row editor and needs `card-auto-flip` AC6 and `card-side-fields.test.ts` updated. **Please confirm with the user.**
- **Q2 Narrow screens:** should the stacked preview be collapsible ("Hide preview"), or sticky? Default: neither. It sits at the top and scrolls away.
- **Q3 Stored casing for new civil status picks:** `Single` (default, matches the labels and the existing validation tests) or `SINGLE` (matches the association workbooks)? Search is case-insensitive either way.
- **Q4 More options?** Philippine forms sometimes also list "Divorced" (Muslim personal law / foreign divorce) or "Live-in". Default: only the five requested; any other existing value shows as a legacy entry.
- **Q5 Should the XLS import normalize civil status** to the five options? Default: no (minimal; the import is unchanged).

## Architecture notes
- Reuses:
  - `IdCardPreviewPanel` (controlled `side` / `onSideChange`, flip animation, reduced motion, flip button)
  - `IdCard` / `IdCardBack`
  - `cardSideForField` / `PHOTO_CARD_SIDE`
  - `VendorFormFields`' `onFieldEdit`
  - `DateField` (with `min` / `max` / `onFocus`)
  - `SelectField`
  - `Dialog`
  - `useBreakpoint` / `Breakpoints`
  - `getExpiryStatus`
  - `QR_PLACEHOLDER_TEXT`
  - `toIsoDate`, `parseIsoDate` and `cleanText`
- New:
  - `src/utils/civil-status.ts` (+ test)
  - `src/screens/vendors/VendorRegistration/AddVendorDialog/draft-card-data.ts` (+ test)

## Affected areas
- Screens: `VendorRegistrationScreen` (passes `previewBeside={hasSidebar}` to `AddVendorDialog`; nothing else).
- Components:
  - `AddVendorDialog` (side state, preview, layout)
  - `RegistrationForm` (`onCardSideRequest`)
  - `VendorFormFields` (Date of Birth → `DateField`, Civil Status → `SelectField`)
  - `IdCardPreviewPanel` (optional actions, `testIDPrefix`)
  - `packages/ui` `Dialog` (`maxWidth`, `aside`)
  - `packages/ui` `DateField` (`clearable`)
  - `packages/ui` `SelectField` (radiogroup, focus return, empty-value text)
- Hooks / services / types: new civil-status util; new draft-card helper. `use-vendor-form`, `validation.ts` and the services are unchanged.
- Navigation: none.
- APIs / backend: none (see Backend findings).

## Dependencies and risks
- Packages: none. Native / dev build needed: no.
- Risks:
  - **Duplicate test IDs.** While the dialog is open, two previews are mounted. Panel-level IDs are prefixed (D4), but the inner `IdCard` / `IdCardBack` IDs (e.g. `id-card-qr`, `id-card-back-contact-name`) stay fixed. Existing screen tests that query those while the dialog is open must be scoped with `within(...)`. Browser QA must also scope `data-testid` queries to `add-vendor-dialog` or to the page. This affects tests only, not production code.
  - **Layout test change.** `VendorRegistrationLayout.test.tsx` "≥ 640 px: the dialog is a centered panel" renders at 1024 and expects `maxWidth: 760`. At 1024 the dialog now has the aside and a wider max width, so update the test to 800 px (still 760) and add 1024 / 1440 cases.
  - **Dialog height.** At 1024×768 the aside may be taller than the body, so it scrolls by itself (D2). The surface keeps `maxHeight: '100%'`; the body row needs `flexShrink: 1, minHeight: 0` so neither pane overflows the surface.
  - **Nested Modal and Escape** (D8), for the civil status and association selects inside the dialog's `Modal`. This is a QA check, with a fix in `SelectField` if needed.
  - **Partial date entry (web).** A half-typed date reports `''` from the browser, so the stored value is empty until the date is complete. This matches expiry today.
  - **Render cost.** The dialog re-renders the preview on every keystroke. `IdCard` is light (no QR for drafts). If typing lags in QA, memoize `draftCardData` on the values. The card's `onLayout` height measurement already exists.
  - **The row editor gets the new controls.** Some existing screen tests type into `edit-birth-date` / `input-birth-date` with `changeText`, and some may set civil status by text. On native/Jest, `DateField` resolves to the text fallback, so `changeText` keeps working. Civil-status tests must switch to pressing the select and an option.
  - **Concurrent work.** Do not touch the page's toast/save code, `VendorRegistration/styles.ts`, `BatchQueue/` or `VendorEditPanel.tsx`.

## Implementation steps
1. **Civil status util.** Add `src/utils/civil-status.ts` (`CIVIL_STATUS_OPTIONS`, `matchCivilStatus`, `civilStatusChoices`, `CIVIL_STATUS_NOT_SET_LABEL = 'Not set'`, `legacyCivilStatusLabel(raw)`). Unit tests in `src/utils/__tests__/civil-status.test.ts`:
   - `SINGLE`, `  married ` and `Widowed` match
   - `LIVE-IN` is legacy
   - `''` → selected `''` with no legacy entry
   - the options order is fixed
2. **`DateField` `clearable`.**
   - Add `clearable?: boolean` to `types.ts`.
   - Web and native render a "Clear" text button (accessible name `Clear <label>`, test ID `<testID>-clear`) when `clearable && editable && value !== ''`. It calls `onChange('')`.
   - Extend `packages/ui/src/__tests__/DateField.test.tsx`: shown only with a value, clears, hidden when not editable, and `max` is passed to the web input.
3. **`SelectField` accessibility** (D8).
   - Add `role="radiogroup"` and `aria-label` on the sheet.
   - The empty-value `accessibilityValue` uses `placeholder` when given.
   - Return focus to the trigger on close (web, only if not already restored).
   - Stop Escape from reaching an outer modal if QA shows it does.
   - Extend `primitives.test.tsx`: a radiogroup named after the label; `''` works as an option ("Not set") and is checked when the value is empty.
4. **`VendorFormFields`.**
   - Replace the Date of Birth `TextField` with `DateField`, as in D6: `max` today, `min` 1900-01-01, `clearable`, helper "Optional", `onFocus={focus('birthDate')}`, warning for a non-ISO stored value.
   - Replace the Civil Status `TextField` with `SelectField`, as in D7: options from `civilStatusChoices(values.civilStatus)`; `onChange` skips a same-match pick, otherwise calls `set('civilStatus')`.
   - Keep the test IDs, `field` widths and the error display. Show `errors.civilStatus` through the `SelectField` `error` prop.
5. **`IdCardPreviewPanel`.** Make `onPrint` / `onOpenPass` optional and hide the actions row when both are absent. Add `testIDPrefix` (default `'id-card'`; `card-status` becomes `${prefix}-status` only when a prefix is passed, so existing IDs do not change). Existing `IdCardPreviewPanel.test.tsx` tests must pass unchanged. Add tests for no actions and prefixed IDs.
6. **Draft card data.** Add `AddVendorDialog/draft-card-data.ts` (D3), with tests in `__tests__/draft-card-data.test.ts`:
   - association name lookup
   - `nextId` undefined / null → `—`
   - `qrToken` null
   - emergency fields passed through
7. **`Dialog` `maxWidth` and `aside`.**
   - Add optional `maxWidth?: number` (default 760) and `aside?: ReactNode`.
   - When `aside` is set and the dialog is not `fullScreen`, render a row: body `ScrollView` (`flex: 1, minWidth: 0`) plus the aside (own `ScrollView`, left border `outlineVariant`, background `surfaceContainerLow`, width from a new `asideWidth?: number`).
   - `fullScreen` ignores `aside` (the caller stacks it).
   - Extend `Dialog.test.tsx`: `maxWidth` applied, aside rendered beside the body, aside ignored in full-screen mode.
8. **`RegistrationForm` side requests.** Add optional `onCardSideRequest` (D5). Map `onFieldEdit` through `cardSideForField`, and request the front from Upload/Replace and Remove photo. Nothing changes when the prop is omitted.
9. **`AddVendorDialog`.**
   - Add the `previewBeside: boolean` prop and `cardSide` state (reset to front when `visible` becomes true).
   - Build the preview from `draftCardData`: `<IdCardPreviewPanel data status isDraft compactCard side onSideChange testIDPrefix="add-preview" />`.
   - When `previewBeside`, pass `maxWidth={1200}`, `aside={preview}` and `asideWidth={width >= Breakpoints.twoColumn ? 400 : 340}`.
   - Otherwise render the preview first in the body: centered, with `maxWidth: 360` at ≥ 640, full width below 640.
   - Pass `onCardSideRequest={setCardSide}` to `RegistrationForm`.
   - Styles go in `AddVendorDialog/styles.ts`.
10. **Screen wiring.** In `VendorRegistrationScreen`, read `hasSidebar` from `useBreakpoint()` and pass `previewBeside={hasSidebar}`. No other change.
11. **Tests.**
    - `VendorRegistrationScreen.test.tsx`, new `describe('add dialog preview')`:
      - the dialog shows `add-preview-panel` with no Print or Full Pass View buttons
      - typing the name, business type, association and expiry updates the dialog card
      - focusing or changing an emergency field flips the dialog card to the back; a front field or the photo flips it to the front
      - personal fields do not flip it (per Q1 default)
      - the page preview side and content are unchanged while the dialog is used
      - closing and reopening shows the front
      - issuing still works and resets the form
    - `VendorRegistrationLayout.test.tsx`:
      - 1440: `maxWidth` 1200, aside 400, the preview is in the aside
      - 1024: aside 340
      - 800: `maxWidth` 760, preview stacked before `input-name`
      - 375 and 320: full-screen, preview stacked, one-column form
    - Form-field tests, for both the `input-` and `edit-` prefixes:
      - Date of Birth is a `DateField` with `max` = today, is clearable, and rejects a future date with `birthDatePast`
      - Civil Status: choosing Married stores `Married`
      - "Not set" stores `''` / null
      - a legacy `SINGLE` shows "Single" checked; re-picking Single keeps Save disabled in the row editor
      - legacy `LIVE-IN` shows "LIVE-IN (current value)" and is sent unchanged when another field is saved
    - Update existing tests that typed into civil status, or that query inner card IDs while the dialog is open (scope with `within`).
12. **Verification.**
    - Run `npx jest`, `npx tsc --noEmit` and `npx expo lint` from `citypass-portal/`.
    - Web smoke test on the dev server with the Firebase emulators: follow the ACs at 1440, 1024, 375 and 320 px, in light and dark mode.
    - Import an association workbook with civil status values (e.g. `SINGLE`, `MARRIED`, one unknown value) and edit one of those vendors.

## Acceptance criteria
Browser checks scope `data-testid` queries to `add-vendor-dialog` unless stated otherwise.

**Layout and scrolling**
- **VD1** Given a 1440×900 window, when the officer opens Add vendor, then the dialog is centered and 1200 px wide. The form is on the left in two columns, and the "Printable ID Card Preview" (`add-preview-panel`) is in a 400 px right pane, with the whole card visible without scrolling.
- **VD2** Given a 1024×768 window, when the dialog opens, then it is 976 px wide (24 px margins), the preview is in a 340 px right pane, and the form is in two columns with no field clipped or overlapping.
- **VD3** Given a wide dialog (VD1/VD2), when the officer scrolls the form to the Emergency contact section, then the preview pane does not move: the card stays in view. If the pane is taller than the dialog body, it scrolls by itself, and scrolling it does not scroll the form.
- **VD4** Given a window from 640 to 1023 px wide (e.g. 800), when the dialog opens, then it is a centered panel at most 760 px wide, with the preview stacked above the form (card at most 360 px wide, centered).
- **VD5** Given a 375 px or 320 px wide window, when the dialog opens, then it is full-screen, the preview is stacked at the top of the scrolling body, the form is one column, and there is no horizontal scroll: `document.documentElement.scrollWidth <= window.innerWidth`, and the dialog surface's `scrollWidth <= clientWidth`. The flip button and every field and button can be reached.
- **VD6** Given any of these widths, then the dialog title, close button, Escape, backdrop and the discard confirmation behave as before. The footer actions (Cancel, Generate QR & Issue ID) are still in the form's footer.

**Live preview and auto-flip (Add dialog)**
- **VD7** Given the dialog has just opened, then the dialog card shows the front with:
  - the next vendor ID
  - the "Vendor Name" placeholder and the initials avatar
  - Valid Until = the default expiry (1 year from today)
  - the QR placeholder "QR is generated when the ID is issued"
  - no Print ID Card or Open Full Pass View buttons
- **VD8** Given the dialog card shows the front, when the officer types a name, picks an association, types a business type, changes the expiry or uploads a photo, then the card shows each change on the next render (the name in upper case, the association line, the business type, Valid Until, the photo).
- **VD9** Given the dialog card shows the front, when the officer focuses (click or Tab) or types in Contact Person, Contact Person's Number or Contact Person's Address, then the card turns to the back once (about 450 ms) and shows the typed value. The flip button reads "Show front of card".
- **VD10** Given the dialog card shows the back, when the officer focuses or changes Vendor Full Name, Type of Business or Accreditation Expiry Date, picks an association, or presses Upload/Replace Photo or Remove, then the card turns to the front.
- **VD11** Given either side shows, when the officer edits Business Address, Contact Number, Sex, Date of Birth, Civil Status, Place of Birth, Residential Address or Registered Barangay, then the side does not change (Q1 default).
- **VD12** Given an auto-flip happens, then focus, caret and selection stay in the field being edited, and typing never makes the card turn back and forth. With reduced motion on, the side switches instantly.
- **VD13** Given the dialog card, when the officer presses the flip button (or clicks the card), then it toggles as on the page, and the next field edit turns it to that field's side again.
- **VD14** Given the dialog is used (typing, flipping), then the page's preview card behind it keeps its vendor, content and side. After closing the dialog, the page card is exactly as before it opened.
- **VD15** Given the dialog was closed while showing the back, when it is opened again, then its card shows the front.
- **VD16** Given a valid form, when the officer presses Generate QR & Issue ID, then the vendor is issued as before: the dialog closes, the notice shows and the page previews the new vendor.

**Date of Birth**
- **VD17** Given the Add dialog or a row editor, then Date of Birth is a date picker of the same kind as Accreditation Expiry Date (web: a native date input opening the browser calendar). Its accessible name is "Date of Birth" and its helper text is "Optional". It starts empty in the Add dialog and prefilled in the row editor.
- **VD18** Given the calendar is open, then days after today cannot be picked (`max` = today). Given a future date is typed anyway, when the officer submits, then the "Date of birth must be in the past" error shows and nothing is saved.
- **VD19** Given Date of Birth has a value, then a "Clear" button (accessible name "Clear Date of Birth") is shown. Pressing it empties the field. Submitting saves `birthDate: null`, and the vendor is issued or updated without error.
- **VD20** Rule (code/data): a picked date is sent as `YYYY-MM-DD` (e.g. `1990-02-03`) through `toVendorDetails`. Neither validator changes, and Full Pass View shows the date and age as before.

**Civil Status**
- **VD21** Given the Add dialog or a row editor, then Civil Status is a dropdown with the accessible name "Civil Status" (role button, expanded state). It opens a list (`radiogroup` named "Civil Status") of Not set, Single, Married, Widowed, Separated, Annulled, in that order, each a `radio` with a checked state.
- **VD22** Given the list is open, when the officer picks Married, then the trigger shows "Married" and the saved vendor has `civilStatus: "Married"`. When they pick Not set, then the trigger shows "Not set" and the vendor is saved with `civilStatus: null`.
- **VD23** Given an existing vendor whose civil status is `SINGLE` (e.g. from XLS import), when the row editor opens, then the dropdown shows "Single" as checked. Re-picking Single leaves Save disabled. Saving a change to another field sends `civilStatus: "SINGLE"` unchanged.
- **VD24** Given an existing vendor whose civil status is a value outside the list (e.g. `LIVE-IN`), when the row editor opens, then the trigger shows "LIVE-IN (current value)" and that entry is checked at the end of the list. Saving another field keeps `LIVE-IN`. Picking a listed status replaces it.
- **VD25** Keyboard (web), in the dialog and in the row editor:
  - Tab reaches the Civil Status trigger, and Enter or Space opens the list
  - Tab / Shift+Tab move between the options, and Enter or Space chooses one and closes the list
  - Escape closes only the list, not the Add dialog (and no discard prompt appears)
  - after closing, focus is back on the trigger

  The same holds for the Association select inside the dialog.
- **VD26** Given an association workbook with CIVIL STATUS values (`SINGLE`, `MARRIED`, an unknown value, blank), when it is imported, then the import succeeds with the same counts and warnings as before this change. The values are stored as in the sheet and display as in VD23/VD24.
- **VD27** Rule (scope): no file under `citypass-backend/` changes. The backend still accepts any civil status of 40 characters or fewer.

**Accessibility, theming, quality**
- **VD28** Given dark mode, then the dialog, both panes, the pane divider, the date inputs (including the calendar popup's colour scheme), the Clear button, the Civil Status trigger and list, and the preview panel use theme colours with readable contrast. There are no light-only surfaces, and the card keeps its fixed print colours. The same holds in light mode.
- **VD29** Given a screen reader, then the dialog's flip button is announced with its label and hint, the hidden card face is not announced, and Tab order goes through the form fields in visual order (the preview pane comes after the form on wide screens and before it on narrow screens). Auto-flip never moves focus.
- **VD30** Rule (code):
  - The Add dialog and the row editor use the same `VendorFormFields`, so VD17–VD25 hold for both the `input-` and `edit-` prefixes.
  - The field-to-side mapping is still only `CARD_SIDE_BY_FIELD` and is unchanged (Q1 default).
  - `IdCardPreviewPanel` without the new props renders exactly as before, and all existing panel tests pass unchanged.
- **VD31** `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass in `citypass-portal/`. New tests cover VD1–VD5 (layout tests), VD7–VD16, VD17–VD25 and the new utils.

## Expected changed files
- `citypass-portal/src/utils/civil-status.ts` (new)
- `citypass-portal/src/utils/__tests__/civil-status.test.ts` (new)
- `citypass-portal/src/screens/vendors/VendorRegistration/AddVendorDialog/draft-card-data.ts` (new)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/draft-card-data.test.ts` (new)
- `citypass-portal/src/screens/vendors/VendorRegistration/AddVendorDialog/AddVendorDialog.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/AddVendorDialog/styles.ts`
- `citypass-portal/src/screens/vendors/VendorRegistration/AddVendorDialog/index.ts` (only if the helper is exported)
- `citypass-portal/src/screens/vendors/VendorRegistration/RegistrationForm/RegistrationForm.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorFormFields/VendorFormFields.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx` (one prop plus `hasSidebar`)
- `citypass-portal/packages/ui/src/Dialog/Dialog.tsx`
- `citypass-portal/packages/ui/src/Dialog/styles.ts`
- `citypass-portal/packages/ui/src/DateField/types.ts`
- `citypass-portal/packages/ui/src/DateField/DateField.web.tsx`
- `citypass-portal/packages/ui/src/DateField/DateField.tsx`
- `citypass-portal/packages/ui/src/DateField/styles.ts` (Clear button)
- `citypass-portal/packages/ui/src/SelectField/SelectField.tsx`
- `citypass-portal/packages/ui/src/__tests__/DateField.test.tsx`
- `citypass-portal/packages/ui/src/__tests__/Dialog.test.tsx`
- `citypass-portal/packages/ui/src/__tests__/primitives.test.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/IdCardPreviewPanel.test.tsx` (new tests only)
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationLayout.test.tsx`
- `citypass-portal/src/navigations/__tests__/portal-wide.test.tsx` (only if its add-dialog test needs scoping)

Not expected to change:
- `VendorRegistration/styles.ts`, `BatchQueue/*`, `VendorEditPanel/*`, `PhotoPickerRow/*`
- `IdCardPreviewPanel/card-side-fields.ts` (unless Q1 is answered "yes")
- `src/components/IdCard*`, `src/utils/id-card-html.ts`, `src/utils/validation.ts`, `src/utils/association-sheet.ts`
- `src/hooks/use-vendor-form.ts`, `src/services/*`
- anything in `citypass-backend/`

---

## Amendment A: wider preview pane (user request, 2026-11-30)
After seeing the corrected layout, the user said: "make the printed Card ID preview a little wider and reduce the form a little tighter".
- **VD32.** In the side-by-side layout, the preview aside is about 480 px at window width ≥1200 (dialog 1200, form ≈ 720) and about 400 px at 1024–1199 (dialog 976, form ≈ 576). This replaces the 400 / 340 px widths in the layout table.
- The card scales to fit the aside, with no clipping and no horizontal overflow.
- Stacked layouts below 1024 px are unchanged.
