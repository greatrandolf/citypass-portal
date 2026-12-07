# Acceptance review: card-read-progress (cycle 1)

**Verdict: PASS.** CRP1–CRP26 are MET. CRP27 (device smoke test) is a release prerequisite this review cannot verify. There are no critical or major defects.

The acceptance-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle (citypass/)
- `npx jest`: 40 suites, 468 tests passed. The feature subset (162 tests) has no console warnings.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- `npx expo export --platform web` and `--platform android`: exit 0. Reanimated and worklets compile on both.

## Criteria
- CRP1–CRP18: MET. This covers merge, restart, check trigger, checking state, read-not-match wording, resets, accessibility, theme tokens and the web fallback. The evidence is in `CardCapture.test.tsx`, `CardReadProgress.test.tsx` and `card-read-progress.test.ts`.
- CRP19–CRP23 (animation): MET.
  - `withTiming` width fill: mid-animation is between the old and new values, and the end value equals the percentage.
  - Reduced motion jumps straight to the value.
  - A drop in the value is set instantly, so the bar never animates backwards.
  - Ticks animate in; rows already read do not animate on mount.
  - Only timing animations are used: no spring and no loop.
- CRP24–CRP26: MET. A property test shows the read count never goes down. Scope matches the plan, and nothing in the backend, services, `card-ocr.ts`, `package.json` or the lockfile changed.
- CRP27: RELEASE PREREQUISITE, not verified.

## Defects
1. **[minor]** `card-read-progress.ts:61`: any different Vendor ID on a later photo restarts the merge. An OCR misread of the ID on photo 2 or 3 can then throw away a good earlier reading. The run ends with either "Couldn't read" or a false Vendor ID mismatch on a genuine card. Fix: don't restart when the merged reading is already complete (ID and name) and the new photo is not, or anchor on the QR's Vendor ID.
2. **[minor]** `ScannerScreen.tsx:144,155`: `await send(merged)` is inside the camera/OCR `try`. If `check` rejects, the scanner takes another photo and can send a second check, creating a duplicate scan record. Fix: break out of the loop, and send outside the `try` with its own catch.
3. **[nit]** `CardReadProgress.tsx:54-55`: compares against the current animated value, not the last target.
4. **[nit]** `ScannerScreen.tsx:116`: `if (!card) return;` leaves `ocrBusy` true. Unreachable today.
5. **[nit]** `CardReadProgress.tsx:67-72`: TalkBack hears the percentage twice. Hide the header row from accessibility.
