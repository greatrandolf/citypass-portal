# Feature plan: card-read-progress

- **Date:** 2026-11-30
- **App:** CityPass Verifier, `citypass/` (Expo SDK `~58.0.26`, React Native 0.88.1, Android QR scanner). **Every app path below is relative to `citypass/`**, and app commands (`npx jest`, `npx tsc --noEmit`, `npx expo lint`) run from `citypass/`. This plan lives in `citypass-portal/docs/features/` because the orchestrator asked for it there. The verifier's own plans are in `citypass/docs/features/`, and the closest one is `printed-id-match`.
- **Scope:** the automatic card-capture step on the Scanner tab (native only). No backend change.
- **Testing this cycle:** Jest component and unit tests, typecheck and lint only. No device or simulator run (the policy is web-first, and OCR is native only). **A device smoke test on an Android development build is a release prerequisite** (step 9).

## Request
The user said: "after scanning QR Code, and then Capturing text, is it possible to show percentage with progress bar? from vendor ID, name, association, business type, valid until?" The user approved building it, and later asked for the bar to be **animated**.

While the card is photographed and read after a CityPass QR scan, the capture panel shows:
- an animated progress bar with a percentage
- a checklist of the five printed details (Vendor ID, Name, Association, Business type, Valid until), each ticked with a subtle animation as it is read

Details read on earlier photos stay ticked. Once all five are read, the panel shows a distinct "Checking with records…" state while the server check runs. 100% means "read", not "matches".

## Current flow (inspected)
- `src/screens/scanner/Scanner/ScannerScreen.tsx`, `autoReadAndCheck` (lines 91-134):
  - It runs up to `AUTO_READ_ATTEMPTS` (3) photos, waiting `AUTO_READ_RETRY_MS` (800 ms) between them.
  - Each photo goes through `viewfinder.takePicture()`, then `readCardPhoto` (on-device OCR; it deletes the photo), then `parseCardText` to give a `CardReading`.
  - The **first single photo** where `isReadingComplete` is true (only **Vendor ID + name**) is sent straight away with `check(qr, toPrintedCard(reading))`. Association, business type and expiry are optional, and the server marks missing ones `unread`.
  - Nothing is merged across photos.
  - `autoRun` (a ref counter) makes a cancelled or superseded run stop at its next step (`stale()`).
  - `resetPrinted` is called on a new scan, Cancel and finish.
- `src/screens/scanner/Scanner/CardCapture/CardCapture.tsx` renders the capture step. It receives `reading` (`ocrBusy`), `checking` (`usePassCheck().checking`), `error` (`captureError`), `onRetry`, `onCancel` and `onTypeInstead`.
  - Titles: `CARD_READING_TITLE` 'Reading the card…', `CARD_CHECKING_TITLE` 'Checking the registry…' and `CARD_UNREADABLE_TITLE`.
  - It shows a spinner, and an `accessibilityLiveRegion="polite"` on the title plus message block.
- `src/utils/card-ocr.ts`:
  - `CardReading` has five nullable fields.
  - `splitDetails` always fills the three text fields as a prefix: name, then association, then business type. The only exception is `fit()`, which drops a field over 200 characters to null.
  - `toPrintedCard` sends the Vendor ID plus every read field.
- Server `citypass-backend/functions/src/lib/printed-card.ts`, `compareCard`:
  - The Vendor ID and the expiry are compared exactly.
  - Name, association and business type are compared with OCR tolerance, and are **re-split at word boundaries across the three fields**. This assumes the three fields' words are one card's text, in card order.
- `src/utils/scan-status.ts` has `CARD_FIELDS` (field and label, in display order) and `NOT_READ`. The result screen's `CardChecks` uses ✓ to mean "Matches".
- Web: `src/services/text-recognition.web.ts` returns `isTextRecognitionSupported() === false`, so `ScannerScreen` opens the typed `PrintedIdCard` step and never renders `CardCapture`.
- Reanimated `4.7.1` and `react-native-worklets` `0.13.0` are already in `citypass/package.json`. Jest uses `react-native-reanimated/jest/resolver`. `babel-preset-expo` adds the worklets plugin automatically when the package is installed (`node_modules/babel-preset-expo/build/configs/expo.js` lines 104-111). **Nothing in `citypass/src` uses Reanimated yet**, so this is its first use in the verifier. The portal's `IdCardPreviewPanel` (and its test) is the reference pattern: `useReducedMotion` plus `withTiming`, with the test mocking `useReducedMotion` and reading `getAnimatedStyle`.

