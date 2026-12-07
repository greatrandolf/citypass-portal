# Implementation notes: card-read-progress

- **Date:** 2026-11-30
- **App:** CityPass Verifier, `citypass/` (all paths below are relative to `citypass/` unless stated).
- **Plan:** `feature-plan.md` in this folder, CRP1-CRP27. Open questions Q1-Q4 use the plan's first-option defaults: wait for all five details (Q1), send the merged reading (Q2), restart on a different Vendor ID (Q3), keep `AUTO_READ_ATTEMPTS = 3` (Q4).
- Nothing was committed, deployed or built with EAS. No change to `android/`, `ios/`, `citypass-backend/`, `src/services/`, `src/utils/card-ocr.ts`, `src/hooks/use-pass-check.ts`, `Viewfinder/`, `PrintedIdCard/`, `ScanResult/`, `package.json`, `package-lock.json` or `jest.setup.tsx`. No new dependency.

## API check (D7, done before coding)
- **Expo SDK 58 docs** (`https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/`): install with `npx expo install react-native-reanimated react-native-worklets`, and the Babel plugin is configured automatically by `babel-preset-expo`, so no extra config is needed. The usage example uses `useSharedValue`, `withTiming(value, { duration, easing })`, `useAnimatedStyle` and `Easing` from `react-native-reanimated`.
- **Reanimated docs, `useReducedMotion`** (docs.swmansion.com, 4.x): it returns a boolean for whether the reduced-motion setting **was enabled when the app started**. Changing the setting does not re-render, and it works on Android, iOS and web.
- **Reanimated docs, `withTiming`**: `withTiming<T extends AnimatableValue>(toValue, config?: { duration?, easing?, reduceMotion? }, callback?)`. It animates numbers and suffixed strings like `"60%"`, and `reduceMotion` is a `ReduceMotion` value: `System` / `Always` / `Never`.
- **Installed package** (`node_modules/react-native-reanimated`, version `4.7.1`):
  - `lib/typescript/hook/useReducedMotion.d.ts`: `useReducedMotion(): boolean`, read at app start, with no re-render on change.
  - `lib/typescript/animation/timing.d.ts`: `TimingConfig { duration?: number (default 300); reduceMotion?: ReduceMotion (default System); easing? (default Easing.inOut(Easing.quad)) }`.
  - `lib/typescript/commonTypes.d.ts`: `enum ReduceMotion { System = 'system', Always = 'always', Never = 'never' }`.
- **Conclusion:** this matches the plan. The component branches explicitly on `useReducedMotion()`, as the portal's `IdCardPreviewPanel` does, so Jest can mock the hook. The default `ReduceMotion.System` stays as a backstop. The shared values are driven with `.get()` / `.set()`, again as in the portal.

## Files changed
New:
- `src/utils/card-read-progress.ts`:
  - `EMPTY_READING`, `mergeCardReading`, `readFields`, `readProgress`, `progressOf`, `isReadingFull`, `readCountText` and `CARD_DETAIL_COUNT`
  - a header comment that points to `compareCard`'s re-split, which is the reason the text group comes from one photo
- `src/utils/__tests__/card-read-progress.test.ts`: 20 tests (CRP4, CRP7 unit, CRP24)
- `src/screens/scanner/Scanner/CardCapture/CardReadProgress/CardReadProgress.tsx`, `index.ts`, `styles.ts`:
  - the bar, the percentage, the count, the helper text and the five rows
  - exports `PROGRESS_FILL_MS`, `TICK_MS`, `CARD_READ_MEANING`, `CARD_READ_PROGRESS_LABEL` and `READ_STATUS`
- `src/screens/scanner/Scanner/__tests__/CardReadProgress.test.tsx`: 29 tests (CRP12, CRP14-CRP17, CRP19-CRP23)

