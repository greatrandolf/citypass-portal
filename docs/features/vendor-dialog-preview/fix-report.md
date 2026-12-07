# Fix report: vendor-dialog-preview, fix cycle 1

- **Date:** 2026-11-30
- **Input:** `ui-test-report.md` (BUG-1 Major, BUG-2 Minor), `feature-plan.md` D1/D8, `implementation-notes.md` deviation 3.
- **Scope kept:** no changes to `citypass-backend/`, `citypass/`, the account menu work, or `src/services/auth.firebase.ts`. No deploy and no commit. The dev server on :8092 was not touched.

## BUG-1 (Major): preview pane wide, form narrow, in the side-by-side Add dialog

- **Status:** FIXED
- **Reproduced:** yes, in jsdom with the real react-native-web `ScrollView`. Before the fix, the aside's computed `flex-grow` was `1` (expected `0`).
- **Root cause:** in `packages/ui/src/Dialog`. React-native-web's `ScrollView` base style is `flexGrow: 1, flexShrink: 1` (`react-native-web/dist/exports/ScrollView/index.js`, `commonStyle`). The aside `ScrollView` set `width: asideWidth` and `flexShrink: 0` but not `flexGrow`, so it kept `flexGrow: 1`. In the row, the body (`flex: 1`, basis 0) and the aside (basis = its width) then split the free space evenly:
  - 1440: the surface is 1200 px with 2 px of border, so 1198 px. Free space is 1198 − 400 = 798, half each: body 399, aside 400 + 399 = 799.
  - 1024: the surface is 976 px, so 974 px. Free space is 974 − 340 = 634, half each: body 317, aside 657.

  Both match QA's measurements exactly. The props from `AddVendorDialog` were correct (400 / 340 and `maxWidth` 1200). The native Jest tests did not catch this because they never apply react-native-web's base styles.
- **Fix:** `packages/ui/src/Dialog/styles.ts`: `aside` is now `{ flexGrow: 0, flexShrink: 0, minHeight: 0, borderLeftWidth: 1 }`, with a comment that explains why. The body (`flex: 1`) now takes the rest of the width: about 798 px at 1440 and about 634 px at 1024 with the plan's 400 / 340 panes. The panes were then widened to 480 / 400 at the user's request; see "User-requested adjustment" below.
- **Files changed:** `packages/ui/src/Dialog/styles.ts` (one line plus a comment).
- **Regression tests:**
  - New `src/screens/vendors/VendorRegistration/__tests__/add-vendor-dialog-web.router.test.tsx`, test "BUG-1: the aside pane keeps its fixed width and does not grow; the body takes the rest". It runs in the `web-router` Jest project (jsdom, real react-native-web) and checks computed `width: 400px`, `flex-grow: 0` and `flex-shrink: 0` on `dlg-aside`, and `flex-grow: 1` on `dlg-body`. It **failed before** the fix (`flexGrow` received `"1"`) and **passes after** it.
  - `packages/ui/src/__tests__/Dialog.test.tsx`: the existing aside test now also expects `flexGrow: 0` (a native-project guard on the style).

## BUG-2 (Minor): opening a SelectField inside the dialog focuses "Close … options"

- **Status:** FIXED
- **Reproduced:** yes, in jsdom with the real react-native-web `Modal` and `ModalFocusTrap`, with a `SelectField` nested in a `Dialog` (the same structure as Civil Status in the Add dialog). Before the fix, `document.activeElement` was "Close Civil Status options", which is exactly what QA saw.
- **Root cause:** in `packages/ui/src/SelectField/SelectField.tsx`, the checked option was focused synchronously inside the list Modal's `onShow`. In react-native-web 0.21.4, `onShow` runs right after `addActiveModal()`, which only *schedules* the state updates that make the list the active modal and the Add dialog inactive. At the moment of the `focus()` call:
  1. the Add dialog's focus trap was still active. Its capture-phase `focus` listener saw focus leave the dialog and pulled it back into the dialog.
  2. On the next render, the list's trap became active, found focus outside the list, and focused the list's first focusable element: the backdrop `Pressable` "Close Civil Status options".

  Outside a dialog there is no outer trap, which is why deviation 3 seemed to work.
- **Fix:** the option focus now runs in a `useEffect` keyed on a new `shown` state. `onShow={() => setShown(true)}`, and `shown` is reset on close and on Escape. `setShown` is batched into the same render as react-native-web's active-modal switch. In that commit, both focus traps run their effects first (the dialog trap is now inactive; the list trap moves focus into the list), and then the `SelectField` effect focuses the checked option, or the first option if none is checked. The Escape capture listener is unchanged, so Escape still closes only the list. Focus still goes back to the trigger through react-native-web's `ModalFocusTrap`. On native, the effect returns early (web only), as before.
- **Files changed:** `packages/ui/src/SelectField/SelectField.tsx` (a `shown` state, `close`/Escape reset it, `focusCheckedOption` replaced by an effect, `onShow` sets `shown`).
- **Regression tests** (same new file, `web-router` project):
  - "BUG-2: opening the list inside the dialog focuses the checked option" with `value 'Married'` (focus lands on the radio "Married") and `value ''` (focus lands on "Not set"). Both **failed before** (received "Close Civil Status options") and **pass after**.
  - "BUG-2: Escape still closes only the list and focus returns to the trigger": focus is on the checked option, then Escape `keyup` closes the list while the dialog stays mounted, and `document.activeElement` is the trigger. It **failed before** (at the focus assertion) and **passes after**.
  - jsdom does not run CSS animations, so the test sends `animationend` to the Modal's animated wrapper to finish the fade-in. This is the event react-native-web uses to call `onShow`.

