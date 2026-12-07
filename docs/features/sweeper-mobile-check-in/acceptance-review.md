PASS

# Acceptance review: sweeper-mobile-check-in

Reviewer: acceptance-reviewer, 2026-12-07, after fix cycle 1 and the cycle 2 UI re-test. This was a read-only review: no source file was edited. Every check below was run in this review. Earlier reports were read for context but were not used as evidence unless noted.

## Checks run in this review

| Check | Where | Result |
|---|---|---|
| `npx jest --ci` | `citypass/` | exit 0: 62 suites, 814 tests passed, 0 failed |
| `npx tsc --noEmit` | `citypass/` | exit 0, no output |
| `npx expo lint` | `citypass/` | exit 0, no errors or warnings |
| `npx expo config --type introspect --json` | `citypass/` | exit 0. Version `1.2.0`. `CAMERA`, `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` are present. `ACCESS_BACKGROUND_LOCATION` and `FOREGROUND_SERVICE_LOCATION` appear only as `tools:node="remove"` / `blockedPermissions`. There is no `RECORD_AUDIO`. |
| `npx expo-doctor` | `citypass/` | 1 check fails: SDK patch/minor drift in `expo`, `@expo/ui`, `expo-file-system`, `expo-glass-effect`, `expo-image`, `expo-router`, `expo-splash-screen` and `jest-expo`. That is the same set the developer recorded before the feature. `expo-location` and `expo-crypto` are not listed. |
| `npm run lint` | `citypass-backend/functions/` | exit 0 |
| `npm run build` | `citypass-backend/functions/` | exit 0 |
| `npm test` | `citypass-backend/functions/` | exit 0: 24 files, 475 tests |
| `npm run test:emulator` | `citypass-backend/functions/` | exit 0: 29 files, 683 tests. It used the isolated `firebase.test.json` ports. The shared emulators on 8080/9099/9199/5001 were still running afterwards and were not touched. |
| Static greps | `citypass/src` | No `sweeperCheckIns`. No `persistentLocalCache` or `enableIndexedDbPersistence`. No `getDay(`, `getHours(` or `getMinutes(` in `sweeper-schedule.ts`. No `expo-media-library`. No `exif` or `additionalExif` outside tests. `expo-location` is imported only by `src/services/location.ts`. No `console.*` in the new sweeper code. No hex literals in `src/screens/sweepers`, `src/navigations` or `AccountScreen`. |
| `android/` mtime | `citypass/android` | No file is newer than `package.json`, and there is no `ios/` folder |

I did not re-run `npm run dev:check-in -- … --rating 7` myself, because the permission classifier blocked it. AC-3's script part is judged from the code (`scripts/dev-check-in.ts:30-40`: `parseRatingArg` runs before `assertLocalEmulators` and any Firebase call, and `rating` is sent only when it was given, at `:98`). The emulator test covers the server side.

## Criteria

