# UI test report: queue-select-flip-front (cycle 1)

- **Date:** 2026-11-30
- **Tester:** orchestrator.
- **Setup:** built-in browser, http://localhost:8092/vendors (emulators), 1440×900 light, signed in as `qa-adminonly@example.test` (synthetic).

| AC | Result | Evidence |
|---|---|---|
| Back shown before selection | PASS | Clicking the preview's flip button changes its label from "Show back of card" to "Show front of card", so the card is showing the back. |
| QF1: row click on the back flips to the front, animated | PASS | Clicked row CEB-VND-2026-0134 (Prescilla I. Sabrani). 150 ms after the click the card wrapper's transform was `matrix3d(-1, 0, 0, 0, 0, 1, …)`, i.e. mid-rotation (not an instant swap). After about 850 ms the flip button reads "Show back of card" (front showing), and the screenshot shows the front with "PRESCILLA I. SABRANI", "PS" and her association. |
| QF9: no focus move | PASS | `document.activeElement` is a DIV (the clicked row area), not the card or the flip button. The page did not scroll. |

Not exercised in the browser, covered by component tests: the Edit toggle path, re-clicking the same row, checkbox/search/save not flipping, reduced motion, the 375 px layout, and the Add dialog preview not being affected.

**Open bugs:** none.

---

## Cycle 1 correction and BUG-1 (follows the acceptance review's minor 1)
The acceptance reviewer pointed out that `matrix3d(-1, …)` is 180° (the back), not a mid-turn angle. So the QF1 "animated" evidence above was wrong. Re-measured with a 20 ms `setInterval` sampler. A timer is used because the browser pane is hidden, which throttles rAF but not intervals; `document.visibilityState` was `visible`. The sampler records the first value (cos θ) of the card wrapper's `matrix3d`:

| Action | Samples | In-between values (between -0.98 and 0.98) | Values seen |
|---|---|---|---|
| Control: press the preview's own flip button (front → back) | 146 | **11** | 1, 0.99, 0.95, 0.91, 0.82, 0.69, 0.49, -0.1, -0.41, -0.63 … -1 |
| Press row CEB-VND-2026-0132 while the card shows the back | 145 | **0** | -1 → 1 (an instant jump) |

### BUG-1 (Major, QF1): selecting a row while the back is showing swaps to the front instantly, with no turn animation
- **Steps:** on /vendors at 1440 px, press the preview flip button so the card shows the back, wait, then click another queue row.
- **Expected:** the card turns back to the front over ~450 ms, like the flip button does (QF1).
- **Actual:** the transform goes straight from cos = -1 to cos = 1 with no in-between frames. The Jest QF1 test passes, so the test setup doesn't match the real browser. A likely cause is that the card or panel is re-mounted or re-keyed when the previewed vendor changes, so it mounts at the front instead of animating. Or the rotation value is reset instead of animated when the vendor id changes. The regression test must reproduce the real flow: the vendor changes AND the side changes in the same update.

---

## Cycle 2 retest after fix-report.md (withDelay(1) fix)
Same setup: built-in browser (pane hidden, `visibilityState` visible, `hasFocus` true), 1440 px, 20 ms `setInterval` sampler, page reloaded so it loads the new bundle.

| Action | Samples | In-between values | Values |
|---|---|---|---|
| Row press CEB-VND-2026-0131 while the back is showing | 146 | **0** | -1, -0.99, 1 (still a jump) |
| Control: flip button, same conditions, right after | 149 | **10** | animated |

**BUG-1 still reproduces in this environment (FAIL).** The fix passes in the fixer's Playwright run at 8x CPU, but not in the Claude built-in browser pane. A 1 ms `withDelay` does not cover the stale frame timestamp here: the row press task is long enough that the delayed animation's own start time is also stale. A sturdier fix is needed, one that does not depend on how long the click task runs. For example: start the turn from a fresh frame (inside a `requestAnimationFrame` or `setTimeout(0)` that runs after the commit), or drive the timing from `performance.now()` captured at the first real frame.

---

## Cycle 3 retest after fix-report "Cycle 2" (frame-stepped withFlipTurn)
Same setup. The page was reloaded so it ran the new bundle.

| Action | Samples (3 s) | In-between values | Values |
|---|---|---|---|
| Row press CEB-VND-2026-0130 while the back is showing | 144 | **144** | -0.69 → -0.68 → -0.61 → -0.4 … (still turning when the sampler stopped) |
| Shortly after (~5 s) | — | — | cos = 0.99999: ended on the front; the label reads "Show back of card" |

- **Environment note:** the built-in browser pane is hidden. It ran `requestAnimationFrame` at about 1.5 fps (3 callbacks in 2 s). With the frame step capped at 50 ms, the 450 ms turn takes about 9 frames there, i.e. several seconds. In a visible tab at 60 fps it takes ~450 ms; the fixer's headless Chromium run measured 11 in-between values at 1x, 8x and 20x CPU.
- **What matters for BUG-1:** the card now visibly turns instead of jumping. **BUG-1: FIXED.**

**Open bugs:** none.