Edited:
- `src/constants/theme.ts`: `Motion.progressFill = 300`.
- `packages/ui/src/Icon/icons.ts`: `'circle-outline': { ios: 'circle', material: 'radio_button_unchecked' }`.
- `src/screens/scanner/Scanner/CardCapture/CardCapture.tsx`:
  - new props `readFields` and `notice`
  - `CARD_CHECKING_TITLE` is now 'Checking with records…'
  - new exports `CARD_READING_MESSAGE` and `CARD_RESTART_NOTICE`
  - the live region is on the title `Text` only, plus the restart notice while it is shown
  - renders `CardReadProgress` with `frozen={checking}` in the reading, checking and failed states
- `src/screens/scanner/Scanner/CardCapture/index.ts`: the new exports.
- `src/screens/scanner/Scanner/ScannerScreen.tsx`:
  - `cardProgress` / `readNotice` state
  - the merge in `autoReadAndCheck`, with every state write after OCR behind `stale()`
  - the D3 trigger: send at full, or partial after the last photo when `isReadingComplete`
  - resets in `autoReadAndCheck`, `resetPrinted` and `onTypeInstead`
  - `readFields` is memoised, then passed to `CardCapture`
- `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx`:
  - new `describe('card read progress …')` block with 15 tests (CRP1-CRP3, CRP5-CRP13, CRP16, CRP18)
  - two existing tests edited for timing only: "an over-long OCR line is not sent; the rest is checked" and "another vendor's name on the card gives Unregistered ID Card …". Each now has `RETRIES_DONE` on its first `findByText` and a `takePictureAsync` call-count assertion (`AUTO_READ_ATTEMPTS`). Their payload and result assertions are unchanged.
- `docs/features/printed-id-match/feature-plan.md`: a "Related: card-read-progress" note on the D3 trigger change (step 8).
- `citypass-portal/docs/features/card-read-progress/implementation-notes.md`: this file.

`CardCapture/styles.ts` (listed as expected) needed no change.

## Commands run (from `citypass/`)
| Command | Result |
|---|---|
| `npx jest src/screens/scanner` (after the code change, before the test edits) | 2 failed / 96 passed. The failures were exactly the two existing tests named under Risks (4-field cards now wait for the remaining photos). |
| `npx jest src/utils/__tests__/card-read-progress.test.ts` | 20 passed |
| `npx jest src/screens/scanner/Scanner/__tests__/CardReadProgress.test.tsx` | all passed |
| Mutation check: forced `reduceMotion = true` in `CardReadProgress`, then restored | 3 animation tests failed as expected (bar tween, tick tween, re-tick), which shows the tests detect a missing animation |
| `npx jest` (full suite, final) | **40 suites, 468 tests passed** |
| `npx tsc --noEmit` (final) | **exit 0, no errors** |
| `npx expo lint` (final) | **exit 0, no warnings** |
| grep for `#hex` / `rgb(` in `CardCapture/` | none (also asserted in `CardReadProgress.test.tsx`) |

## Deviations and interpretations
1. **`frozen` semantics.** While `frozen` (checking) is true, `CardReadProgress` keeps the fields it had on the render where it froze. The snapshot includes that render, because the last read and the start of the check are batched into one render. A first version that froze the previous render's value showed 80% in the checking state. A test now covers the batched case. The bar still animates to its final value after it freezes.
2. **Accessibility value text at 100%.** As CRP14 states, `accessibilityValue.text` is always `"<n> of 5 details read"`, including `"5 of 5 details read"`. The visible count line says "All 5 details read" at 5 (D6, CRP9).
3. **Unread marker.** The unread row renders a static `View` (testID `card-read-unread-<field>`) with the `circle-outline` icon at full opacity. The `Animated.View` with testID `card-read-tick-<field>` exists only while the row is read, so a row is never blank and the unread marker never fades.
4. **Restart notice live region.** CRP16 allows the restart notice to be a live region too. It is polite and only shown after a restart.
5. **Test location.** The `CardReadProgress` tests are in `src/screens/scanner/Scanner/__tests__/CardReadProgress.test.tsx`, as listed under "Expected changed files", not in the `CardReadProgress/__tests__/` folder named in step 3.
6. **Source-rule tests** (CRP16, CRP17 no colour literals, CRP23) read the component source in Jest. `@types/node` is not a dependency, so `fs` and `path` come from `jest.requireActual` with a local type, and `__dirname` is declared in the test file. No dependency was added.
7. **Test isolation.** The new describe block resets `cameraControl.takePictureAsync` (`mockReset` plus the same default implementation) in its own `beforeEach`, so a held photo from a failed test cannot leak into the next test. `jest/fakes/camera.tsx` is unchanged.
8. **Stale-run test (CRP13d)** uses real timers: it waits past the old run's 800 ms retry wait with `waitFor`, and the test has a 10 s timeout. An `act(() => sleep)` hung under the router renderer, so it was replaced.