| ID | Status | Evidence (this review) |
|---|---|---|
| AC-1 Parse | MET | `functions/src/sweepers/input.ts:284-290`: absent or null gives null; otherwise `typeof number && Number.isInteger && 1..5`, else `invalid-argument` `RATING_MESSAGE`. `"rating"` was added to the allowed keys (`:250`). `test/unit/sweepers-input.test.ts:172-195` (1/4/5, absent/null, 0, 6, 2.5, "3", true, NaN, Infinity) passes in `npm test`. |
| AC-2 Stored | MET | `submit-route-check-in.ts:126,138` write `rating` to the doc and to `lastCheckIn`. Emulator test "AC-2 stores rating 4…" (`sweepers.test.ts:419`) passes. |
| AC-3 Backward compatible | MET | Emulator test "AC-3 … rating null everywhere" passes. The existing v2 cases pass in the full 683-test run. The rating cases sit in a separate appended `describe` (`sweepers.test.ts:406-475`). Dev script: see the note above. Limitation: the backend is untracked in git, so "only added lines" was checked by reading the file, not with a diff. |
| AC-4 Duplicate keeps rating | MET | `sweepers.test.ts:437-446`: the duplicate returns `rating: 4`, the doc and `lastCheckIn` still have 4, and there is 1 doc and 1 Storage object. It passes. The duplicate path reads the stored doc (`store.ts:260`, `c.rating ?? null`). |
| AC-5 Rejections unchanged | MET | `sweepers.test.ts:449-474`: outside-route, low-accuracy, no-active-shift and photo-invalid keep their codes and reasons. `rating: 9` gives `invalid-argument`. 0 docs, 0 objects and `lastCheckIn` null afterwards. It passes. |
| AC-6 Backend gates | MET | lint, build, test and test:emulator all exit 0 (table above). |
| AC-7 Role helpers | MET | `src/services/auth.ts:31-49`. `auth.test.ts` "modules and landing" passes. |
| AC-8 Vendor-only | MET | `ModulesDrawer.tsx` puts `Drawer.Protected guard={canSweep}` around `sweepers`, with `redirectTo={landingPath}`. `MenuButton.tsx` renders the seal unless the user has both modules. `modules-drawer.test.tsx` "vendor-only users (AC-8)" passes. The cycle 2 UI re-test confirmed the web redirects. |
| AC-9 Sweeper-only | MET | `role-routing.test.tsx:27-34` and the `modules-drawer.test.tsx` sweeper-only cases pass. `/sweepers/account` reuses `AccountScreen` with the "Street Sweepers" badge. |
| AC-10 Dual-module | MET | `swipeEnabled: scan && sweep`, the custom `ModulesDrawerContent` and `aria-selected` / selected state. `modules-drawer.test.tsx` and `web-a11y.test.tsx` pass. |
| AC-11 No module | MET | `RootNavigator.tsx`: `Stack.Protected guard={hasAnyModule} redirectTo="/home"`. The `/home` cases in `role-routing.test.tsx` pass unchanged. |
| AC-12 PIN activation | MET | `CreatePinScreen.test.tsx:82-89` "a Street Sweeper lands on /sweepers" and the inspector case pass. |
| AC-13 Vendor regression | MET (Deviation 1 accepted) | Full Jest passes. The vendor route files now live in `src/app/(app)/(scanner)/**`, the old `src/app/(scanner)` is gone, and the URLs are unchanged. Vendor screens only gain `leading={<MenuButton />}`, plus the Account note and wording (AC-29, BUG-5). See Deviation 1 below. |
| AC-14 Routes and shift | MET | `RouteListScreen.test.tsx` (fixed clock, statuses, "Check-in open until 8:00 AM") passes. Status is shown as text in a badge and in the accessible name. |
| AC-15 Schedule utils | MET | `sweeper-schedule.test.ts` passes. The getter grep is clean. |
| AC-16 Minimal reads | MET | `use-sweeper-board.ts:56-72` (`cleanerIdsFor` asks only for live assignments on the loaded routes). `sweeper-backend.ts` reads only four collections and uses `documentId() in` in chunks of 30. `firestore.ts` uses `initializeFirestore(app, {})`, the memory cache. The greps are clean. |
| AC-17 Refresh and errors | MET | `sweeper-backend.ts` now uses `getDocsFromServer` (BUG-1/2 fix). `use-sweeper-board.ts:94-113` loads on focus, every 60 s, sets `refreshFailed` on a failed refresh and `error` on a failed first load. `route-list-offline.test.tsx`, `sweeper-backend.test.ts` and the `RouteListScreen` refresh tests pass. |
| AC-18 Camera | MET | `CheckInCamera.tsx:58` `takePictureAsync({ quality: 0.8 })`. Retake deletes the file (`CheckInScreen.tsx:259-260`). The "camera (AC-18)" tests pass. No media-library. |
| AC-19 Location permission | MET | `use-location-fix.ts` requests only while the check-in screen is active, with denied, coarse and services-off states. The AC-19 tests pass. |
| AC-20 Live fix | MET | `location-fix.test.ts` and the CheckInScreen "live fix" tests pass. The polygon line is advice only, so it is not part of `locationBlocker`. |
| AC-21 Rating | MET | `StarRating` and the "rating (AC-21)" test (names, 44×44, selected state, the "Choose a work rating" reason) pass. |
| AC-22 Request | MET | CheckInScreen "request and accepted" passes. `toWireCheckIn` in `sweepers.firebase.ts:45-54` matches the wire body, and the `sweepers.firebase.test.ts` wire test passes. `newRequestId` uses `expo-crypto` `randomUUID`. |
| AC-23 Accepted | MET | The CheckInScreen accepted and duplicate tests pass. `runSend` drops the item (json + jpg) on accept (`use-check-in-outbox.tsx:189`). |
| AC-24 Rejection messages | MET | `check-in-errors.ts` matches the plan's table, and `toCheckInError` maps codes and reasons. `CheckInScreen.test.tsx:262-296` covers fixable (same ID, photo and rating, newest fix) and final (message + Done, item deleted). The "Retake after rejection gives a new ID" test passes. |
| AC-25 Account not allowed | MET | The `permission-denied` (no reason) case maps to `not-authorized`, and the test confirms it does not sign out. |
| AC-26 No silent loss | MET | The outbox is written before the first send (`saveCapture` and then `send`). Network errors are classified `retry`. The "no silent loss (AC-26)" test passes. |
| AC-27 Automatic retry | MET | AppState `active` triggers `retryAll` (`use-check-in-outbox.tsx:275-281`), and so does list focus (`RouteListScreen.tsx:46-49`). `inflight` gives one in-flight call per item. The RouteListScreen "automatic retry" tests pass. |
| AC-28 Survives restart | MET | `outbox-restart.test.tsx`, `check-in-outbox.test.ts` and the RouteListScreen "restart and retention" tests pass. `partitionOutbox` purges items older than 24 h and items of other owners. |
| AC-29 Leaving and signing out | MET (Deviation 6 accepted) | `usePreventRemove` plus `LeaveDialog` (Keep and leave / Discard / Stay). The "leaving (AC-29)" tests and the Account note tests pass. See Deviation 6 below. |
| AC-30 Privacy | MET | The watch is removed on blur and unmount (`use-location-fix.ts:84-88`, test passes). The camera file is deleted on both prepare outcomes (`CheckInScreen.tsx:186,191`). Outbox files are deleted on accept, final, discard, owner change and the 24 h purge. The privacy notice is shown. The greps are clean. |
| AC-31 Foreground only | MET | Introspect output (above). No file under `android/` changed, and there is no `ios/`. |
| AC-32 Dependencies | MET | `package.json`: `expo-location ~58.0.24`, `expo-crypto ~58.0.9`. No drawer, netinfo or media-library package. `app.json` has the plugin, the camera text and 1.2.0. expo-doctor reports no new problem (above). |
| AC-33 Web fallback | MET | `CheckInScreen.web.tsx`, `location.web.ts` and `check-in-outbox-files.web.ts`. `check-in-router.test.tsx` passes. |
| AC-34 Accessibility | MET | The AC-34 tests (announced banners, visible reasons, 44×44) and `web-a11y.test.tsx` pass. The hex grep is clean. NEW-1 is outside the AC bullets (see below). |
| AC-35 Mobile gates and scope | MET | jest, tsc and lint exit 0. For scope, see "Scope". Limitation: the repo is untracked (`??`), so scope was checked by file mtimes against `feature-plan.md`, not with `git diff`. |
| AC-36 Device check | NOT TESTABLE HERE (rollout) | A rollout check, not a gate (plan). It needs a user-approved EAS preview build and an Android phone. |

