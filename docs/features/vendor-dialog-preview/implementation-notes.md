# Implementation notes: vendor-dialog-preview

- **Date:** 2026-11-30
- **Plan:** `feature-plan.md` (VD1–VD31). Open questions use the plan's defaults:
  - **Q1:** personal-detail fields keep the existing no-flip mapping. `CARD_SIDE_BY_FIELD` is unchanged.
  - **Q2:** the stacked preview on narrow screens is neither collapsible nor sticky.
  - **Q3:** new picks are stored as `Single`, `Married`, and so on.
  - **Q4:** only the five requested options.
  - **Q5:** the XLS import is unchanged.
- **Scope:** only `citypass-portal/` changed. Nothing changed in `citypass-backend/` or `citypass/`. No deploy and no commit.
- **Untouched:** the account menu work and `src/services/auth.firebase.ts` were not touched. The baseline diff shows neither in the changed set.

## Files changed

New:
- `src/utils/civil-status.ts`: `CIVIL_STATUS_OPTIONS`, `CIVIL_STATUS_NOT_SET_LABEL`, `matchCivilStatus`, `civilStatusChoices`, `legacyCivilStatusLabel`.
- `src/utils/__tests__/civil-status.test.ts`
- `src/screens/vendors/VendorRegistration/AddVendorDialog/draft-card-data.ts`: `draftCardData`, `DRAFT_VENDOR_ID_PLACEHOLDER`.
- `src/screens/vendors/VendorRegistration/__tests__/draft-card-data.test.ts`
- `src/screens/vendors/VendorRegistration/__tests__/VendorFormFields.test.tsx`: Date of Birth and Civil Status, for both the `input-` and `edit-` prefixes, using the web `DateField`.
- `packages/ui/src/DateField/ClearButton.tsx`: the "Clear" text button, shared by the web and native `DateField`.

Modified:
- `packages/ui/src/DateField/types.ts`: adds `clearable`.
- `packages/ui/src/DateField/DateField.web.tsx`: the input and the Clear button sit in one row.
- `packages/ui/src/DateField/DateField.tsx`: the native Clear button sits under the text field.
- `packages/ui/src/DateField/styles.ts`
- `packages/ui/src/SelectField/SelectField.tsx`:
  - the list is a `radiogroup` with `aria-label`, and is a plain View, so it is no longer an extra Tab stop
  - a `''` option is a real choice
  - the placeholder is announced as the empty value
  - Space chooses an option
  - Escape is captured while the list is open
  - on web, focus moves to the checked option when the list opens
  - the list has the test ID `<testID>-options`
- `packages/ui/src/Dialog/Dialog.tsx`: adds `maxWidth`, `aside`, `asideWidth`, the `<testID>-body` and `<testID>-aside` test IDs, and the exported `DIALOG_MAX_WIDTH`.
- `packages/ui/src/Dialog/styles.ts`: adds `row`, `scrollInRow`, `aside` and `asideBody`.
- `src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`: `onPrint`, `onOpenPass` and `isPrinting` are now optional, and the panel takes a `testIDPrefix`.
- `src/screens/vendors/VendorRegistration/AddVendorDialog/AddVendorDialog.tsx`:
  - new `previewBeside` prop
  - `cardSide` state that resets to the front on each open
  - the draft preview, beside the form or stacked above it
- `src/screens/vendors/VendorRegistration/AddVendorDialog/styles.ts`
- `src/screens/vendors/VendorRegistration/AddVendorDialog/index.ts`: exports the new constants and the draft helper.
- `src/screens/vendors/VendorRegistration/RegistrationForm/RegistrationForm.tsx`: `onCardSideRequest`.
- `src/screens/vendors/VendorRegistration/VendorFormFields/VendorFormFields.tsx`:
  - Date of Birth is now a `DateField` and Civil Status a `SelectField`
  - new `BIRTH_DATE_MIN` and `birthDateUnreadableWarning`
- `src/screens/vendors/VendorRegistration/VendorFormFields/index.ts`: exports the two new helpers.
- `src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`: reads `hasSidebar` and passes `previewBeside={hasSidebar}`. Nothing else changed.

Tests modified:
- `packages/ui/src/__tests__/DateField.test.tsx`: `min`/`max` reach the input; Clear on web and native.
- `packages/ui/src/__tests__/Dialog.test.tsx`: `maxWidth`, the aside beside the body, and the aside ignored in full-screen mode.
- `packages/ui/src/__tests__/primitives.test.tsx`: the radiogroup, `''` as an option, the announced placeholder, and Space.
- `src/screens/vendors/VendorRegistration/__tests__/IdCardPreviewPanel.test.tsx`: new tests only (no actions, a single action, prefixed IDs). The existing tests are unchanged.
- `src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationLayout.test.tsx`:
  - the old "≥ 640 px at 1024" case is replaced by 1440, 1024, 800, 375 and 320 cases (VD1–VD5, VD29)
  - the existing VE6/VE7 cases are unchanged
