# UI test report — vendor-edit-save-state

- **Date:** 2026-11-27
- **Build:** local working tree (uncommitted), Expo web dev server `citypass-web` (port 8091)
- **Backend:** Firebase emulators (`npm run serve`, project `citypass-29c3b`)
- **Platform:** web only (portal testing is web-first; no simulator run)
- **Account:** emulator-only QA officer `qa-officer@citypass.test`
- **Vendor under test:** CEB-VND-2026-0135 (JOEL JELMANI). Place of Birth was changed for the test and restored to `CEBU CITY`; Firestore was checked afterwards.

## Results

| # | Check | Viewport | Result |
|---|---|---|---|
| 1 | Opening the editor: `edit-save` has `aria-disabled="true"` (AC1) | 1280x800 | PASS |
| 2 | Typing in Place of Birth enables Save (AC2) | 1280x800 | PASS |
| 3 | Deleting the typed character (value back to saved) disables Save again (AC3) | 1280x800 | PASS |
| 4 | Save with a real edit: "Successfully Saved" toast (`edit-toast`) at top of panel, green `rgb(22,101,52)` with an X; panel stays open showing the saved value; Save disabled; no `edit-notice` (AC7, AC8) | 1280x800 | PASS |
| 5 | Toast closes by itself (gone 4 s after the 2.5 s check, i.e. within ~6.5 s of the press); panel still open (AC11) | 1280x800 | PASS |
| 6 | Failed save (function calls to `:5001` made to reject in the page): error banner `edit-notice` "Something went wrong. Please try again.", role `alert`; no toast; panel open; edit kept; Save still enabled (AC12) | 1280x800 | PASS |
| 7 | Retry after restoring the network: toast shown, Save disabled, value saved (AC14) | 1280x800 | PASS |
| 8 | X on the toast: 44x44 hit area, closes the toast, panel stays open (AC7, AC11) | 390x800 | PASS |
| 9 | No horizontal page scroll at 390 px (`scrollWidth` 390) | 390x800 | PASS |
| 10 | Rerun after fix cycle 2, with function calls delayed 3 s in the page. While the save is pending: the row's Edit toggle has `aria-disabled="true"`, Save reads "Saving…", and clicking the toggle does not collapse the panel. After it resolves: the toggle is enabled, the toast shows, and the value is kept. The value was then restored to `CEBU CITY` (toast shown). | pane default | PASS |

Screenshots were taken in the browser pane during the run (success toast and error banner at 1280x800).

## Amendment 1 rerun (floating toast)

| # | Check | Viewport | Result |
|---|---|---|---|
| A1 | Scrolled down so Save is at the bottom (y=756 of 800), then saved: `edit-toast` "Successfully Saved" is in the viewport at x=280, y=77, 976x54, just under the top bar and floating over the queue, without scrolling (AC7, AC20, AC21) | 1280x800 | PASS |
| A2 | Failed save at the bottom of the panel: `edit-error-toast` "Something went wrong. Please try again." in the viewport at x=16, y=258, 358x74, just below the fixed mobile page header, with 16 px gutters. Background `rgb(186,26,26)`, role `alert`; no horizontal scroll (AC12, AC21) | 390x800 | PASS |
| A3 | Error toast still shown 6 s later (no auto-dismiss); cleared by the next Save, which succeeded and showed the success toast (AC22) | 390x800 | PASS |
| A4 | Test value restored to `CEBU CITY` | 390x800 | PASS |

## Not covered

- **Dark mode:** not checked visually (AC19). The app's own theme setting kept the page light while the browser was set to dark. The toast uses theme tokens only.
- **Photo upload save (AC9):** not exercised in the browser; covered by the Jest VE4 test.
- **Cancel then reopen (AC15):** not exercised in the browser; covered by Jest.

## Console

The only errors were 400s from emulator `securetoken` refresh calls and one 401 from `getOfficerProfile`. They came from a stale session persisted before the emulator restart and were sent before sign-in. None came from the save calls.

## Observations (not defects against the plan)

- **Toast colour:** the toast uses the theme `success` token (dark green #166534) with titleMd text, so it is darker and smaller than the bright-green mock-up the user shared.
- **Network error message:** a network failure shows the generic "Something went wrong. Please try again." rather than a connection-specific message. This is the existing error mapping and was not changed by this feature.

## Bugs found

None.
