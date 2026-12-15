# UI / concurrency test report — vendor-concurrent-create (2026-12-11, web + emulators)

## Baseline (before the fix), `conc.mjs` = N parallel issueVendor calls
| N | Created | Failed | IDs / tokens unique |
|---|---|---|---|
| 5 | 5 | 0 | yes |
| 20 | 17 | 3 × `500 INTERNAL` | yes |
| 50 | 7 | 43 × `500 INTERNAL` | yes |
Cause in the emulator log: `10 ABORTED: Transaction lock timeout` on `counters/vendor-{year}`.

## After the fix (run by me this cycle)
| N | Created | Other calls | IDs / tokens unique, counter = last ID |
|---|---|---|---|
| 20 | 20 / 20 (18 s) | — | yes (0511–0530, counter 510 → 530) |
| 30 | 9 / 30 (38 s) | 21 × `409 ABORTED` "Many vendors are being registered right now. Please try again." | yes (counter 530 → 539) |
The developer's own N=30 run gave 30 / 30; the emulator's lock handling varies run to run and is much harsher than production Firestore. No call returned INTERNAL. Not run against real Firestore (staging) — that needs the user's go-ahead.

## Two browsers saving at once (two officers, two browser contexts, Save pressed together)
| Check | Result |
|---|---|
| Both forms previewed the same next ID | "Next ID (preview)" = CEB-VND-2026-0540 in both (cc-form.png) |
| Both saves succeed with distinct IDs | B0 "ID CEB-VND-2026-0541 issued to …ALPHA", B1 "ID CEB-VND-2026-0540 issued to …BRAVO" (cc-after-0/1.png) |
| Firestore | one doc each (0541, 0540), each with its own QR token |
| Errors | none |

## Retest after fix cycle 1 (20 s issue budget, shared 120 s import deadline)
| Check | Result |
|---|---|
| Two browsers | both previews loaded as CEB-VND-2026-0542 (cc-form.png, retaken after the chip loaded); saves at once → B0 0542, B1 0543, each banner shows its real ID, one doc + QR token each (cc-after-0/1.png) |
| N=20 parallel | 20 / 20 created in 13 s, unique IDs/tokens, counter 543 → 563 |
| Emulator suite (dev, offset ports) | N=30: 2/30 and 30/30; N=50: 8/50 and 1/50 across runs — every other call the busy error, never internal |
