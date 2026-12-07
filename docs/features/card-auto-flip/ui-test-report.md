# UI test report — card-auto-flip

- **Date:** 2026-11-27
- **Build:** local working tree (uncommitted), Expo web dev server `citypass-web` (port 8091), freshly loaded after the implementation finished
- **Backend:** Firebase emulators (project `citypass-29c3b`)
- **Platform:** web only
- **Viewport:** 1280x800
- **Account:** emulator QA officer `qa-officer@citypass.test`
- **Vendor:** CEB-VND-2026-0135 (JOEL JELMANI), edited and also shown in the preview. Nothing was saved.

The side was read from the flip button's label: "Show back of card" means the front is showing.

## Real mouse clicks

| # | Check | Result |
|---|---|---|
| 1 | Front showing, click into Contact Person: the card turns to the back (back face with emergency lines and Terms of Use), and the caret stays in Contact Person with its focus ring (AC1, AC8) | PASS |
| 2 | Back showing, click into Business Address: the card stays on the back (AC6) | PASS |
| 3 | Back showing, click into Type of Business: the card turns to the front, and the caret stays in Type of Business (AC3, AC8) | PASS |

## Focus events fired on each field, in sequence

Each field's `focusin` event was dispatched in turn. Starting from the front:

| Field | Side after |
|---|---|
| emergency-name | back |
| residential-address | back (unchanged) |
| name | front |
| emergency-number | back |
| barangay | back (unchanged) |
| business-type | front |
| emergency-address | back |
| civil-status | back (unchanged) |
| expiry (DateField) | front |

All match `CARD_SIDE_BY_FIELD` (AC1–AC3, AC6). PASS.

## Other checks

| # | Check | Result |
|---|---|---|
| 4 | Typing into Contact Person (input event, no focus) turns the card to the back (AC2, change path); the value was cleared afterwards | PASS |
| 5 | Manual flip button still toggles both ways (AC10) | PASS |

## Not covered in the browser

These are covered by Jest:
- association select (AC4)
- photo Upload and Remove (AC5)
- reduced motion (AC9)
- editing vendor A while previewing vendor B (AC11)
- the Add Vendor dialog (AC12)
- 375 px layout

## Notes

- **Unreliable test method:** calling `element.focus()` from script in the browser pane sometimes did not deliver focus events. Real clicks and dispatched `focusin` events behaved correctly, so this is a test-harness artifact, not an app defect.

## Bugs found

None.