- `src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`:
  - New `describe('add dialog preview')` with 9 tests, covering VD7–VD16, VD17–VD19, VD21–VD24 and VD14.
  - "Add vendor opens a titled modal dialog": the next ID now appears twice in the dialog (header chip and card), so it is checked through `next-vendor-id` and the card's `id-card-vendor-id`.
  - "Edit expands one prefilled row editor": Civil Status is read from the dropdown (`Single`) instead of a text value `SINGLE`.
  - card-auto-flip AC6: Civil Status is picked from the dropdown instead of typed. The field still does not flip the card.

Not changed (as the plan requires):
- `card-side-fields.ts`, `VendorEditPanel/*`, `BatchQueue/*`, `PhotoPickerRow/*`, `VendorRegistration/styles.ts`
- `src/components/IdCard*`, `id-card-html.ts`, `validation.ts`, `association-sheet.ts`
- `use-vendor-form.ts`, `src/services/*`
- `src/navigations/__tests__/portal-wide.test.tsx`: it passed without scoping changes.

## Commands and results

All commands ran from `citypass-portal/`:

| Command | Result |
|---|---|
| `npx jest` (baseline, before any change) | 62 suites, 626 tests passed |
| `npx jest` (final) | **65 suites, 677 tests passed** (51 new tests, 3 new suites). Jest prints its usual "worker failed to exit gracefully" notice; it was also printed on the baseline run. |
| `npx tsc --noEmit` | **pass** (no output, exit 0) |
| `npx expo lint` | **pass** (no problems). An earlier run flagged `react-hooks/globals` in the new `VendorFormFields.test.tsx` harness; this is fixed by writing the values in an effect. |
| Web bundle on the running dev server (`curl` of `entry.bundle?platform=web` on :8092) | HTTP 200, the bundle compiles. The server was not stopped or restarted. |

## Deviations from the plan

1. **`radiogroup` in Jest.** The plan's test says "a radiogroup named after the label" (`getByRole`). React Native Testing Library only returns elements with `accessible` set for role queries. Making the list `accessible` would merge all options into one VoiceOver element on native, so the list is a plain View with `role="radiogroup"` and `aria-label`. react-native-web renders both on web. The tests find the list by its test ID (`<testID>-options`) and assert `role` and `aria-label`.
2. **Escape handling (D8) is done proactively, not only "if QA shows it".** I read the react-native-web 0.21.4 Modal source. Only the active (topmost) Modal closes on Escape, but a Modal becomes active only after its ~300 ms fade-in. During that window, Escape would reach the Add dialog. While the list is open, `SelectField` now adds a capture-phase `keyup` listener on `document` (web only). The listener stops Escape and closes only the list. The fix stays inside `SelectField`; `Dialog` is unchanged.
3. **Focus return (D8).** react-native-web's `ModalFocusTrap` already gives focus back to the element that was focused when the list opened (the trigger), so no explicit trigger `focus()` was added. One addition: on web, when the list is shown (`onShow`), focus moves to the checked option, or to the first option. This means Tab, Shift+Tab, Enter and Space work on the options straight away.
4. **Second tab stop removed.** The list container was a no-op `Pressable`, which made it an extra tab stop on web. It is now a View that claims touches (`onStartShouldSetResponder`), so taps between options still do not close the list.
5. **The non-ISO birth-date warning (D6) is web only** (`Platform.OS === 'web'`). On native the field is the `YYYY-MM-DD` text fallback, where a half-typed date is normal and visible as typed.
6. **The Clear button sits beside the date input on web and under the text field on native.** It keeps a 44 px touch target, as the design system requires. Its label "Clear" uses the `primary` colour.
7. **`IdCardPreviewPanel` test IDs.** The plan describes `testIDPrefix` as defaulting to `'id-card'`. It is implemented as optional, with "no prefix" meaning the page's original IDs (`id-card-preview-panel`, `card-status`, …). This is because the default panel IDs do not follow one `${prefix}-x` pattern. With a prefix, the IDs are `<p>-panel`, `-status`, `-actions`, `-print`, `-open-pass`, `-flip`, `-sides`, `-front` and `-back`.
8. **`Dialog` exposes `<testID>-body` and `<testID>-aside`** for the layout tests (`add-vendor-dialog-body` / `-aside`). The stacked preview wrapper has the test ID `add-preview-stacked`.
9. **Pane width.** `AddVendorDialog` reads `useBreakpoint().width` itself to choose the 400 or 340 px pane. The screen only passes `previewBeside`.
10. **No `useMemo` for `draftCardData`.** The app uses the React Compiler (`transform.reactCompiler=true`), and the helper is cheap. Typing lag is still worth checking in QA (plan risk "Render cost").

No other deviations. No packages were added, and no new Expo APIs were used (only RN `Modal`/`ScrollView`/`Pressable`, Reanimated as before, and the DOM date input).

## Browser QA checklist

Run this on the dev server (:8092) with the emulators, at `/vendors`. Scope `data-testid` queries to `[data-testid="add-vendor-dialog"]`, because the page preview behind the dialog uses the same inner card IDs (`id-card-name`, `id-card-qr`, …).