## Decisions
- **D1 Merge across photos, anchored on the Vendor ID (recommended, and safe enough).** The merge is a pure function `mergeCardReading(previous, next)` in a new `src/utils/card-read-progress.ts`. It applies these rules in order:
  1. **No Vendor ID on the new photo:** the photo contributes nothing, and the merged reading is unchanged. Details cannot be tied to a card without its ID.
  2. **No merged ID yet:** the new photo's reading becomes the merged reading, and its ID is the run's anchor.
  3. **A different Vendor ID from the anchor:** this is treated as **another card**. The merge restarts from the new photo (`restarted: true`), and details from the two IDs are never combined. This is the only case where progress can go down (see D5).
  4. **The same Vendor ID:**
     - **Text group (name, association, business type) comes from one photo.** The new photo's three text fields replace the merged ones only when the fields it read are a **strict superset** of those already merged. When they do, all three are taken together from that photo, including its nulls. Otherwise the merged ones are kept. This keeps the server's word re-split valid: the words of the three fields are always one photo's text, in card order, so words are never duplicated or lost between fields, which would cause a false "Does not match". Because `splitDetails` fills a prefix, the groups are almost always nested, so this rule is also monotonic.
     - **Expiry:** the first one read is kept (`previous.expiryDate ?? next.expiryDate`). It is parsed on its own by a strict regex, so it is safe to take from another photo with the same ID.
- **D2 The checklist shows exactly what will be sent.** Ticks and percentage are derived from the merged reading, and `toPrintedCard(merged)` is the payload. 100% therefore means all five fields are in the request body, never that they match.
- **D3 When the check runs:**
  - As soon as the merged reading has all five fields, the check is sent. No more photos are taken.
  - If the attempts run out and the merged reading has at least the Vendor ID and the name (`isReadingComplete`, unchanged), that partial reading is sent, as today. The server marks the missing fields `unread`.
  - Otherwise the panel shows "Couldn't read the card", as today.
  - **Behaviour change:** a photo with only the ID and name (or four fields) no longer sends straight away. Up to two more photos are taken to fill the missing fields. See Q1.
- **D4 Mixed-card risk (accepted residual).**
  - Merging is limited to photos in **one run** (at most 3 photos, about 2-4 s) with the **same Vendor ID**. Text fields always come from one photo.
  - A swap to a different card with a **different** ID restarts the merge (D1.3).
  - The remaining case is two physical cards with the **same** Vendor ID, for example a genuine card and an altered copy, swapped within the run. A field missing on one could then be "matched" from the other. Because the inspector holds the phone and the card, and the window is seconds, this is accepted.
  - Every field sent is still compared with the record on the server, so an altered field that is read still shows "Does not match".
  - The stricter option, no merge for sending, is in Q2.
- **D5 Progress is monotonic within a run.**
  - Under D1 and D2 the read count never goes down, except when a different Vendor ID restarts the merge (D1.3).
  - When the merge restarts, a polite notice replaces the message line: "A different Vendor ID was read. Reading the card again."
  - **Reset to 0** happens on:
    - Try again (start of `autoReadAndCheck`)
    - a new QR scan (`onScan` calls `resetPrinted`)
    - Cancel / Scan again (`resetPrinted`)
    - Type the printed ID instead (`onTypeInstead`)
    - finishing (`finish` calls `resetPrinted`)
  - A stale run (its `autoRun` value is superseded) never updates progress. Every `setCardProgress` call is guarded by `stale()`.
- **D6 States and copy.** The constants are exported from `CardCapture`.
  - **Reading:**
    - Title `CARD_READING_TITLE` 'Reading the card…' (unchanged).
    - Bar label "Details read", with the percentage shown as text ("60%").
    - Count line `"3 of 5 details read"`.
    - Helper text `CARD_READ_MEANING` = "Read means the text was found on the card. It is checked against the records next."
  - **Checking:**
    - Title `CARD_CHECKING_TITLE` changes to **'Checking with records…'**.
    - Spinner. The bar stays at its final value. Cancel stays disabled, as today.
    - Count line "All 5 details read", or "3 of 5 details read" for a partial send.
    - The checklist is frozen.
  - **Failed** (unreadable, or the check failed): the title and error are unchanged. The checklist and bar stay visible, showing what was read, so the inspector sees which detail was missing.
  - **Checklist row status text** is "Read" or "Not read yet". The panel never says "Matches", "Valid" or "Verified".
  - **Icons:** the read marker is `check-circle`. The unread marker is a new `circle-outline` icon (`radio_button_unchecked` / `circle`). Each marker is paired with words, so colour is never the only signal. The ✓ glyph that `CardChecks` uses for "Matches" is avoided.