## Device smoke test (release prerequisite, CRP27; not run this cycle)
Use an Android **development build that includes `react-native-reanimated` 4.7.1 and `react-native-worklets` 0.13.0**. This is the verifier's first runtime use of Reanimated, and an older build will crash at import. If unsure, rebuild with `npx expo run:android` or `npx eas-cli@latest build --profile development --platform android`, then start Metro with `npx expo start --dev-client`.

1. **Good light, full card:** sign in as an inspector, open the Scanner tab and scan a real printed CityPass card's QR. Expect:
   - the capture panel at 0%, then the bar fills smoothly (about 0.3 s per step) and each row's tick fades and grows in
   - 100% and "All 5 details read", then the title "Checking with records…" with a spinner and Cancel disabled
   - then the result screen
2. **Footer covered:** partly cover the "Valid Until" footer and scan again. Expect:
   - 80% and "4 of 5 details read" with Valid until "Not read yet"
   - 3 photos (about 2-4 s), then "Checking with records…" with 80% still shown
   - the result screen shows "Valid until: Not read"
3. **Unreadable:** cover the name and ID area. Expect "Couldn't read the card", with the checklist showing whatever was read (for example 20% with only Vendor ID read). Try again resets the bar to 0% and reads again. Cancel / Scan again and "Type the printed ID instead" remove the panel.
4. **Different card mid-read:** scan card A's QR and, during the read, swap to card B with a different Vendor ID in the frame. Expect the notice "A different Vendor ID was read. Reading the card again." and progress restarting from card B's details.
5. **Reduced motion:** turn on Android Settings, Accessibility, "Remove animations", then **force-stop and restart the app** (`useReducedMotion` is read at start). Scan again. Expect the bar and ticks to jump straight to their values, with no tween.
6. **TalkBack:** turn on TalkBack and scan. Expect only the title changes to be announced ("Reading the card…", "Checking with records…", "Couldn't read the card"), plus the restart notice, and not each tick. Focusing the bar reads "Card details read, progress bar, n of 5 details read" (wording varies by TalkBack version). Each row reads "<label>: Read" or "<label>: Not read yet" as one element.
7. **Theme:** repeat step 1 in light and dark system mode. Expect:
   - the track is a light/dark container grey and the fill is the primary colour (navy in light, light blue in dark)
   - read ticks are green and unread circles are outlined grey
   - text is legible in both modes
8. Record the result (device model, Android version, build id, and pass or fail per step) in the release review.

## Amendment A: floating green progress bar on the camera (A1-A5, CRP28-CRP32)

- **Date:** 2026-11-30. The app is `citypass/`, and the paths below are relative to it.
- Nothing was committed, deployed or built with EAS, and no build was installed. The Metro server already running on port 8081 was left alone; fast refresh delivers the change.
- No change to `android/`, `ios/`, `citypass-backend/`, `src/services/`, `src/utils/card-ocr.ts`, `src/utils/card-read-progress.ts`, `package.json` or `package-lock.json`. No new dependency.