**Layout (VD1–VD6)**
- [ ] 1440×900: the dialog is 1200 px wide and centered. The form is on the left in two columns. `add-vendor-dialog-aside` is 400 px with a left divider, and the whole card is visible.
- [ ] 1024×768: the dialog is 976 px wide (24 px margins) and the pane is 340 px. No field is clipped. If the pane is taller than the body, it scrolls on its own.
- [ ] Wide dialog: scrolling the form to Emergency contact does not move the preview, and scrolling the preview does not scroll the form (VD3).
- [ ] 800 px: a centered panel ≤ 760 px wide, with the preview above the form (card ≤ 360 px, centered).
- [ ] 375 and 320 px: full screen, preview at the top, one-column form. `document.documentElement.scrollWidth <= innerWidth`, and the dialog surface's `scrollWidth <= clientWidth`. The flip button and all fields can be reached.
- [ ] At every width: the title, the close button, Escape, the backdrop and the discard prompt work as before. Cancel and Generate QR & Issue ID are in the form footer.

**Live preview and auto-flip (VD7–VD16)**
- [ ] When the dialog opens, its card shows the front with: the next ID, "VENDOR NAME" with initials, Valid Until a year from today, and "QR is generated when the ID is issued". There is no Print ID Card or Open Full Pass View button in the dialog.
- [ ] Each of these shows on the card right away: name (upper case), association line, business type, expiry (Valid Until and the status badge), uploaded photo.
- [ ] Clicking or tabbing into Contact Person, Contact Person's Number or Contact Person's Address turns the card to the back once (~450 ms). The typed value shows on the back, and the flip button reads "Show front of card".
- [ ] Focusing or changing Name, Type of Business or Expiry, picking an association, or pressing Upload Photo or Reset turns the card to the front.
- [ ] Business Address, Contact Number, Sex, Date of Birth, Civil Status, Place of Birth, Residential Address and Barangay do not change the side.
- [ ] The caret and selection stay in the edited field during a flip, and typing never makes the card flip back and forth. With OS reduced motion on, the side switches instantly.
- [ ] The flip button and a click on the card toggle the side, and the next edit turns the card to that field's side.
- [ ] After typing and flipping in the dialog and then closing it, the page card behind keeps the same vendor, content and side.
- [ ] Close the dialog while the card shows the back, then reopen it: the card shows the front.
- [ ] Issuing a valid vendor works as before: the dialog closes, the notice appears, and the page previews the new vendor. Reopening shows an empty form.
- [ ] Typing quickly in the dialog does not lag (render cost risk).

**Date of Birth (VD17–VD20), in the dialog and in a row editor**
- [ ] It is a native date input with the calendar popup, accessible name "Date of Birth" and helper "Optional". It is empty in the dialog and prefilled in the editor.
- [ ] The calendar does not allow days after today. A typed future date shows "Date of birth must be in the past" on submit, and nothing is saved.
- [ ] "Clear" (accessible name "Clear Date of Birth") appears only when there is a value. Clicking it empties the field, and saving or issuing sends `birthDate: null`.
- [ ] A picked date is saved as `YYYY-MM-DD`. Full Pass View shows the date and age.

**Civil Status (VD21–VD26), in the dialog and in a row editor**
- [ ] The trigger is a button named "Civil Status" with an expanded state. The list is `role=radiogroup` with `aria-label="Civil Status"`, and contains, in order: Not set, Single, Married, Widowed, Separated, Annulled.
- [ ] Choosing Married: the trigger shows Married and the vendor is saved with `"Married"`. Choosing Not set saves `null`.
- [ ] A vendor imported with `SINGLE` shows "Single" with a check mark. Re-picking Single keeps Save disabled, and saving another field keeps `"SINGLE"`.
- [ ] An unknown imported value (for example `LIVE-IN`) shows "LIVE-IN (current value)", checked, at the end of the list. Saving another field keeps it, and picking a listed status replaces it.
- [ ] Keyboard: Tab reaches the trigger, and Enter or Space opens the list. Focus lands on the checked option. Tab and Shift+Tab move between options, and Enter or Space chooses one. Escape closes only the list: the Add dialog stays open with no discard prompt, including when Escape is pressed right after opening. After the list closes, focus is back on the trigger. Check the same for the Association select inside the dialog.
- [ ] Import an association workbook with `SINGLE`, `MARRIED`, an unknown value and a blank. The counts and warnings are the same as before, the values are stored as in the sheet, and they display as above.

**Theme and accessibility (VD28, VD29)**
- [ ] Dark and light mode: the dialog, both panes, the pane divider (`outlineVariant`), the aside background (`surfaceContainerLow`), the date inputs and calendar popup, the Clear button, the Civil Status trigger and list, and the preview panel all use theme colours. The card keeps its fixed print colours.
- [ ] Screen reader: the dialog's flip button is announced with its label and hint, and the hidden card face is not announced.
- [ ] Tab order follows the form, then the preview pane on wide screens. On narrow screens the preview comes first.
- [ ] Auto-flip never moves focus.