- **D7 Animation (required).**
  - **Bar fill:**
    - A `useSharedValue(percent)` drives `width: \`${fill.value}%\`` on an `Animated.View` inside the track.
    - When the percentage **increases**: `withTiming(percent, { duration: PROGRESS_FILL_MS, easing: Easing.out(Easing.cubic) })`, with `PROGRESS_FILL_MS = Motion.progressFill = 300`.
    - When it **decreases** (a reset or a restart), it is set instantly, so the bar is never seen animating backwards.
    - With **reduced motion**, every change is set instantly.
    - Width percentage is chosen over `scaleX` so the rounded ends are not distorted. The track is 8 px and the cost is a single small layout per frame for 300 ms.
    - `withSpring` is not used, because overshooting past 100% would misstate progress.
  - **Tick:**
    - Each row has a `useSharedValue(read ? 1 : 0)`. A row that is already read on mount does not animate.
    - When a row turns from unread to read, it animates to 1 with `withTiming` over `TICK_MS = Motion.surfaceEnter` (200 ms).
    - The marker style is `opacity: v` and `transform: [{ scale: 0.6 + 0.4 * v }]`.
    - With reduced motion, the value is set to 1 instantly. When a row goes back to unread, it is set to 0 instantly.
    - The unread marker is drawn statically, so a row is never blank.
  - **Reduced-motion API (installed `react-native-reanimated@4.7.1`, from its type definitions):**
    - `useReducedMotion(): boolean`. It reads the system setting **at app start**, and changes do not re-render (`lib/typescript/hook/useReducedMotion.d.ts`).
    - The `ReduceMotion` enum is `System` / `Always` / `Never`, and animation configs default to `System` (`lib/typescript/commonTypes.d.ts`).
    - The plan branches explicitly on `useReducedMotion()`, as the portal does, so that Jest can test it by mocking the hook. The default `ReduceMotion.System` in the config stays as a backstop.
    - The planner had no web access in this session, so the developer **must confirm this against the versioned docs** before coding: `https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/` and the Reanimated `useReducedMotion` / accessibility pages linked from it.
  - Motion stays subtle: no pulsing, no looping shimmer, and no animation in the checking state other than the existing `ActivityIndicator`.