### Design
- `Viewfinder` has a new optional prop, `progress?: ReactNode`. While `cardGuide` is on, the Viewfinder renders it inside the card guide (`testID="card-guide"`), in an absolutely positioned slot (`testID="card-guide-progress"`, `pointerEvents="none"`). The slot sits at `left/right/bottom: Spacing.smd` (12), so the bar runs across the bottom of the card guide and keeps clear of the centre. The Viewfinder knows nothing about card reading.
- `ScannerScreen` decides when the bar shows: `pendingQr && step === 'auto' && !readFailed`, where `readFailed = !ocrBusy && !checking && captureError !== null`. This is the same "failed" rule `CardCapture` uses. It passes `<CardReadProgress readFields={cardReadFields} frozen={checking} />`. The existing resets (`resetPrinted`, `onTypeInstead`, a new run) also clear the bar. On web the typed step is used, so no bar shows. The bar needs the card guide, which only renders while the camera is `ready`.
- `CardReadProgress` moved from `CardCapture/CardReadProgress/` to `Scanner/CardReadProgress/`, because it is no longer part of the panel. It is now only the floating bar:
  - a root row (`testID="card-read-float"`, `pointerEvents="none"`)
  - a pill track (`testID="card-read-progress"`, `theme.scrim`, which is translucent black, `Radius.full`, 12 px high) that carries the `progressbar` role, the label "Card details read" and `accessibilityValue` {0, 100, now, "N of 5 details read"}
  - a green `theme.success` fill (`card-read-progress-fill`)
  - the percentage (`card-read-percent`) on an opaque `inverseSurface` / `inverseOnSurface` pill, like the viewfinder's other pills, so it stays legible over video. It is `accessible={false}` and `importantForAccessibility="no"`, because the bar's value already reports it.
  - no live region
  - the Reanimated fill logic, unchanged: `withTiming` `Motion.progressFill` 300 ms `Easing.out(Easing.cubic)`, an instant jump on a decrease or with reduced motion, and the same `frozen` snapshot.
- `CardCapture` no longer has the `readFields` prop and no longer renders progress. Its title, message, restart notice, live regions and buttons are unchanged.

