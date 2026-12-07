# Fix report: queue-select-flip-front (fix cycle 1)

- **Date:** 2026-11-30
- **Input:** `ui-test-report.md`, section "Cycle 1 correction and BUG-1".

## BUG-1 (Major, QF1): a row press while the back is showing swaps to the front with no turn

- **Status:** FIXED

### Reproduction
- Headless Chromium (Playwright) against the running dev server on :8092, with emulators, at 1440x900, signed in as the synthetic `qa-adminonly@example.test`.
- Steps: flip the page card to the back with the flip button, then click a queue row. A 20 ms interval sampler reads cos θ from the front face's computed `matrix3d`.
- At 1x CPU on this machine the turn played (10 in-between values). The row-press click task took about 50-80 ms.
- With Chrome CPU throttling at 8x, the bug reproduced the way QA saw it. Results before the fix:

| Action (8x CPU) | In-between values | Values |
|---|---|---|
| Row CEB-VND-2026-0132 | 0 | -1 → 1 |
| Re-select the selected row | 0 (1 of 4 runs had 1) | -1 → 1 |
| Flip button (back → front) | 4 | -1, 0.45, 0.8 … 1 (most of the turn lost) |

### Root cause
- No re-mount or re-key happens, and nothing resets the rotation. The panel's effect runs once and starts `withTiming` correctly. Traced with temporary logging, now removed.
- Reanimated takes the turn's `startTime` from `performance.now()` when `rotation.set(withTiming(…))` runs. That happens in the panel effect, at the end of the click's synchronous React commit.
- In the browser, the rAF callbacks queued during a long task run in a frame whose timestamp is from **before** the task. Measured: the callback ran at t=553 ms with `ts=105`.
- `timing()` in Reanimated sees a negative runtime (`now - startTime < 0`) and resets `startTime` to that stale timestamp. The next real frame (ts≈554) then has runtime ≥ 450 ms, so the turn finishes in one frame.
- A row press re-renders the queue and the card together: new vendor data, row highlight, and side. Its click task is much longer than the flip button's (330-460 ms vs 250 ms at 8x). On a slower machine or pane, like the QA browser, it exceeds the 450 ms turn and the whole animation is skipped. The flip button's lighter update loses only part of its turn, which is why it looked fine.
- The Jest QF1 test passed because the mocked rAF always passes the current time, so there is never a stale frame timestamp.

### Fix
- File: `src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`, in the rotation effect only.
  ```ts
  const turn = withTiming(target, { duration: FLIP_DURATION_MS, easing: FLIP_EASING });
  rotation.set(reduceMotion ? target : withDelay(1, turn));
  ```
  It adds the `withDelay` import and a comment explaining why.
- `withDelay` waits while frame times are earlier than the update, with no clamp. It then starts the inner `withTiming` with the first frame that is at least 1 ms after the update, so the full 450 ms turn plays. The cost is at most one extra frame before the turn starts.
- Unchanged:
  - The reduced-motion branch, which still sets the target directly.
  - The `rotation === target` guard (QF3).
  - The controlled/uncontrolled side logic and the test IDs.
  - `VendorRegistrationScreen.tsx`, `use-vendor-workspace`, and `BatchQueue/*`.
- This plan's QF10 says `IdCardPreviewPanel` is untouched. The bug lives in the shared panel's animation start, so the fix had to go there. The change is one effect line and does not affect the panel's API. The Add dialog preview uses the same panel and benefits from the same fix. Its VD tests and `IdCardPreviewPanel.test.tsx` pass.

### Regression tests added
Added to `src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`, in `describe('queue select flips to front')`, before QF7:
- Helper `selectWithSlowUpdate(select)`. While `select` runs, it wraps `requestAnimationFrame` so the callbacks queued during the update get the start time of a frame from before the update (`FLIP_DURATION_MS + 100` ms earlier). Later frames get the real time. This is what a browser does after a long task.
- `it.each` "still turns over when the selection update delays the first frame", with three cases. Each changes the vendor and the side in the same update, as the real press does, then asserts the turn with `expectTurnToFront()`: rotation between 90 and 180 at 25 %, between 0 and 90 at 75 %, and 0 at the end, with the label and hint showing the front.
  - **another row:** Bravo on the back, then press Charlie.
  - **the selected row:** Bravo on the back, then press Bravo again.
  - **the Edit toggle:** Bravo on the back, then open Delta's editor.