## Decisions on the deviations

- **Deviation 1 (a third AC-13 test edit): ACCEPTED.** I read `role-routing.test.tsx:48-59`. The case tests the No-modules home screen, so it needs a user with no module. TEST_SWEEPER stopped being one because of the intended change. Swapping to TEST_CCTO keeps the same assertions (name, role badge, sign-out, persisted session cleared). This edit follows directly from the AC-13(a) behaviour change, and it does not weaken any vendor assertion.
- **Deviation 6 (a photo taken before a rating can only be discarded): ACCEPTED. AC-29 is MET as narrowed.**
  - Plan M8 defines an outbox item as clientRequestId + route + fix + rating + photo. `parseOutboxItem` rejects an item without a 1–5 rating, so there is no stored form for a half-made capture.
  - Keeping a photo with no rating or fix would need a new "draft" state that the plan does not have.
  - The dialog still asks first, says plainly "The photo has not been sent. It will be deleted from this phone.", and offers Stay. Nothing is lost silently.
  - Any capture that can be sent still gets Keep and leave.
- **NEW-1 (web-only "Close drawer" overlay in the tab order): DOES NOT BLOCK PASS. Minor, follow-up.**
  - It comes from the vendored `react-native-drawer-layout` web `Overlay.js`. That file only toggles `pointerEvents`, so the `Pressable` keeps `tabIndex=0`.
  - The native `Overlay.native.js` sets the animated `aria-hidden: !active` and `pointerEvents: 'none'` while closed. So the Android production build, which is the only target, does not expose the overlay to TalkBack or focus.
  - On the web, check-ins show only the fallback. The defect has no visual or pointer effect and breaks no AC bullet.
  - It does break the "vendor-only experience unchanged" intent for web keyboard users, so it should be fixed in a follow-up.

