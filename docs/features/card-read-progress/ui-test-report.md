# UI test report: card-read-progress (cycle 1)

- **Date:** 2026-11-30
- **Tester:** orchestrator session.
- **Scope:** Verifier (`citypass/`) capture step. On-device OCR (`expo-text-extractor`) is native-only. On web, `text-recognition.web.ts` reports it as unsupported and the capture step falls back to typing the ID, so the progress UI cannot be shown in the browser. Per the web-first policy (no simulator or device run unless the user asks), no visual run was done this cycle.

## What was exercised
- Component tests drive the real `ScannerScreen` → `CardCapture` → `CardReadProgress` with the text-recognition and camera fakes. `npx jest src/screens/scanner src/utils/__tests__/card-read-progress.test.ts` gave 9 suites and 162 tests passed (run by the orchestrator, this cycle).
- They cover:
  - progress ticks across 3 photos and merge
  - the restart on a different Vendor ID
  - the "Checking with records…" freeze at 100%
  - Try again / new scan resets
  - the animation target equal to the percentage
  - the reduced-motion jump
  - the `progressbar` role and value
  - live-region scoping

## Not tested (open, release prerequisite CRP27)
- Visual appearance, animation smoothness, light and dark mode, and real ML Kit reads on an Android development build that includes Reanimated 4.7.1 / worklets 0.13.0. Steps are in `implementation-notes.md`.

## Bugs
None found in this cycle's tests.