- **D8 Accessibility.**
  - **Bar:**
    - `accessible`, `accessibilityRole="progressbar"`, `accessibilityLabel="Card details read"`.
    - `accessibilityValue={{ min: 0, max: 100, now: percent, text: '3 of 5 details read' }}`.
    - testID `card-read-progress`.
  - **Rows:** each is one accessible element with the label `"<label>: Read"` or `"<label>: Not read yet"`, and testID `card-read-field-<field>`. The marker's `Animated.View` has testID `card-read-tick-<field>`.
  - **Quiet announcements:**
    - The live region (`accessibilityLiveRegion="polite"`) moves to the **title only**. It then announces state changes (Reading, then Checking, then Couldn't read) and the restart notice, but not each tick.
    - The count, bar and checklist are **not** in a live region.
    - No `AccessibilityInfo.announceForAccessibility` call is made per field.
- **D9 Theme.**
  - Track `theme.surfaceContainerHighest`, fill `theme.primary`.
  - Read marker `theme.success` (text stays `onSurface`), unread marker `theme.outline`.
  - Count and helper text `theme.onSurfaceVariant`.
  - No colour literals (theme rule).
  - Spacing comes from `Spacing`, and the radius is `Radius.full` for the track and fill.
  - Type: `Typography.labelLg` for the percentage, `labelMd` for row labels, `bodyMd` for helper text.
  - Light and dark mode work through `useTheme()`.
- **D10 Component placement.**
  - The new `CardReadProgress` lives in the screen folder (`Scanner/CardCapture/CardReadProgress/` with `index.ts`, `styles.ts` and `CardReadProgress.tsx`), because only this screen uses it (`ui-design-system`).
  - The only `packages/ui` change is one new icon name.
  - No new dependency.

## Open questions (with the defaults this plan uses)
- **Q1 Wait for all five, or check at ID + name as today?**
  - Default: wait for all five, up to the attempts limit (D3). This is what makes 100% and "Checking with records…" meaningful.
  - Cost: a card whose footer always glares now takes up to two more photos (about 1.6 s plus capture and OCR) before the partial check.
  - Alternative: send at ID + name as today. The bar would then usually stop at 40-80% when the check starts.
- **Q2 Merge for sending, or for display only?**
  - Default: send the merged reading (D1, D4).
  - Stricter alternative: show merged progress, but send only one photo's reading, the best single photo. This removes the same-ID swap risk, but progress could then show 100% while fewer fields are sent, which breaks D2.
- **Q3 On a different Vendor ID mid-run:** restart (default, D1.3), or ignore the new photo and keep the first ID? Restarting also recovers from an early OCR misread of the ID.
- **Q4 Should `AUTO_READ_ATTEMPTS` rise** (for example to 4) now that the photos fill fields in? Default: no change (3).

## Architecture notes
- **Reuses:**
  - `parseCardText`, `isReadingComplete`, `toPrintedCard` and `CardReading` (`src/utils/card-ocr.ts`)
  - `CARD_FIELDS` and its labels (`src/utils/scan-status.ts`)
  - `CardCapture`, `Card`, `Button`, `Icon`
  - `useTheme`, the `Typography`, `Spacing`, `Radius` and `Motion` tokens
  - Reanimated 4.7.1 (`useSharedValue`, `useAnimatedStyle`, `withTiming`, `Easing`, `useReducedMotion`, `Animated.View`)
  - the `autoRun` / `stale()` guard
  - the text-recognition fake (`jest/fakes/text-recognition.ts`, queued reads)
- **New:**
  - `src/utils/card-read-progress.ts`:
    - `EMPTY_READING: CardReading`
    - `mergeCardReading(previous, next): { reading: CardReading; restarted: boolean }`
    - `readFields(reading): CardField[]`, in `CARD_FIELDS` order
    - `readProgress(reading): { read: number; total: 5; percent: number }`, where percent is `Math.round(read / 5 * 100)`, so 0, 20, 40, 60, 80 or 100
    - `isReadingFull(reading): boolean`
    - All of these are pure.
  - `src/screens/scanner/Scanner/CardCapture/CardReadProgress/`:
    - the bar, the percentage, the count, the helper text and the five rows
    - exports `PROGRESS_FILL_MS` and `TICK_MS`
  - `Motion.progressFill = 300` in `src/constants/theme.ts`.
- No new packages and no new Expo APIs. Reanimated is already installed.

## Affected areas
- **Screens:** `ScannerScreen`:
  - the merged reading state, the trigger rule (D3), the reset points (D5), the restart notice and the stale guard
  - props passed to `CardCapture`
- **Components:**
  - `CardCapture` (new props `readFields`, `notice`; the checking title; the live region only on the title; renders `CardReadProgress`)
  - new `CardReadProgress`
  - `packages/ui` `Icon` (one new icon name)
- **Hooks / services / types:**
  - new `src/utils/card-read-progress.ts`
  - `card-ocr.ts` is unchanged
  - `usePassCheck` is unchanged (its `checking` flag drives the checking state)
- **Navigation:** none.
- **APIs / backend:** none. The `PrintedCard` payload shape is unchanged, and the merged values pass the same `fit()` limits.

## Dependencies and risks
- **Packages:** none. Reanimated 4.7.1 and worklets 0.13.0 are already dependencies.
- **Native / dev build needed:** no new native code. **However**, this is the verifier's first runtime use of Reanimated. If the installed Android development build was made before Reanimated and worklets were added to `package.json`, it will crash at import. The device smoke test (step 9) must use a build that includes them. Rebuild with `npx expo run:android` or `eas build --profile development` if not.
- **Risks:**
  - **Behaviour change in when the check runs (D3, Q1).** Existing `CardCapture.test.tsx` tests that send a 4-field card on the first photo now wait through all attempts:
    - "another vendor's name … Valid Until not read"
    - "an over-long OCR line is not sent"
    - They need `RETRIES_DONE` timeouts and may assert on the extra photos. These are intended edits, and they must keep asserting the same payload and result.
  - **Server re-split correctness.** This is mitigated by the one-photo text group (D1.4). A unit test covers a wrapped name split differently on two photos.
  - **Mixed card.** See D4 and Q2.
  - **Stale updates.** A run cancelled during the 800 ms wait or during OCR must not set progress for the next run. Every state write is guarded by `stale()`, and a test covers it.
  - **Announcement noise on Android TalkBack.** The live region is limited to the title (D8). This is checked in code and on the device.
  - **`useReducedMotion` is read once at app start.** Toggling the OS setting while the app runs takes effect after a restart. This is accepted, and is the same as the portal.
  - **Jest and Reanimated.** The first Reanimated test in `citypass/`. Follow the portal pattern: mock only `useReducedMotion`, use `jest.useFakeTimers()`, and use `getAnimatedStyle` cast as in the portal test. If the citypass Jest preset has problems with Reanimated's JS implementation, fix it in the test setup, not by mocking animations out.
  - **Web.** `CardCapture` is never rendered when `isTextRecognitionSupported()` is false. The new component must still typecheck and bundle for web (Reanimated supports web).
  - **Performance.** At most 5 shared values plus 1, and a 300 ms width tween. This is negligible next to the camera preview.

## Implementation steps
1. **Pure progress and merge logic.**
   - Add `src/utils/card-read-progress.ts` (D1, D2), with a header comment that points to `compareCard`'s re-split as the reason for the one-photo text group.
   - Add `src/utils/__tests__/card-read-progress.test.ts`:
     - every rule in D1
     - monotonic count across sequences
     - percent values (0, 20, 40, 60, 80, 100)
     - `readFields` order
     - `isReadingFull`
2. **Theme and icon tokens.**
   - Add `Motion.progressFill: 300` to `src/constants/theme.ts`.
   - Add `'circle-outline': { ios: 'circle', material: 'radio_button_unchecked' }` to `packages/ui/src/Icon/icons.ts`.
3. **`CardReadProgress` component** (`CardCapture/CardReadProgress/`).
   - Props: `readFields: readonly CardField[]`, `frozen?: boolean` (checking state).
   - It renders the bar, the percentage text, the count line, the helper text `CARD_READ_MEANING` and the five rows, in `CARD_FIELDS` order.
   - Animation as in D7, accessibility as in D8, theme as in D9. Styles go in `styles.ts`, and inline styles only for runtime colours.
   - Export `PROGRESS_FILL_MS` and `TICK_MS`.
   - Add `__tests__/CardReadProgress.test.tsx` for CRP14-CRP21.
4. **`CardCapture` integration.**
   - Add props `readFields: readonly CardField[]` and `notice: string | null`.
   - Change `CARD_CHECKING_TITLE` to 'Checking with records…'.
   - Move `accessibilityLiveRegion` to the title `Text`.
   - Render `CardReadProgress` below the heading in the reading, checking and failed states. Pass `frozen` while checking.
   - Show `notice` in place of the default message while reading.
   - Buttons and their behaviour are unchanged.
5. **`ScannerScreen` merge and trigger.**
   - Add `const [cardProgress, setCardProgress] = useState<CardReading>(EMPTY_READING)` and `const [readNotice, setReadNotice] = useState<string | null>(null)`.
   - In `autoReadAndCheck`:
     - Keep a local `merged = EMPTY_READING`, and reset the state to it at the start.
     - After each `parseCardText`, check `stale()`, then call `mergeCardReading`. Set the notice when `restarted` is true, then call `setCardProgress(merged)`.
     - When `isReadingFull(merged)`, call `setOcrBusy(false)` and `check(qr, toPrintedCard(merged))` (the existing result and failure handling).
     - After the loop, when `isReadingComplete(merged)`, send the partial reading the same way. Otherwise show the existing error messages.
   - Reset `cardProgress` and `readNotice` in `resetPrinted` and `onTypeInstead`.
   - Pass `readFields={readFields(cardProgress)}` and `notice={readNotice}` to `CardCapture`.
   - Do not change the gate, viewfinder, torch or typed-step code.
6. **Screen and flow tests** in `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx`:
   - Add a `describe('card read progress')` block for CRP1-CRP13.
   - Update the two existing tests named under Risks (timeouts and photo counts only). Their payload and result assertions stay the same.
7. **Regression and web check.**
   - The existing typed-step and web tests (`where OCR is unsupported (web)…`, `ScannerScreen.test.tsx`) pass unchanged.
   - Run `npx jest`, `npx tsc --noEmit` and `npx expo lint` from `citypass/`.
8. **Docs.** Add a short note to `citypass/docs/features/printed-id-match/feature-plan.md`, or a "Related" line in this plan, recording the D3 trigger change. No other docs.
9. **Release prerequisite (not this cycle): device smoke test.**
   - Use an Android development build that includes Reanimated.
   - Scan a real printed card in good light. Expect the bar to animate up to 100%, then the checking state, then the result.
   - Partly cover the footer. Expect 80%, a partial check after 3 photos, and the result showing "Valid until: Not read".
   - Turn the OS "Remove animations" setting on and restart the app. Expect the bar and ticks to jump.
   - With TalkBack on, expect only the title changes to be announced, and the progress bar to read its value.
   - Check light and dark mode.

## Acceptance criteria
Unless stated otherwise, the screen-level criteria are verified in `CardCapture.test.tsx` with `textRecognitionControl.setSupported(true)` and queued synthetic reads. Here, "ID-only photo" means `['ID NO: <VALID.id>']`, and `VALID_CARD_LINES` is the existing full card.

**Progress and checklist**
- **CRP1** Given a CityPass QR is scanned on a device with text recognition, when the capture step opens, then `card-capture-step` contains `card-read-progress` at 0%:
  - `accessibilityValue.now === 0`, the text "0%", and "0 of 5 details read"
  - five rows `card-read-field-{vendorId,fullName,associationName,businessType,expiryDate}`, in that order, labelled Vendor ID, Name, Association, Business type and Valid until, each with the a11y label `"<label>: Not read yet"`
- **CRP2** Given the first photo reads only the Vendor ID, when it has been processed, then the bar shows 20% and "1 of 5 details read". `card-read-field-vendorId` has the label "Vendor ID: Read", and the other four are "Not read yet".
- **CRP3 Merge and monotonic.** Given these photos for the same Vendor ID:
  - photo 1 reads ID + name + association (no business line, no Valid Until)
  - photo 2 reads ID + Valid Until only

  then, after photo 2, the bar shows 80% and Vendor ID, Name, Association and Valid until are "Read". Given a photo 3 that reads only the ID, the bar still shows 80% and no row changes to "Not read yet".
- **CRP4 Text fields from one photo.**
  - Rule (unit): `mergeCardReading` takes name, association and business type together from the newer photo only when the set it read is a strict superset of the merged set. Otherwise all three are kept from the earlier photo. The fields of two photos are never mixed.
  - Unit test: photo 1 is `{ fullName: 'MARIA VICTORIA F.', associationName: 'GALLARDO OSMENA TEST ASSOC', businessType: null }`, and photo 2 is `{ fullName: 'MARIA VICTORIA F. GALLARDO OSMENA', associationName: 'TEST ASSOC', businessType: 'DRY GOODS' }`. The merged reading equals photo 2's three text fields exactly.
- **CRP5 Payload equals the checklist.** Given photo 1 reads ID, name, association and business type, and photo 2 reads ID and Valid Until, when the check runs, then `fakeScans.__calls.verifyQrCards` has one entry:
  - `vendorId`, `fullName`, `associationName` and `businessType` from photo 1
  - `expiryDate: '2099-12-31'` from photo 2

  The checklist showed 100% before the check.
- **CRP6 Photos without a Vendor ID contribute nothing.** Given photo 1 is the full card without its `ID NO` line, and photo 2 is an ID-only photo, then after photo 1 the bar is at 0%. After photo 2 it is at 20%. If the attempts then run out, the check is not sent (no name read for that ID) and the unreadable panel shows.
- **CRP7 Different card restarts.** Given photo 1 reads Vendor ID A with name and association, and photo 2 reads a different Vendor ID B with only the ID, then after photo 2:
  - the bar shows 20%, and only Vendor ID is "Read"
  - the notice "A different Vendor ID was read. Reading the card again." is shown
  - any later check payload contains only fields from photos with ID B (unit and screen test)

**Check trigger and checking state**
- **CRP8** Given the merged reading reaches all five fields on photo N (N ≤ 3), then the check is sent at once. `takePictureAsync` is called exactly N times, and `verifyQr` exactly once. Example: `[VALID_CARD_LINES]` gives 1 photo, which is the existing test, still green.
- **CRP9 Checking state.** Given all five fields are read and `check` is in flight:
  - the title is exactly "Checking with records…" (`CARD_CHECKING_TITLE`)
  - `card-reading-spinner` is shown and the bar reads 100% / "All 5 details read"
  - "Cancel / Scan again" is disabled
  - the title "Reading the card…" is not shown

  To test this, hold the fake scan service's `verifyQr` pending, or assert synchronously after the last read.
- **CRP10 Partial fallback.** Given, across all `AUTO_READ_ATTEMPTS` photos, the merged reading has the ID and the name but not all five, when the last photo is processed, then the check is sent once with only the read fields. While it runs, the checking title shows with "3 of 5 details read" (for 3 fields). The result screen shows the unread fields as "Not read", as today.
- **CRP11 Unreadable.** Given the merged reading never has both the ID and the name, when the attempts run out, then the existing "Couldn't read the card" panel shows the existing messages, and no `verifyQr` call is made. The checklist stays visible and shows what was read: for example, the existing test with an ID-only photo shows 20% with Vendor ID "Read".
- **CRP12 Label meaning (rule, code and render).**
  - The capture panel shows the helper text `CARD_READ_MEANING` and the row status words "Read" / "Not read yet".
  - The panel never renders the words "Matches", "Valid", "Verified" or the ✓ glyph. A query test checks this on the 100% and checking states.
  - The progress bar's accessibility label is "Card details read".

**Reset and stale runs**
- **CRP13 Reset.** In each of these cases the checklist and bar start again from 0%, and no tick from the earlier capture remains:
  - **(a) Try again:** after a failed capture that ended at 20%, pressing Try again shows 0% before the first new photo is processed.
  - **(b) Cancel / Scan again:** pressing it removes the panel. The next CityPass scan opens it at 0%.
  - **(c) Type the printed ID instead:** removes the panel. The typed step is unchanged.
  - **(d) Stale run:** a run is cancelled during the retry wait after photo 1 (ID-only), and a new QR is scanned. Its panel starts at 0%, and the old run's later steps never change it. The test asserts progress after the old run's wait would have passed.
  - **(e) A failed check:** after `CARD_CHECK_FAILED`, the panel keeps the checklist until Try again, which resets it as in (a).

**Accessibility, theme and platform**
- **CRP14 Progress bar a11y.** `card-read-progress` has:
  - `accessibilityRole="progressbar"` and `accessibilityLabel="Card details read"`
  - `accessibilityValue` equal to `{ min: 0, max: 100, now: <percent>, text: '<n> of 5 details read' }` for each of 0, 20, 40, 60, 80 and 100
- **CRP15 Rows a11y.** Each `card-read-field-<field>` is one accessible element whose label is `"<label>: Read"` or `"<label>: Not read yet"`. The marker icon is hidden from assistive tech (the `Icon` default). Read and unread differ in icon **and** words, not only in colour.
- **CRP16 Quiet announcements (rule, code).**
  - In `CardCapture`, `accessibilityLiveRegion` is set only on the title element (or on the title plus the restart notice).
  - `CardReadProgress` contains no `accessibilityLiveRegion` and no `AccessibilityInfo.announceForAccessibility`.
  - A test asserts that the element with the live region holds the title text, and does not contain the count or the checklist.
- **CRP17 Theme.** Rendered with the light and then the dark scheme:
  - the track background equals `theme.surfaceContainerHighest`, and the fill equals `theme.primary`
  - the read marker colour is `theme.success`, and the unread marker is `theme.outline`
  - Rule: no colour literals in `CardReadProgress/` or `CardCapture/` (lint/grep), and spacing and radius come from `Spacing` and `Radius`.
- **CRP18 Web and unsupported OCR unchanged.** Given `isTextRecognitionSupported()` is false, when a CityPass QR is scanned, then the typed `PrintedIdCard` step opens as today: no `card-capture-step`, no `card-read-progress`, no photo taken. The existing test "where OCR is unsupported (web)…" and all `PrintedIdCard` / typed-ID tests pass without edits.

**Animation**
These tests use `jest.useFakeTimers()`, a `useReducedMotion` mock as in the portal's `IdCardPreviewPanel.test.tsx`, and `getAnimatedStyle` on `card-read-progress-fill` and `card-read-tick-<field>`.
- **CRP19 Bar animates to the percentage.**
  - Given reduced motion is off and the read fields change from 1 to 3, then after one frame (16 ms) the fill `width` is strictly between `'20%'` and `'60%'`.
  - After `PROGRESS_FILL_MS + 50` ms it equals exactly `'60%'`.
  - The animation's final target equals `readProgress(...).percent` for every count from 0 to 5 (a parametrised test).
- **CRP20 Reduced motion: the bar jumps.** Given `useReducedMotion()` returns true, when the read fields change from 1 to 3, then after one frame (16 ms) the fill width already equals `'60%'`, with no intermediate value.
- **CRP21 Ticks animate in, subtly.**
  - Given reduced motion is off, when a row turns from unread to read, then after one frame its marker's `opacity` is between 0 and 1 and its `scale` is between 0.6 and 1. After `TICK_MS + 50` ms they are exactly `opacity: 1, scale: 1`.
  - With reduced motion on, they are `1` / `1` after one frame.
  - A row that is already read when the component mounts shows `1` / `1` at once (no animation on mount).
  - Unread rows show the static unread marker at full opacity.
- **CRP22 Never animates backwards.** Given the bar is at 60%, when the read fields drop to 1 (a restart) or to 0 (a reset), then after one frame the width already equals the new value (`'20%'` / `'0%'`), with motion on or off.
- **CRP23 Motion limits (rule, code).**
  - Bar duration `PROGRESS_FILL_MS = Motion.progressFill = 300` with `Easing.out(Easing.cubic)`. No `withSpring`, `withRepeat` or looping animation.
  - Ticks use `TICK_MS = Motion.surfaceEnter`.
  - Animations use Reanimated's `useSharedValue`, `withTiming` and `useAnimatedStyle`, and do not re-render React per frame.

**Pure logic, scope and gates**
- **CRP24 Unit tests** in `src/utils/__tests__/card-read-progress.test.ts` cover:
  - every D1 rule (no ID, first anchor, different ID restart, text-group superset or keep, expiry first-wins)
  - `readProgress` percent values
  - `readFields` order
  - `isReadingFull`
  - Property: for any sequence of readings with the same ID, the read count never decreases.
- **CRP25 Scope (rule).**
  - No changes in `citypass-backend/`, `src/utils/card-ocr.ts`, `src/services/`, `usePassCheck`, `Viewfinder/` or `PrintedIdCard/`.
  - `package.json` and the lockfile are unchanged: no new dependency.
  - The `PrintedCard` payload shape is unchanged.
- **CRP26 Gates.**
  - `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass from `citypass/`.
  - The only edited existing tests are the two named under Risks, and only their timeouts and photo counts change. Their payload and result assertions are unchanged.
  - New tests cover CRP1-CRP24.
- **CRP27 Release prerequisite (not this cycle).** The device smoke test in step 9 has been run on an Android development build that includes Reanimated, and the result is recorded in the release review. Until then, the release review may not report RELEASE READY for device behaviour.

## Expected changed files
All paths are under `citypass/`, except this plan.
- `src/utils/card-read-progress.ts` (new)
- `src/utils/__tests__/card-read-progress.test.ts` (new)
- `src/constants/theme.ts` (adds `Motion.progressFill`)
- `packages/ui/src/Icon/icons.ts` (adds `circle-outline`)
- `src/screens/scanner/Scanner/CardCapture/CardReadProgress/index.ts` (new)
- `src/screens/scanner/Scanner/CardCapture/CardReadProgress/styles.ts` (new)
- `src/screens/scanner/Scanner/CardCapture/CardReadProgress/CardReadProgress.tsx` (new)
- `src/screens/scanner/Scanner/CardCapture/CardCapture.tsx`
- `src/screens/scanner/Scanner/CardCapture/styles.ts`
- `src/screens/scanner/Scanner/CardCapture/index.ts` (new exports)
- `src/screens/scanner/Scanner/ScannerScreen.tsx`
- `src/screens/scanner/Scanner/__tests__/CardReadProgress.test.tsx` (new)
- `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx` (new `card read progress` block, plus two timing-only edits)
- optional: `docs/features/printed-id-match/feature-plan.md` (a note on the D3 trigger change)
- `citypass-portal/docs/features/card-read-progress/feature-plan.md` (this plan)

Not expected to change: `citypass-backend/**`, `src/utils/card-ocr.ts`, `src/services/**`, `src/hooks/use-pass-check.ts`, `Viewfinder/**`, `PrintedIdCard/**`, `ScanResult/**`, `package.json`, `package-lock.json`, `jest.setup.tsx` (unless the Reanimated test setup needs it; if so, justify it in the dev report).

---

## Amendment A: floating green progress bar on the camera (user request, 2026-11-30)

User: "Please use only a floating progress bar with green color. that can be seen when camera is pointing to ID"

### Changes
- **A1. Floating bar on the camera.** While the card is being read (`pendingQr` set, `step === 'auto'`), an animated progress bar floats over the live camera preview, inside the `Viewfinder` frame near the bottom edge of the card guide, with an inset. It stays visible while the camera points at the ID and does not cover the card guide's centre.
  - The fill is green: `theme.success` (#166534 light / #86EFAC dark), on a translucent dark track so it reads on any camera image.
  - The percentage label (for example "60%") sits on or beside the bar, with legible contrast over video.
  - Rounded pill shape.
- **A2. "Only".** The bar is the only progress indicator.
  - Remove the five-row field checklist and the in-panel bar (`CardReadProgress` rows) from the `CardCapture` panel.
  - The panel keeps its title/message (Reading / Checking with records… / Couldn't read), the restart notice, and its buttons (Cancel; Try again and Type instead on failure).
  - The progress logic (`card-read-progress.ts` merge, anchor, restart, trigger) is unchanged.
- **A3. Animation stays.** The fill uses the same `withTiming` animation (`Motion.progressFill`, 300 ms, ease-out). A drop in value jumps instantly. With reduced motion the bar jumps straight to the value.
- **A4. Visibility.**
  - Shown during reading and the checking freeze, at 100%.
  - Hidden when the read has failed (the panel shows the error), when no QR is pending, on the typed step, and on web (no OCR; unchanged fallback).
  - Resets with the existing resets.
- **A5. Accessibility.**
  - The floating bar keeps `accessibilityRole="progressbar"`, the label "Card details read" and `accessibilityValue` {min 0, max 100, now, text "N of 5 details read"}.
  - It is not a live region; only the panel title stays live.
  - It is not touchable (`pointerEvents="none"`), so it never blocks the camera.

### Superseded
- CRP1–CRP3 and CRP5 assertions about the five checklist rows and their "Read" / "Not read yet" words.
- CRP12's row wording.
- CRP14/15 row accessibility.
- CRP21 tick animation.

Percent, payload and trigger assertions in those criteria still hold, checked against the floating bar.

### New acceptance criteria
- **CRP28.** During auto read, the floating bar (`testID="card-read-float"`) renders inside the Viewfinder frame. It has `pointerEvents="none"`, its fill colour is `theme.success` in both light and dark mode, its track is translucent, and the percentage text equals the merged read percent (0/20/40/60/80/100).
- **CRP29.** `CardCapture` renders no field checklist rows and no in-panel progress bar. Its title, message, notice and buttons behave as before.
- **CRP30.** The floating bar is hidden on failure, on the typed step, when idle (no pending QR) and on web. It shows 100% during the checking freeze.
- **CRP31.** Animation: the fill animates to the target (mid-frame between the old and new values; ends exactly at the percent). Reduced motion jumps. A decrease jumps.
- **CRP32.** Accessibility: `progressbar` role and value as in A5. The bar is not a live region.
- **CRP33.** Device check on the connected Galaxy S22 (SM-S906N, Android 15): the bar is visible over the camera while pointing at an ID, the green fill animates, and the percentage is legible. Screenshot recorded.