## User-requested adjustment: a wider preview pane and a tighter form

This is not a plan deviation and not a defect fix. After seeing the fixed layout, the user asked (through the coordinator): "make the printed Card ID preview a little wider and reduce the form a little tighter". It is applied on top of the BUG-1 fix.

| Window | Dialog | Pane (plan → now) | Form (rest) |
|---|---|---|---|
| ≥ 1200 px (e.g. 1440) | 1200 px | 400 → **480 px** | ≈ 720 px |
| 1024–1199 px (e.g. 1024) | 976 px | 340 → **400 px** | ≈ 576 px |

- **Change:** `src/screens/vendors/VendorRegistration/AddVendorDialog/AddVendorDialog.tsx` sets `ADD_PREVIEW_PANE_WIDE = 480` and `ADD_PREVIEW_PANE_NARROW = 400`, and the comment records that the user asked for this. The breakpoint choice (`Breakpoints.twoColumn` = 1200) is unchanged.
- **The card fits the pane:** the `IdCard` root is `width: '100%'`, `maxWidth: 420`, `alignSelf: 'center'`, so it scales to the pane's content width and cannot overflow it.
  - At 480, the content width is about 431 px (480 minus the 1 px border and 2 × 24 px padding). The card fills it up to the panel padding, at about 383–399 px. That is at least 360, so it uses the regular type scale.
  - At 400, the card is about 303–319 px, so it uses the compact type scale, as at the old 340 width, but larger.
  - The aside has its own `ScrollView`, so a taller card scrolls and is not clipped.
- **Tests updated:**
  - `VendorRegistrationLayout.test.tsx`:
    - 1440: the aside is `width: 480`, `flexGrow: 0`, `flexShrink: 0`. A new assertion checks that the card in the aside is `width: '100%'`, `maxWidth: 420` (it scales to fit).
    - 1024: the aside is `width: 400`, `flexGrow: 0`.
    - With the old 400 / 340 constants, these two tests fail (2 failed, 7 passed). With the new ones, they pass (9 / 9).
  - `add-vendor-dialog-web.router.test.tsx`: the BUG-1 test now runs for both pane widths (480px and 400px computed width, `flex-grow` 0). The test uses literal widths because importing `AddVendorDialog` into jsdom loads Reanimated, which needs `matchMedia`. The constants are covered by the layout test above.
- **Plan note:** `feature-plan.md` D1 and VD1/VD2 still say 400 / 340. I left them unchanged because acceptance criteria are not this role's to edit. The acceptance reviewer should judge VD1/VD2 against the user-requested 480 / 400.

## Verification (all run from `citypass-portal/` in this cycle)

| Command | Result |
|---|---|
| `npx jest --selectProjects web-router …/add-vendor-dialog-web.router.test.tsx` (before the fix) | 4 failed, 1 passed. The new BUG-1 and BUG-2 tests fail with the QA symptoms. |
| same (after the fix) | 4 / 4 passed (5 / 5 after the BUG-1 test was split into 480 / 400 cases) |
| `npx jest` (full, both projects), after the bug fixes | 66 suites, 681 tests passed. The final run and the four runs before it were all green. |
| `npx jest` (full, both projects), after the user-requested widening | **66 suites, 682 tests passed** |
| `npx tsc --noEmit` | exit 0, no errors |
| `npx expo lint` | exit 0, no warnings or errors |

### Notes for the orchestrator
- **Concurrent writes to these files during this cycle.** While I was working, something other than this agent rewrote files I did not edit: `VendorRegistrationScreen.tsx` (20:23:01), `AddVendorDialog/styles.ts` (20:25:53), `AddVendorDialog/AddVendorDialog.tsx` (20:26:09) and `packages/ui/src/Dialog/Dialog.tsx` (20:27, then 20:27:43). It also rewrote `packages/ui/src/Dialog/styles.ts` (20:28:42) after my edit. The content I checked afterwards still matches what I read earlier, and my fix is still there. Two full `npx jest` runs in that window failed in `Dialog.test.tsx` and `VendorRegistrationLayout.test.tsx`: the Dialog's `ScrollView` was missing from the render, which looks like a temporary mid-edit file. The next five full runs all passed. Please check for another agent or an editor writing to the portal before the retest.
- A known Jest message, "A worker process has failed to exit gracefully", was already present before this cycle. It also appears with the new test file excluded. It does not affect results.
- There is no browser tool in this session, so the fixes were checked in jsdom against the real react-native-web code, not measured in a browser. With the user-requested widths, QA should re-measure `add-vendor-dialog-body` / `-aside` at 1440 (expected ~718 / 480) and 1024 (~574 / 400), and check that the card has no clipping or horizontal overflow in either pane. They should also re-check the Civil Status and Association selects for focus on open, Escape, and focus return.
- `implementation-notes.md` deviation 3 describes the intended behaviour, which now holds. It was not edited.
