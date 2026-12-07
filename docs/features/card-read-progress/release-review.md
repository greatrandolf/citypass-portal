# Release review: card-read-progress

**Verdict: NOT READY.** The release-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

All code gates are green, and they were run this cycle: `npx jest` 40 suites / 468 tests, `npx tsc --noEmit` exit 0, `npx expo lint` exit 0. The diff is clean and its scope matches the plan. CRP1–CRP26 are MET.

## Blocking
1. **CRP27 has not been run.** It is the device smoke test on an Android development build that includes `react-native-reanimated` 4.7.1 and `react-native-worklets` 0.13.0.
   - This is the Verifier's first runtime use of Reanimated: an older dev build crashes at import on the Scanner tab.
   - Jest and `expo export` do not exercise the native worklets runtime, real ML Kit reads, TalkBack, or "Remove animations".
   - Run steps 1–8 under "Device smoke test" in implementation-notes.md. Record the device, Android version, build id and pass/fail per step, then run the release review again.

## Non-blocking
- **Minor 1** (`card-read-progress.ts:60`): a later Vendor ID misread restarts the merge. That can discard a good reading or send the misread ID. A misread ID gives `id-mismatch` and writes an audit `scans` doc for a genuine card. This is a new exposure versus sending at ID+name. Fix: anchor on the QR's Vendor ID, or don't restart once the merged reading is complete. Raise it to major if a false mismatch record is unacceptable.
- **Minor 2** (`ScannerScreen.tsx:144,155`): `send` is inside the photo-loop `try`. If `finish()`/`router.push` throws after a successful check, another check can be sent, creating a duplicate audit doc. Fix it before the device run: send outside the `try` with its own catch, plus a test where `check` rejects.
- **Nits:** compare against the last animation target; `ocrBusy` is left true on the unreachable `!card` path; the TalkBack percentage is read twice. Confirm the last one during the device TalkBack step.

## Limitations
The repo is untracked, so scope was judged by file mtimes rather than a diff.