## Defects

Nothing critical or major is open.

1. **[minor] web: the drawer "Close drawer" overlay (NEW-1).** Source: `citypass/src/navigations/ModulesNavigator/ModulesDrawer.tsx:27-46` (the overlay comes from `react-native-drawer-layout` `lib/module/views/Overlay.js`). It is a focusable, invisible full-screen button in the tab order for every module user on the web, inside an `aria-hidden` ancestor. **Expected fix:** while the drawer is closed, make the web overlay unfocusable, for example with `overlayStyle` / `drawerContent` options or a `.web` wrapper that sets `tabIndex={-1}` / `inert`. Alternatively, for single-module users, render the module stacks without the Drawer navigator. Add a `web-a11y` test for it.
2. **[minor] `citypass/src/hooks/use-sweeper-board.ts:17-31`: the module-level `lastBoard` and `sessionDistrictId` are never cleared on sign-out or user change.**
   - `resetSessionDistrict()` is called only by tests, although `implementation-notes.md` (BUG-1, "cleared by `resetSessionDistrict`") says otherwise.
   - The last loaded board, including cleaner full names, stays in memory for the life of the process after sign-out.
   - The offline fallback of `useSweeperRoute` can then serve it to the next signed-in sweeper.
   - The impact is low: the data is in memory only, and any active sweeper may read it from the server anyway. But it goes against the M4 / RA 10173 minimisation intent.
   - **Expected fix:** call `resetSessionDistrict()` when the auth uid changes or the user signs out, for example from `CheckInOutboxProvider`'s user-change effect or `useAuth` sign-out. Add a test.
3. **[nit] `citypass/src/utils/check-in-errors.ts:10`:** the doc comment still says final items are "deleted on dismiss or when leaving the screen". Since Deviation 5 they are deleted at once (`use-check-in-outbox.tsx:199-203`). **Expected fix:** update the comment.
4. **[nit] `citypass/src/screens/sweepers/CheckIn/CheckInScreen.tsx:223-233`:** `onSend` has `try/finally` and no `catch`, and it is called as `void onSend()`. If `outbox.send` ever rejected (for example "No such check-in."), the rejection would be unhandled. `onRetry` already catches. **Expected fix:** add `.catch` / `catch` that sets `localError`, like `onUpdateAndRetry`.

## Code review summary

- **Backend rating validation:**
  - Strict: number type, integer and 1–5. Strings, booleans, NaN and Infinity are rejected, and unknown keys are still rejected.
  - Auth (`requireSweeperStaff`) runs before the parse.
  - The duplicate check returns the stored rating, and a bad rating fails before any write.
  - Logs still carry only routeId, reason and uid.
- **Firestore reads:**
  - Only `sweeperDistricts`, `sweeperRoutes` (by district), active `sweeperAssignments`, and `sweeperCleaners` by ID in chunks of 30.
  - Never `sweeperCheckIns`. Memory cache only. Server-only reads, so offline is no longer reported as empty.
  - Doc mappers check types defensively.
- **Location privacy:**
  - Foreground only. Permission is asked only on the focused check-in screen, and the watch is removed on blur, unmount or accept.
  - The manifest blocks background and foreground-service location. Mocked fixes are blocked.
  - The location error callback passes no coordinates.
- **Photo privacy:**
  - No EXIF is requested, and the photo is re-encoded by the unchanged `prepareReportJpeg`.
  - The camera file is deleted on both outcomes. There is no gallery write.
  - Outbox paths are guarded by `SAFE_ID`. Items are owner-scoped and purged after 24 h. The web outbox stores nothing.
- **Error handling:**
  - Every data view has loading, error and empty states.
  - Outbox load failures still set `ready`. Send failures are classified, and the item is never lost silently.
  - The only gaps are the nit in defect 4 and defect 2.
- **Architecture:**
  - Thin routes in `src/app/(app)/…`. Screens are in `src/screens/sweepers/<Name>/` with `index.ts`, `styles.ts` and the component. Navigators are in `src/navigations/`.
  - There are no imports between `screens/scanner` and `screens/sweepers`. Schedule and geo are copied, not imported from the portal, and there are no app-to-backend imports.
  - Vendor screens import `MenuButton` from `@/navigations/ModulesNavigator`, as the plan prescribed.

## Scope