- "with reduced motion a slow selection update still switches to the front instantly": rotation is 0 after one frame.

Results:
- **Before the fix:** the 3 animated cases fail (`Expected: > 90, Received: 0` at 25 % of the turn, an instant jump). The reduced-motion case passes, because it is a guard.
- **After the fix:** all 4 pass.

### Browser check after the fix (same harness, 8x CPU unless noted)
| Action | In-between values |
|---|---|
| Row CEB-VND-2026-0132 (2 runs) | 11, 10 |
| Re-select the selected row (2 runs) | 10, 10 |
| Flip button back → front | 11 |
| 1x CPU: row / same row / flip button | 11 / 10 / 10 |
| `prefers-reduced-motion: reduce`: row / same row | 0 / 0 (instant -1 → 1, as required) |

## Commands (from `citypass-portal/`)
| Command | Result |
|---|---|
| `npx jest …VendorRegistrationScreen.test.tsx -t "BUG-1"` before the fix | 3 failed, 1 passed |
| `npx jest src/screens/vendors/VendorRegistration/__tests__/` after the fix | 10 suites, 181 / 181 passed (including the VD Add-dialog tests and `IdCardPreviewPanel.test.tsx`) |
| `npx jest` (full) | 66 suites, 698 / 698 passed (694 earlier plus 4 new) |
| `npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, no warnings or errors |

## Scope
- Changed:
  - `IdCardPreviewPanel.tsx`: the effect line, the import and the comment.
  - `VendorRegistrationScreen.test.tsx`: the new helper and 4 tests. Existing tests are unchanged.
- Not changed: `citypass-backend/`, `citypass/`, the account menu, role refresh, and the vendor dialog preview code.
- Nothing was committed or deployed, and the dev server on :8092 kept running. The temporary debug logging added to the panel during diagnosis was removed: the final diff against the original is only the fix.

---

# Cycle 2: BUG-1 retest failed with `withDelay(1)`

- **Status:** FIXED (replaces the cycle 1 fix).
- **Input:** `ui-test-report.md`, section "Cycle 2 retest". A row press gave samples -1, -0.99, 1 with 0 in-between values, while the flip button animated.

## Reproduction
I added two main-thread blocks to the Playwright harness: a 700 ms busy loop in a capture `click` listener (before the commit), and the same loop 40 ms after the click (after the turn has started).

Results with the cycle 1 code (`withDelay(1)`):

| Condition | Row press | Flip button |
|---|---|---|
| 700 ms block before the commit | 10 in-between values (animated) | not run |
| 700 ms block after the turn started | **0** (-1 → 1) | **0** (-1 → 1) |

QA's samples (-1, **-0.99**, 1) show the turn did start and then jumped to the end. That is the second case: a long task while the card is turning. The row press triggers more follow-up work after the commit than the flip button: new card data, the row highlight, the panel's second render from layout. In the slower QA pane, that follow-up work blocks longer than the remaining turn.

## Root cause (complete)
`withTiming` follows a wall clock: `progress = (frameTime - startTime) / 450`. Two kinds of main-thread block skip it:
1. **Block before the first frame** (cycle 1): the first frame after a long update reports a time from before the update. `withTiming` adopts that time as its start, so the turn is already over at the next frame. `withDelay(1)` fixed only this case.
2. **Block while turning** (cycle 2): any frame that arrives more than the remaining turn later ends the turn. A rAF- or `setTimeout`-deferred start, as suggested, does not help here. It still uses a wall-clock `withTiming`. I checked this with the regression test below.

## Fix
In `src/screens/vendors/VendorRegistration/IdCardPreviewPanel/IdCardPreviewPanel.tsx`, the rotation effect now calls `rotation.set(reduceMotion ? target : withFlipTurn(target))`.
- `withFlipTurn` is a small custom Reanimated animation (`defineAnimation`, a public API). It eases over `FLIP_DURATION_MS` with the same `FLIP_EASING`, but counts time **frame by frame**. Each frame adds `clamp(now - lastFrame, 0, FLIP_MAX_FRAME_STEP_MS = 50)`.
  - A stale (earlier) frame time adds 0 ms.
  - A long block adds at most 50 ms, so the turn slows down instead of being skipped.
  - At normal frame rates (≤ 50 ms per frame) it is identical to the 450 ms `withTiming`.
- `withDelay`/`withTiming` are no longer imported. The cycle 1 change is fully replaced.
- Unchanged: the reduced-motion instant path, the `rotation.get() === target` guard (QF3), mid-turn reversal (the new turn starts from the current angle, as before), the props and API, and the controlled/uncontrolled side.
- The Add dialog preview uses the same panel and gets the same behaviour.
- Native: Reanimated runs this as a UI-thread worklet. Native testing is deferred, because portal testing is web-first.

## Regression test (strengthened)
The helper in `VendorRegistrationScreen.test.tsx` is now `withSlowSelection(select, check, blockedMs = FLIP_DURATION_MS + 250)`. It replaces `selectWithSlowUpdate` and models both blocks around a real selection, which changes the vendor and the side in one update:
- callbacks queued during the update get a frame time 700 ms before the press
- the next frame gets the real time, so the turn can start
- every later frame is 700 ms ahead, as if a 700 ms task ran while the card was turning.

The tests themselves are the same:
- `it.each` with another row (Charlie), the selected row (Bravo) and the Edit toggle (Delta). Each asserts `expectTurnToFront()`: rotation between 90 and 180 at 25 %, between 0 and 90 at 75 %, and 0 at the end, with the label and hint showing the front.
- A reduced-motion case: rotation 0 after one frame.

Results of `npx jest …VendorRegistrationScreen.test.tsx -t "BUG-1"`:

| Panel code | Result |
|---|---|
| `withDelay(1, withTiming(…))` (cycle 1 fix) | 3 failed (`Received: 0` at 25 %), 1 passed |
| `withTiming` started in a `requestAnimationFrame` from the effect, with cleanup | 3 failed (`Received: 0`), 1 passed |
| `withFlipTurn` (this fix) | 4 passed |

## Browser check (headless Chromium, :8092, 1440x900, 20 ms sampler, after a reload)
In-between values (cos between -0.98 and 0.98):

| Condition | Row press (0131) | Selected row | Flip button |
|---|---|---|---|
| 1x CPU | 11 | 11 | 11 |
| 8x CPU | 11 | 11 | 11 |
| 20x CPU | 4 (frames ~100 ms apart; still turns through -0.66, -0.17, 0.45, 0.8) | 11 | 9 |
| 700 ms block in the click, before the commit | 11 | 11 | 11 |
| 700 ms block after the turn started | **11** (was 0) | 10 | **11** (was 0) |
| Both 700 ms blocks | 11 | 11 | 11 |
| Reduced motion with a 700 ms post-start block | 0 (instant -1 → 1, as required) | 0 | not run |

## Commands (from `citypass-portal/`)
| Command | Result |
|---|---|
| `npx jest` (full) | 66 suites, 698 / 698 passed |
| `npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, no warnings or errors |

## Scope
- Changed:
  - `IdCardPreviewPanel.tsx`: `withFlipTurn`, the `FLIP_MAX_FRAME_STEP_MS` constant, the effect line and the imports.
  - `VendorRegistrationScreen.test.tsx`: the `withSlowSelection` helper and the 4 BUG-1 tests.
- Not touched: `citypass-backend/`, `citypass/`, the account menu, role refresh, the vendor dialog preview code, and `VendorRegistrationScreen.tsx`.
- Nothing was committed or deployed, and the dev server on :8092 kept running. The temporary variant swaps used to check the test were reverted: the panel matches the saved fix.