### Files changed
- `src/screens/scanner/Scanner/CardReadProgress/CardReadProgress.tsx`, `styles.ts`, `index.ts`: moved from `CardCapture/CardReadProgress/` and rewritten as the floating bar. The rows, count line, helper text, `ReadRow`, `TICK_MS`, `READ_STATUS` and `CARD_READ_MEANING` are removed.
- `src/screens/scanner/Scanner/CardCapture/CardCapture.tsx`: `CardReadProgress` and the `readFields` prop removed, and the doc comment updated.
- `src/screens/scanner/Scanner/CardCapture/index.ts`: the `CardReadProgress` re-exports removed.
- `src/screens/scanner/Scanner/Viewfinder/Viewfinder.tsx`: the `progress` prop and the slot inside the card guide.
- `src/screens/scanner/Scanner/Viewfinder/styles.ts`: `progressSlot`.
- `src/screens/scanner/Scanner/ScannerScreen.tsx`: `showReadProgress` and the `progress` prop on `Viewfinder`. `readFields` is no longer passed to `CardCapture`.
- `src/screens/scanner/Scanner/__tests__/CardReadProgress.test.tsx`: rewritten, 25 tests.
  - CRP32/CRP14: role, label and value for 0-5 read; the percentage text; no live region, checked in the source and the rendered tree.
  - CRP28: in light and dark, the fill is `theme.success` (#166534 / #86EFAC), the track is `theme.scrim` and is checked to be translucent `rgba` with 0 < a < 1, the shape is a pill, and the percentage pill uses theme colours. `pointerEvents="none"`.
  - CRP29: no rows, count or helper text.
  - No colour literals in `CardCapture/` or `CardReadProgress/`.
  - CRP31: the mid-frame tween, the end value for each percent, the reduced-motion jump, the decrease jump, and the frozen cases.
  - CRP23: the motion source rules.
  - The checklist-row and tick tests (CRP15, CRP21) were removed as superseded.
- `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx`: in the progress describe block, the row and count assertions became floating-bar assertions (`expectFloat`, `expectNoFloat`, `expectPanelWithoutProgress`). Changes and additions:
  - CRP1/CRP28: the bar is inside `viewfinder` and inside `card-guide`, in the bottom inset slot, `pointerEvents="none"`, the only progressbar, and not in the panel.
  - CRP5/CRP30: 100% during the checking freeze.
  - CRP6, CRP11, CRP13a, CRP13e/CRP30: hidden on failure; Try again shows it again at 0%.
  - CRP13b and CRP13c: hidden after Cancel and on the typed step.
  - CRP16/CRP32: no live region in the bar.
  - CRP18/CRP30: none on web (OCR unsupported).
  - New: "CRP30: no bar while idle" (before a scan and after the result) and "CRP29: the panel keeps its title, message, notice and buttons, with no progress inside".
- `citypass-portal/docs/features/card-read-progress/implementation-notes.md`: this section.

### Commands run (from `citypass/`)
| Command | Result |
|---|---|
| `npx jest src/screens/scanner` | 8 suites, 140 tests passed |
| Mutation check: dropped `&& !readFailed` in `ScannerScreen`, then restored | 4 `CardCapture.test.tsx` tests failed, as expected (hide on failure is covered) |
| Mutation check: forced `reduceMotion` to true in `CardReadProgress`, then restored | 2 animation tests failed, as expected (the tween is covered) |
| `npx jest` (full suite, final) | **40 suites, 466 tests passed**. The base cycle had 468; the net -2 is the removed checklist and tick tests minus the new bar tests. |
| `npx tsc --noEmit` (final) | **exit 0, no errors** |
| `npx expo lint` (final) | **exit 0, no warnings** (one unused import in the test fixed first) |
| `curl localhost:8081/status` | `packager-status:running` (the existing Metro, not restarted) |

### Deviations and interpretations
1. **Component location.** `CardReadProgress` moved out of `CardCapture/`, because the panel no longer uses it and the Viewfinder only takes a `ReactNode` slot. Export names `CardReadProgress`, `CARD_READ_PROGRESS_LABEL` and `PROGRESS_FILL_MS` are kept; imports are now from `@/screens/scanner/Scanner/CardReadProgress`.
2. **Percentage label colours.** The fill is `theme.success` on a translucent `theme.scrim` track, as specified. The percentage is on an opaque `inverseSurface` pill and not directly on the translucent track: white on a 0.45 scrim over a bright frame would be only about 3.4:1. This matches the viewfinder's existing pills.
3. **Count and helper lines removed.** "N of 5 details read" and "Read means…" were part of the old checklist area. Under A2 ("only"), only the bar and its percentage remain. The count survives as the bar's `accessibilityValue.text`.
4. **Left in place (out of scope or harmless):** `readCountText` in `src/utils/card-read-progress.ts` (logic file not to be touched; now unused in UI) and the `circle-outline` icon in `packages/ui/src/Icon/icons.ts` (now unused).
5. **Camera not ready.** The bar is drawn inside the card guide, which only renders when the camera is `ready`, so with no camera there is no bar. A card read cannot run without a camera anyway.
6. **CRP33 (device check on the Galaxy S22) was not done in this step.** The change reaches the phone through the running Metro (fast refresh). The screenshot and the visual check are left to QA.

### Device check to do (CRP33)
On the S22, scan a real card's QR. Expect:
- the green pill bar across the bottom of the dashed card guide, with the percentage pill at its right
- the fill animating up to 100%, and the bar staying at 100% during "Checking with records…"
- the bar gone on "Couldn't read the card", and back at 0% after Try again
- legible text in light and dark mode