- Repo state: `citypass/`, `citypass-backend/` and `citypass-portal/` are untracked, so there is no `git diff`. I listed the files modified after `feature-plan.md` was written (mtime) and compared them with "Expected changed files".
- **Not in the plan's list, but justified:**
  - `citypass/expo-env.d.ts` (generated typed-route reference)
  - `src/navigations/RootNavigators/styles.ts` (`gestureRoot` for `GestureHandlerRootView`)
  - `jest/app-state.ts`, `jest/fakes/firestore-sdk.ts`
  - new test files `src/navigations/__tests__/web-a11y.test.tsx`, `src/services/__tests__/sweeper-backend.test.ts`, `src/screens/sweepers/RouteList/__tests__/route-list-offline.test.tsx`, `src/screens/sweepers/CheckIn/__tests__/outbox-restart.test.tsx`
  - the `AccountScreen.tsx` sign-out wording (BUG-5 fix, requested by QA)
- **Backend:** only the planned files changed, plus `qr-public-key.dev.pem`, which the test run generates.
- **Not changed:** `citypass-portal/src`, `firestore.rules`, `storage.rules`, `firestore.indexes.json`, other callables, `report-jpeg.ts`, `ScannerStack` / `ScannerTabs`, `android/`, `ios/` and `eas.json`. None of them appears in the modified list.
- No deploy, EAS command or commit was run by this review.

## Not testable here

- AC-36 (device check: drawer swipe, real permissions and GPS accuracy, a real accepted check-in coloring the portal map, airplane-mode retry), the Android back button, TalkBack and pull-to-refresh on a real device. These are rollout checks after a user-approved EAS preview build, not gates.

---

# Acceptance review, cycle 3 (after fix cycle 2), 2026-12-07

Verdict: PASS

_Saved by the orchestrating session from the acceptance reviewer's returned report, because the reviewer runs read-only._

**Gates run in this cycle, one at a time:**

| Check | Result |
|---|---|
| `citypass/`: jest | Exit 0. 63 suites, 824 tests. |
| `citypass/`: tsc | Exit 0 |
| `citypass/`: lint | Exit 0 |
| Backend: build | Exit 0 |
| Backend: lint | Exit 0 |
| Backend: `npm test` | Exit 0. 475 tests. |
| Backend: emulator tests | Exit 0. 683 tests, on isolated ports, project `demo-citypass`. |
| expo config introspect | Foreground location only. Background location is blocked. |
| expo-doctor | Only the patch-level version drift that existed before this feature. |

**Release-review items:**
1. **[MAJOR] Cached board kept across users: FIXED.** `setSweeperSessionUser` clears the cache on sign-out and when the uid changes. It is wired into every whole-state update in `use-auth.tsx`, before any screen renders. The cache is used only when `isConnectionError` is true. Five tests in `route-list-offline.test.tsx` cover this, and the same-user offline fallback (AC-26) still passes.
2. **NEW-1, drawer overlay tab stop: FIXED.** A rule in `global.css` hides it, and `drawer-overlay-web.test.tsx` checks it with the library's real `Overlay.js`.
3. **`onSend` catch: FIXED.** It shows `SAVE_FAILED`, and a test covers it.
4. **`check-in-errors.ts` comment: FIXED.**

**Criteria:** AC-1 to AC-35 are MET. AC-36 is a rollout-only device check. The fixes caused no regression.

**New non-blocking items:**
1. **[minor]** In `use-sweeper-board.ts`, a mounted route list or check-in screen keeps the previous account's data in its own React state when the uid changes without a sign-out. This can only happen on the web, through another tab. **Fix:** key the `(app)` navigator on `session.user.id`, or reset the hook state when the uid changes.
2. **[minor]** `drawer-overlay-web.test.tsx` imports `jsdom`, which is not declared in `package.json`. It resolves only through jest-expo's copy.
3. **[nit]** In `onSend`, the `SAVE_FAILED` advice ("free up space") is wrong when the save succeeded but the later send failed.
4. **[nit]** The NEW-1 CSS selector depends on the library's DOM and on the English `aria-label` "Close drawer".

**Still open, not defects:**
- **OBS-3:** on the web, focus does not move into the drawer when it opens.
- **OBS-4:** a refused read is worded as a connection error.

**Scope:** the changed files match the fix cycle 2 list. Nothing changed under `android/`, `ios/`, `eas.json`, the rules, `citypass-portal/src` or the backend source.
