# UI test report: sweeper-mobile-check-in

**Verdict: FAIL.** There is one Major defect (BUG-1). With the real Firebase SDK, a route list that cannot reach Firestore shows "No districts yet" instead of the AC-17 error banner with Retry. Every gate passed in this cycle, and so did every Jest-covered criterion. Everything else checked on the web passed, apart from the minor and cosmetic defects listed below.

Tester: ui-qa-engineer, cycle 1, 2026-12-07 (Manila time 04:15 to 04:45, Monday, so the seeded 04:00–08:00 shifts were live).

## Environment
- **Mode:** web only, at the user's request ("web-first, no mobile simulator"). No device, simulator or emulator was used.
- **App:** `citypass/` (CityPass Verifier 1.2.0, Expo SDK 58), served by `CI=1 npx expo start --web --port 8093`. Port 8092 was already used by another session's portal server, which was left alone. The server was stopped at the end.
- **Browser:** Playwright 1.62.1 Chromium (headless), mobile emulation (`isMobile`, `hasTouch`, DPR 2).
  - Viewports: 375×812 in light and dark (`colorScheme`), plus 320×640 as an extra small-width check.
- **Backend:** the already-running local emulators on 127.0.0.1 (Auth 9099, Firestore 8080, Functions 5001, Storage 9199; project namespace `citypass-29c3b`). They were not started or stopped. `.env` has `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`.
- **Test data:**
  - The existing street-sweepers-v2 seed: District 2 with 16 seeded routes, plus other sessions' "QA District", "South District" and a "Route 17 · QA Test Route".
  - QA users were created by a scratch script that refuses any host other than `127.0.0.1` (guard checked: it exits 1 for `10.0.0.1`). The users are emulator-only with random passwords, which are not recorded here:
    - `qa-msc-vendor` (inspector)
    - `qa-msc-sweeper` (streetSweeper)
    - `qa-msc-adminsweep` (admin + streetSweeper)
    - `qa-msc-dual` (inspector + streetSweeper)
    - `qa-msc-super` (expanded Super Admin, all six claims)
    - `qa-msc-ccto` (ccto)
    - `qa-msc-longname` (inspector + streetSweeper, with a 76-character display name)
  - Each user has an active `officers/{uid}` doc with matching `roles`.
  - Two dev check-ins were added to the shared emulator data (see AC-2/AC-3).

## Gates run in this cycle

| Gate | Where | Result |
|---|---|---|
| `npx jest --ci` | `citypass/` | **PASS**: 59 suites, 789 tests |
| `npx tsc --noEmit` | `citypass/` | **PASS**: exit 0, no errors |
| `npx expo lint` | `citypass/` | **PASS**: exit 0, no errors or warnings |
| `npm test` | `citypass-backend/functions/` | **PASS**: 24 files, 475 tests |
| Targeted Jest (17 suites, 176 tests: drawer, routing, CreatePin, RouteList, CheckIn, outbox-restart, check-in-router, schedule, geo, location-fix, check-in-errors, check-in-outbox, auth, sweepers.firebase, hooks) | `citypass/` | **PASS** when run alone (`--json` output, 176/176) |
| `npx expo config --type introspect` | `citypass/` | See AC-31 |

Not run, because it is outside the gates I was given and it would start emulators: `npm run build`, `npm run lint` and `npm run test:emulator` in the backend. AC-6 is therefore only partly covered here.

Note on the targeted Jest run: it was first run while Chromium was driving the web app. In that run, 7 router suites each failed their first test with "Exceeded timeout of 5000 ms" (cold module load). Run alone, all 176 passed, and the full run also passed. This is not a product defect, but the router suites are close to Jest's 5 s default under CPU load (see OBS-2).

## Results per criterion

Evidence screenshots are in `screenshots/` with the prefix `msc-`.

| AC | Result | How it was checked / evidence |
|---|---|---|
| AC-1 Parse rating [bu] | PASS | `npm test` (backend) passes. `test/unit/sweepers-input.test.ts` "parseCheckInInput rating (sweeper-mobile-check-in AC-1)" covers 1/4/5, absent/null → null, and 0, 6, 2.5, "3", true, NaN and Infinity → `invalid-argument` with the exact message. |
| AC-2 Stored [be] | PASS (smoke) | `npm run dev:check-in -- --route d2-r02 --where inside --rating 4` against 127.0.0.1 returned `rating: 4, duplicate: false`. `sweeperCheckIns/6462f1cd-…` has `rating 4`, and `sweeperRoutes/d2-r02.lastCheckIn.rating` is 4. The emulator suite itself was not run. |
| AC-3 Backward compatible [be + cmd] | PASS (cmd part) | `dev:check-in --route d2-r03 --where inside` with no `--rating` was accepted, and the response, doc and `lastCheckIn` all have `rating: null`. `--rating 7` printed "--rating must be a whole number from 1 to 5" and exited 1. A bad `FIRESTORE_EMULATOR_HOST` is refused. The "diff contains only added lines" part is NOT TESTED: `citypass-backend/` is untracked in git, so there is no baseline. |
| AC-4 Duplicate keeps rating [be] | NOT TESTED | Needs `npm run test:emulator`, which was not in this cycle's gate list. Only the developer's earlier run covers it. |
| AC-5 Rejections unchanged [be] | NOT TESTED | Same reason as AC-4. |
| AC-6 Backend gates | PARTIAL | `npm test` PASS. `build`, `lint` and `test:emulator` were not run by QA (outside the requested gates). |
| AC-7 Role helpers [mu] | PASS | Jest `auth.test.ts` "modules and landing (AC-7)", 3 tests. |
| AC-8 Vendor-only [mr] | PASS (Jest + web) | Web, `qa-msc-vendor`:<br>- lands on `/` with the "Allow camera" viewfinder and no "Open menu" on Scanner, Results or Account (`msc-ac08-*`)<br>- `/sweepers`, `/sweepers/check-in/d2-r01` and `/sweepers/account` all redirect to `/`<br>- no geolocation or permission API call (spy counts 0)<br>- no drawer in the DOM<br>Jest: `modules-drawer.test.tsx` "vendor-only users (AC-8)", 5 tests. |
| AC-9 Sweeper-only [mr] | PASS (Jest + web) | Web, `qa-msc-sweeper` and `qa-msc-adminsweep`:<br>- both land on `/sweepers` with the route list<br>- `/`, `/results`, `/account`, `/result/scan-1` and `/vendor/scan-1` redirect to `/sweepers`<br>- no viewfinder, `tab-scanner` or "Open menu"; a left-edge drag does not open a drawer<br>- the header Account button goes to `/sweepers/account`, which shows "Street Sweepers" and Sign out (`msc-ac09-*`)<br>- browser Back returns to `/sweepers`<br>Jest: 9 tests. |
| AC-10 Dual-module [mr] | PASS (Jest); web: works, with a11y defects | Web, `qa-msc-dual` and `qa-msc-super`:<br>- both land on `/` with "Open menu", which opens the drawer with "Vendor Management" (filled, with a check icon) and "Street Sweepers"<br>- choosing Street Sweepers goes to `/sweepers`, and no `camera` node or `<video>` remains<br>- "Open menu" also appears on the route list, Results and Account<br>- the drawer back to Vendor Management returns to `/` with the viewfinder<br>- Escape and a scrim tap close the drawer<br>Items have accessible names. Their selected state is announced on native (Jest) but **not exposed on web** (BUG-3), and the closed drawer stays in the tab order (BUG-4). Screenshots: `msc-ac10-*`. |
| AC-11 No module [mr] | PASS | Web, `qa-msc-ccto`: lands on `/home` with "No modules available yet", and `/sweepers` redirects to `/home` (`msc-ac11-ccto-home-light.png`). Jest: 3 tests. |
| AC-12 PIN activation [mr] | PASS (Jest only) | `CreatePinScreen.test.tsx` "a Street Sweeper lands on /sweepers" and "an inspector lands on the Scanner". PIN sign-in is unsupported on web by design. |
| AC-13 Vendor regression [cmd + code] | PASS, with a caveat | Full Jest passes. The web vendor flows are unchanged: same header seal, tabs, and Results/Account screens (`msc-ac08-*`). Vendor URLs are unchanged. "Every pre-existing test file unchanged" cannot be confirmed with git (the tree is untracked). Deviation 1 (see below) adds a third edited case beyond the two allowed. |
| AC-14 Routes and shift [mc] | PASS (Jest + web) | Web, live seed at Mon 04:15–04:45 Manila (`msc-ac14-*`):<br>- District picker with District 2 as the default; rows sorted 1–17, each with "Route N · label", the cleaner or "No cleaner assigned", and the shift ("Mon–Fri · 4:00–8:00 AM", "Every day · All day", "Sat, Sun · 1:00–4:00 PM")<br>- status shown as **text** in a badge: "Checked in 4:03 AM", "Awaiting check-in", "Off shift" (routes 13–14) and "Unassigned" (15–17)<br>- "Check-in open until 8:00 AM" on in-window rows<br>- after the dev check-ins, routes 2 and 3 read "Checked in 4:34 AM" (`msc-ac14-checked-in-after-dev-checkin-light.png`)<br>- the status text is also part of each row's accessible name<br>- an empty district shows "No routes in this district yet"<br>Jest: 3 tests. |
| AC-15 Schedule utils [mu] | PASS | Jest `sweeper-schedule.test.ts` (7 tests, including another time zone). `grep getDay(/getHours(/getMinutes(` on `sweeper-schedule.ts` finds nothing. |
| AC-16 Minimal reads [mc + code] | PASS | Jest: 2 tests, plus `sweepers.firebase.test.ts` "reads only the requested cleaners … chunks of 30". `grep sweeperCheckIns src` finds nothing, and `grep persistentLocalCache\|enableIndexedDbPersistence` finds nothing. |
| AC-17 Refresh and errors [mc] | **FAIL** (Jest PASS, real SDK FAIL) | Jest passes with the fake service (5 tests). On the web with the real Firestore SDK, I blocked `127.0.0.1:8080` and reloaded `/sweepers`. After about 2 s it showed **"No districts yet. Routes appear here once staff add them in the CityPass portal."**, with no error banner and no Retry (BUG-1). A later 60 s refresh with Firestore blocked kept the rows but showed no info banner (BUG-2). Pull-to-refresh cannot be exercised on the web. |
| AC-18 Camera [mc + code] | PASS (Jest); device NOT TESTED | Jest "camera (AC-18)", 2 tests: Allow camera / Open settings, one `takePictureAsync` with no EXIF, Retake deletes the file. `grep exif\|additionalExif src` (non-test) finds nothing, and no `expo-media-library` is present. A real camera is not testable on the web. |
| AC-19 Location permission [mc] | PASS (Jest); device NOT TESTED | Jest, 4 tests. Web: zero geolocation or permission calls on `/`, `/sweepers` and the check-in route. Real Android permission dialogs, coarse-only and services-off are NOT TESTED. |
| AC-20 Live fix [mc + mu] | PASS (Jest); device NOT TESTED | Jest `location-fix.test.ts` (5 tests: 51 m, stale after 30 s, mocked, 12 m/5 s OK) and CheckInScreen "live fix" (2 tests). Real GPS is NOT TESTED. |
| AC-21 Rating [mc] | PASS (Jest only) | CheckInScreen "rating (AC-21)", 2 tests. Not rendered on web (AC-33 fallback). |
| AC-22 Request [mc + mu] | PASS (Jest only) | CheckInScreen "request and accepted" and `sweepers.firebase.test.ts` wire body. |
| AC-23 Accepted [mc] | PASS (Jest); list part also seen on web | Jest, 2 tests. On the web, the list showed "Checked in 4:34 AM" after a server-accepted check-in made with the dev script. |
| AC-24 Rejection messages [mu + mc] | PASS (Jest only) | `check-in-errors.test.ts` (10), `sweepers.firebase.test.ts` (17 mapping cases), CheckInScreen "rejections" (12). |
| AC-25 Account not allowed [mc] | PASS (Jest only) | "an account that may not send check-ins is told so and stays signed in". |
| AC-26 No silent loss [mc + mu] | PASS (Jest); device NOT TESTED | CheckInScreen "no silent loss (AC-26)". Airplane mode on a real device is NOT TESTED. |
| AC-27 Automatic retry [mc] | PASS (Jest only) | RouteListScreen "automatic retry", 3 tests. |
| AC-28 Survives restart [mu + mc] | PASS (Jest only) | `outbox-restart.test.tsx`, `check-in-outbox.test.ts` purge, RouteListScreen "restart and retention" (4 tests). A real app kill/restart is NOT TESTED. |
| AC-29 Leaving and signing out [mc] | PASS (Jest), see deviation 6 | CheckInScreen "leaving" (4) and RouteListScreen "Account note" (2). Web: the sweeper Account shows no unsent note (nothing is pending on web, as expected). |
| AC-30 Privacy [mc + code] | PASS | Jest "privacy and short-lived data" (notice, `remove()` on blur/unmount) and camera-file deletion tests. `grep -rl expo-location src` lists only `services/location.ts`. No `console.*` in the new sweeper code. |
| AC-31 Foreground only [cmd] | PASS | `npx expo config --type introspect`:<br>- present: `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`<br>- `ACCESS_BACKGROUND_LOCATION` and `FOREGROUND_SERVICE_LOCATION` appear only with `tools:node="remove"`<br>- no `RECORD_AUDIO`<br>No file under `citypass/android/` is newer than `package.json` (the newest is from Nov 30). |
| AC-32 Dependencies [cmd + code] | PASS (expo-doctor not re-run) | `package.json` has `expo-location ~58.0.24` and `expo-crypto ~58.0.9`, with no `@react-navigation/drawer`, netinfo or media-library. `app.json`: version 1.2.0, the new camera text, and the expo-location plugin with background and foreground-service set to false. |
| AC-33 Web fallback [mr] | PASS (Jest + web) | Web, light and dark: tapping a row opens `/sweepers/check-in/d2-r02`, which shows "Check-ins are available in the Android app." Geolocation, `getUserMedia` and permission-query calls stay at 0. The page title is "Check-in — CityPass Verifier". Back returns to `/sweepers`, including on a cold deep link with no history. An unknown route id also shows the fallback (`msc-ac33-checkin-web-*`). |
| AC-34 Accessibility [mc] | PASS (Jest); web partly FAIL (BUG-3, BUG-4) | Web:<br>- every visible button, radio and link on the route list, fallback, account and drawer is at least 44×44 (automated scan found none smaller)<br>- names: rows, "Open menu", "Account", "Back", districts and drawer items<br>- no hex literals in the new screens or navigators (grep)<br>- dark theme renders with the dark tokens<br>Selected/checked state is missing on web (BUG-3). |
| AC-35 Mobile gates and scope | PASS (gates); scope NOT TESTED | jest, tsc and lint pass. `git status` scope cannot be checked: `citypass/`, `citypass-portal/` and `citypass-backend/` are all untracked (`??`) in the repo. |
| AC-36 Device check | NOT TESTED | Rollout only, by plan. |

### Layout and theme (web, 375 px)
- **Light and dark:** the route list (top and bottom), empty district, check-in fallback, sweeper Account, dual drawer and long-name drawer have no horizontal overflow (`scrollWidth − innerWidth = 0`) and nothing clipped.
- **Long name:** a 76-character display name wraps cleanly in the drawer and on Account (`msc-ac10-longname-drawer-dark.png`, `msc-longname-sweepers-account-dark.png`).
- **320 px:** the dual-module route list has no overflow (`msc-extra-routes-320-dual-light.png`).
- **Edge cases:**
  - rapid taps (4 clicks) on a row push one check-in screen, and one Back returns to the list
  - reload on `/sweepers` keeps the session and the list
  - sign-out goes to `/login`, and `/sweepers` while signed out goes to `/login`
  - signing in as a different (vendor) user then lands on `/`
  - `/sweepers/nope` shows Expo Router's "Unmatched Route" page (standard)

## Defects

### BUG-1: An offline first load shows "No districts yet" instead of the load error with Retry
- **Severity:** Major
- **AC:** AC-17 (intent: "A failing first load shows an error Banner 'Could not load routes. Check your connection.' with Retry").
- **Steps (web):**
  1. Sign in as a sweeper and wait for `/sweepers` to load.
  2. Make Firestore unreachable (Playwright aborts every request to `127.0.0.1:8080`).
  3. Reload the page.
- **Expected:** the error banner "Could not load routes. Check your connection." with **Retry**.
- **Actual:**
  - After about 2 s: "No districts yet. Routes appear here once staff add them in the CityPass portal.", with no error and no Retry.
  - Expo's dev overlay logs a Firestore connection error at the same time.
  - After the network returns, the list recovers only at the next 60 s interval refresh, or on reload.
- **Cause (from code reading):** `src/services/firebase/sweeper-backend.ts` reads with `getDocs(...)`. When the Firebase JS SDK decides the client is offline, `getDocs` resolves from the (empty, memory) cache instead of rejecting. So `use-sweeper-board` never sees an error.
  - The Jest fake throws, which is why AC-17 passes in Jest.
  - Possible fixes: use `getDocsFromServer`, or treat `snap.metadata.fromCache` as a failure.
- **Device:** the same JS SDK is used on Android, so this is very likely there too. A device check is still needed (AC-36).
- **Impact:** a sweeper with poor signal is told the city has no districts or routes, and cannot reach the check-in screen to capture into the outbox.
- **Screenshots:** `screenshots/msc-bug-offline-first-load-empty-light.png`, `screenshots/msc-ac17-load-error-light.png`.

### BUG-2: An offline refresh shows no "refresh failed" info banner; cached data is shown as current
- **Severity:** Minor
- **AC:** AC-17 ("A failing later refresh keeps the rows and shows an info banner").
- **Steps:** load `/sweepers`, block Firestore, then wait 80 s (past the 60 s refresh).
- **Expected:** the rows stay and the info banner appears.
- **Actual:** the rows stay, but there is no banner (`refresh-error` count 0). The statuses keep coming from cached data with no hint that they may be out of date.
- **Cause:** the same as BUG-1.
- **Screenshot:** `screenshots/msc-bug-offline-later-refresh-light.png`.

### BUG-3: Drawer items and district chips expose no selected/checked state on web
- **Severity:** Minor (web only; the native semantics pass in Jest)
- **AC:** AC-10 ("Drawer items have … a selected state") and AC-34.
- **Steps:** on the web as a dual-module user, open the menu and inspect "Vendor Management" / "Street Sweepers". As a sweeper, inspect the District chips.
- **Expected:**
  - drawer items expose `aria-selected="true"` on the active item
  - district chips (`role="radio"`) expose `aria-checked`
- **Actual:** neither attribute is rendered on any of them. The DOM shows `role="button" aria-label="Vendor Management"` with no state.
- **Comparison:** the existing vendor tabs do expose `aria-selected` (`tab-scanner role=tab sel=true`).
- **Cause:** `ModulesDrawerContent.tsx:48`, `DistrictPicker.tsx:29` and `StarRating.tsx:33` use `accessibilityState={{ selected | checked }}`, which react-native-web 0.21 does not map to ARIA. Adding the `aria-selected` / `aria-checked` props fixes it.
- **Visual state:**
  - The selected district chip is shown only by its fill (navy versus outlined, with no icon), so on the web the state is visual only.
  - The drawer does add a check icon.
- **Screenshots:** `screenshots/msc-ac10-dual-drawer-vendor-light.png`, `screenshots/msc-ac14-district-tIarX-light.png`.

### BUG-4: The closed drawer's items stay in the keyboard tab order on web
- **Severity:** Minor (web only)
- **Steps:** on the web as a dual-module user on `/`, with the drawer closed, press Tab from the top of the page.
- **Expected:** focus goes to "Open menu" first, and the off-screen drawer is not focusable or readable.
- **Actual:**
  - The first two tab stops are the off-screen "Vendor Management" and "Street Sweepers" buttons, at x = −288.
  - The closed drawer has no `aria-hidden` or `inert`, and its "Signed in as …" text is in the page text.
  - The full tab order is: Vendor Management, Street Sweepers, Open menu, Allow camera, Scanner, Results, Account, Close drawer.
- **Likely source:** the vendored react-native-drawer-layout on web. Not checked with TalkBack.
- **Screenshot:** `screenshots/msc-drawer-after-escape.png` (closed state).

### BUG-5: Sweeper-only Account screen shows Scanner wording about sign-out
- **Severity:** Cosmetic
- **Steps:** as `qa-msc-sweeper`, tap Account.
- **Actual:** "Signing out clears this session's scan results from the device." A sweeper has no scan results.
- **Expected:** wording that fits the module, or none. The pending-check-ins note (AC-29) is the relevant message for sweepers.
- **Screenshot:** `screenshots/msc-ac09-sweeper-account-light.png`.

### BUG-6: A route row's accessible name doubles the period when the label ends with "."
- **Severity:** Cosmetic
- **Actual:** "Route 3 · Leon Kilat Jct.. SAMPLE, CHARLIE. …" (`RouteRow.tsx` joins the parts with ". ").
- **Expected:** a single period.

## Observations (not counted as defects of this feature)
- **OBS-1 (pre-existing, now also affects sweepers):** the `(home)` group has no "has a module" guard. Any signed-in user with a module who opens `/home` sees "No modules available yet" next to their role badge. This applies to vendors as it did before, and now also to sweepers. Screenshots: `msc-obs-vendor-at-home.png`, `msc-obs-sweeper-at-home.png`. Suggest redirecting to `landingPath` in a follow-up.
- **OBS-2:** under CPU load, the first test of each router suite exceeds Jest's 5 s default (7 timeouts seen while Chromium was running; 0 when run alone). This is a flakiness risk for CI.
- The Badge component's spaced, monospace-style lettering ("Checked  in  4:03  AM") is the existing shared Badge style, not new to this feature.

## Developer deviations (implementation-notes.md, "Deviations and notes for review")
1. **Third AC-13 test edit.** `role-routing.test.tsx` "home screen shows the roles and signs out" was switched from TEST_SWEEPER to TEST_CCTO.
   - **Acceptable:** the sweeper no longer lands on `/home`, so the case could not stay as it was, and its assertions are unchanged.
   - Strictly, though, it goes beyond the two edits AC-13 allows. The acceptance reviewer should accept it explicitly.
2. **`expo-location` is imported only in `services/location.ts`.** Acceptable, and stricter than AC-30. I confirmed it with grep.
3. **Fixture has 4+1 routes instead of 3.** Acceptable; it covers every status.
4. **`MenuButton` renders the seal for single-module users.** Acceptable and matches M3 ("Otherwise the header keeps the seal"). On the web, vendor and sweeper-only headers show the seal exactly as before.
5. **Final rejections delete the outbox item at once,** not on dismiss. Acceptable, because it is better for privacy, and the list shows a dismissible notice when no screen is showing the item.
6. **Leave dialog adds Stay; an incomplete capture offers only Discard.**
   - Mostly acceptable: an outbox item needs a fix and a rating.
   - However, AC-29 says "with a captured photo that was not sent … Keep and leave". With this change, a photo taken before a rating is chosen cannot be kept. This narrows AC-29, so the reviewer should accept it explicitly. It is covered in Jest by "Discard of a photo never saved deletes the camera file".
7. and 8. **Retry all also resends "fixable" items, and opening a route with a pending item does not resume it.**
   - **Concern** (from code reading; not exercisable on web): an item rejected `outside-route` / `low-accuracy` and kept via "Keep and leave" can never get **Update location and retry** (M8), because no screen resumes it.
   - Retry all resends it with the **old** fix, so it is rejected again. The list offers no discard, and `RouteList` has no `discard` call.
   - It therefore stays as "Not sent yet" under a banner saying it will be "sent when you are back online" until the 24 h purge.
   - Suggest either resuming pending items on the check-in screen, or offering Discard / a final "needs new location" state on the list.
   - Severity if confirmed: Minor.
9. **`useSweeperRoute(routeId)` was added.** Acceptable. Deep links to `/sweepers/check-in/<id>` work on the web.
10. **testID naming of the Retry button.** No impact.
11. **The restart test lives in its own file.** Acceptable; it passes.
12. **Q4 retention is still open.** As planned.

## NOT TESTED, and why
- **Real camera, GPS fix and accuracy, mock-location, Android permission dialogs (fine/coarse/services off), the on-device outbox across a real app kill, airplane-mode retry, the drawer edge-swipe over the camera, and TalkBack.** The user asked for web-only testing with no simulator or device. The web build deliberately renders the AC-33 fallback instead of the camera and location flow. These parts are covered only by the Jest suites cited above, and remain AC-36 (rollout, after the user approves an EAS build).
- **Android back button.** No Android device or emulator was used.
- **Pull-to-refresh.** Not available on the web.
- **AC-4, AC-5, and the AC-6 build, lint and test:emulator steps.** Outside this cycle's gate list, and running them would start emulators.
- **AC-3 "added lines only" and AC-35 `git status` scope.** The projects are untracked in git, so there is no baseline diff.
- **`npx expo-doctor`.** Not re-run in this cycle.
- **iOS.** Not a target.

## Commands and tools used
- `cd citypass && npx jest --ci`, `npx tsc --noEmit`, `npx expo lint`, targeted `npx jest --ci --json <suites>`, `npx expo config --type introspect --json`
- `cd citypass-backend/functions && npm test`
- `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 npm run dev:check-in -- --route d2-r02 --where inside --rating 4` (also run with no rating on d2-r03, with `--rating 7`, and with a non-local host)
- `cd citypass && CI=1 npx expo start --web --port 8093`, stopped afterwards.
- Playwright scripts, kept in the session scratchpad and not in the repo:
  - `seed-users.mjs`: emulator-only users, guarded to 127.0.0.1
  - `run.mjs`: roles, drawer and redirects
  - `run2.mjs`: route list, fallback, light/dark and touch targets
  - `run3.mjs` / `run4.mjs`: rapid taps, sign-out, offline first load and offline refresh
  - `run5.mjs`: post-check-in status and vendor tab ARIA
  - `run6.mjs`: 320 px
- All scripts spy on `navigator.geolocation`, `getUserMedia` and `permissions.query`.

## Leftover test data (emulator only)
- The seven `qa-msc-*` Auth users and their `officers/qa-msc-*` docs.
- Check-ins `6462f1cd-…` (d2-r02, rating 4) and `ddec1ac9-…` (d2-r03, rating null), which updated those routes' `lastCheckIn`.
- No production project was contacted.

---

# Re-test (cycle 2)

**Verdict: PASS.** All six cycle 1 defects (BUG-1 to BUG-6) and the stuck-retry concern are fixed, and I checked each one myself in this cycle. All four gates pass. No acceptance criterion fails. One new **Minor, web-only** keyboard defect (NEW-1) is recorded below. It does not break any AC wording, so it does not block, but it should be fixed in a follow-up. Real-device items remain NOT TESTED (AC-36).

Tester: ui-qa-engineer, cycle 2, 2026-12-07 (about 08:20–08:45 UTC, 16:20–16:45 Manila, Monday, so the 04:00–08:00 shifts were over and those rows read "Off shift").

## Environment (cycle 2)
- **Mode:** web only (user request: web-first, no simulator). No device, simulator or emulator was used.
- **App:** `citypass/` served by `CI=1 npx expo start --web --port 8093`. Ports 8091 and 8092 belong to other sessions and were left alone. I stopped my server at the end and confirmed 8093 no longer answers.
- **Browser:** Playwright Chromium (headless), mobile emulation (`isMobile`, `hasTouch`, DPR 2), 375×812, light and dark `colorScheme`.
- **Backend:** the shared, already-running emulators on 127.0.0.1 (Auth 9099, Firestore 8080). I did not stop or restart them. Firestore was made unreachable **only inside the test browser context**, in two ways:
  - `context.route(/127\.0\.0\.1:8080/, r => r.abort('internetdisconnected'))`
  - `context.setOffline(true)`
- **Users:** the existing emulator-only `qa-msc-*` users from cycle 1 (`vendor`, `sweeper`, `dual`, `super`). Passwords are not recorded here.
- **Scripts** (session scratchpad, not in the repo): `c2-offline.mjs` (AC-17), `c2-a11y.mjs` (BUG-3/4/5/6, stuck-retry UI, regression), `c2-probe.mjs` / `c2-probe2.mjs` (Close drawer overlay, camera node).

## Gates run in this cycle

| Gate | Where | Result |
|---|---|---|
| `npx jest --ci` | `citypass/` | **PASS**: 62 suites, 814 tests (cycle 1: 59 / 789) |
| `npx tsc --noEmit` | `citypass/` | **PASS**: exit 0 |
| `npx expo lint` | `citypass/` | **PASS**: exit 0, no errors or warnings |
| `npm test` | `citypass-backend/functions/` | **PASS**: 24 files, 475 tests |
| Targeted Jest, `--json` (8 suites, 99 tests): `src/screens/sweepers/**`, `web-a11y.test.tsx`, `modules-drawer.test.tsx`, `sweeper-backend.test.ts` | `citypass/` | **PASS**: 99/99 |
| `npx expo config --type introspect` and greps (AC-30/31/32) | `citypass/` | Same results as cycle 1 (see table) |

## Fix verification

### BUG-1 (Major, AC-17 first load): FIXED, verified on web
- **Steps:**
  1. Signed in as `qa-msc-sweeper` and waited for the rows.
  2. Blocked `127.0.0.1:8080` in the browser context.
  3. Reloaded `/sweepers`.
- **Result, light:** after 3.4 s the page shows the error banner **"Could not load routes. Check your connection."** with **Retry**. There are 0 rows, and neither "No districts yet" nor `routes-empty` appears. Dark gave the same result after 1.9 s.
- **Retry while still blocked:** the screen stays in the error state.
- **Retry after unblocking:** the rows render within 0.22 s (District picker, Route 1 onward). This was checked in light and dark.
- **Note:** Expo's dev-only log toast at the bottom shows the Firestore connection error. It is part of the development build only, not the product UI.
- **Evidence:** `msc-c2-ac17-first-load-error-light.png`, `msc-c2-ac17-first-load-error-dark.png`, `msc-c2-ac17-retry-recovered-light.png`.
- **Jest (this cycle):**
  - `sweeper-backend.test.ts`: 8 tests, where each read rejects `unavailable` on a first load and after an earlier load, plus the SDK-model pin
  - `route-list-offline.test.tsx`: "an offline first load shows the load error with Retry, not "No districts yet" (BUG-1)"

### BUG-2 (Minor, AC-17 later refresh): FIXED, verified on web
- **Steps:** loaded `/sweepers` online (17 rows), then made Firestore unreachable and waited for the 60 s refresh.

| Variant | Banner appeared after | Rows kept | Banner text | Recovery after reconnect |
|---|---|---|---|---|
| `page.route` abort, light | 73 s | 17 | "Could not refresh the routes. Showing the last loaded list." | Banner gone after 45 s (next refresh), 17 rows |
| `context.setOffline(true)`, light | 59 s | 17 | same | Banner gone after 60 s, 17 rows |
| `page.route` abort, dark | 68 s | 17 | same | Banner gone after 51 s |

- There was no horizontal overflow (0).
- **Evidence:** `msc-c2-ac17-refresh-offline-route-light.png`, `msc-c2-ac17-refresh-offline-setoffline-light.png`, `msc-c2-ac17-refresh-offline-dark.png`, `msc-c2-ac17-refresh-recovered-light.png`.
- **Jest:** "an offline later refresh keeps the rows and shows the info banner (BUG-2)" and "offline, a route the list already loaded still opens for check-in, so the capture can be kept (AC-26)", which guards the `lastBoard` fallback.

### Stuck retries (deviations 7 and 8): FIXED, verified through Jest; web shows the expected empty state
- **Web:** check-ins are Android-only. `check-in-outbox-files.web.ts` always lists nothing and refuses writes, so a kept item cannot exist on the web. What I checked there, for the sweeper in light and dark:
  - no `outbox-banner`, no "Needs new location" badge and no `retry-all` on the list
  - `/sweepers/check-in/d2-r03` still shows "Check-ins are available in the Android app."
  - The "Needs new location" rows, banner text and Retry all skip **cannot be exercised on the web**.
- **Code read:**
  - `OutboxBanner` shows `NEEDS_LOCATION_TEXT` ("Open the route marked "Needs new location" to update the location and retry, or to discard it.") and renders Retry all only when `count − needsLocation > 0`.
  - `RouteRow` shows the "Needs new location" badge and the accessible text "Check-in needs a new location".
- **Jest (this cycle, all passed):**
  - `RouteListScreen.test.tsx` › kept check-ins that need a new location:
    - "are not resent with the old location, and are marked "Needs new location""
    - "Retry all resends only the items waiting for a connection"
    - "opening the route resumes it: Update location and retry sends the same ID, photo and rating with the new fix" (the resume path)
    - "can be discarded from its route instead"
    - "a kept "Not sent yet" item also resumes on its route with Retry"
  - `outbox-restart.test.tsx` "a capture not sent yet is shown again after a restart, and sent from there"
  - `CheckInScreen.test.tsx` "leaving (AC-29) Discard deletes the item and its files"
  - `RouteListScreen.test.tsx` "automatic retry (AC-27) …"
  - The on-device resume is still NOT TESTED (AC-36).

### BUG-3 (Minor, web ARIA state): FIXED, verified in the DOM
- **Drawer items (dual and Super Admin):**
  - On `/`: Vendor Management has `aria-selected="true"`, Street Sweepers has `aria-selected="false"`.
  - After choosing Street Sweepers: the values swap (`module-sweepers` is true, `module-scanner` is false).
  - The visible check icon follows the selection (`msc-c2-ac10-dual-drawer-sweepers-light.png`).
- **District chips:**
  - The group has `role="radiogroup"`, and each chip has `role="radio"` with exactly one `aria-checked="true"`.
  - Clicking "QA District" moves `aria-checked="true"` to it, and `getByRole('radio', { checked: true })` returns only "QA District".
  - Checked in light and dark (`msc-c2-bug3-district-checked-*.png`).
- **Stars:** not rendered on the web (AC-33 fallback). Checked through Jest:
  - `web-a11y.test.tsx` "stars expose aria-selected (BUG-3)" (react-native-web DOM render)
  - `CheckInScreen.test.tsx` "rating (AC-21) has five named star buttons of at least 44×44 with a selected state"

### BUG-4 (Minor, closed drawer focusable and readable): FIXED for the drawer items; see NEW-1 for the overlay
- **Closed (dual and Super Admin, on `/` and `/sweepers`):**
  - the drawer root has `aria-hidden="true"`
  - both items have `tabindex="-1"` (at x = −280)
- **Real Tab walk from the top of `/`, drawer closed:** Open menu → Allow camera → Scanner → Results → Account → Close drawer → (body) → Open menu. No drawer item takes focus, and "Open menu" is first. On `/sweepers` the order is Open menu → District 2 → QA District → South District → Route 1 …, again with no drawer item.
- **Accessibility tree (Playwright `ariaSnapshot`), closed:** contains neither "Vendor Management", "Street Sweepers" nor "Signed in as".
- **Open:**
  - `aria-hidden` is removed and the items have `tabindex="0"`
  - the tree shows `menu: button "Vendor Management", button "Street Sweepers"`
  - Tab reaches both items
  - Escape closes the drawer and hides it again
- **Jest:** `web-a11y.test.tsx` "when closed, is hidden from screen readers and its items leave the tab order; when open, neither (BUG-4)" and `modules-drawer.test.tsx` "the closed drawer is hidden from screen readers; opened, its items are named and selectable (BUG-4)".

### BUG-5 (Cosmetic, Account wording): FIXED, verified on web
- **Sweeper-only** (`/sweepers/account`, light and dark): "Signing out keeps check-ins not sent yet on this phone." with no "scan results" text and no overflow (`msc-c2-bug5-sweeper-account-*.png`).
- **Dual-module and Super Admin:** both `/account` and `/sweepers/account` keep "Signing out clears this session's scan results from the device." (`msc-c2-bug5-dual-*.png`).
- **Vendor-only:** `/account` is unchanged (`msc-c2-ac08-vendor-account-light.png`).

### BUG-6 (Cosmetic, double period): FIXED, verified on web
- I scrolled through all 17 District 2 rows in light and dark. No accessible name contains "..".
- Route 3 now reads "Route 3 · Leon Kilat Jct. SAMPLE, CHARLIE. Mon–Fri · 4:00–8:00 AM. Off shift".
- Jest: "has no double period when the label ends with "."".

### Regression
- **Vendor-only (`qa-msc-vendor`):**
  - lands on `/` with "Allow camera", and has no "Open menu" or `modules-drawer` on Scanner, Results or Account
  - `/sweepers`, `/sweepers/check-in/d2-r01` and `/sweepers/account` redirect to `/`
  - vendor tabs still expose `aria-selected`
  - Visually unchanged (`msc-c2-ac08-vendor-*.png`). The only difference is the keyboard-only overlay in NEW-1.
- **Dual and Super Admin drawer:**
  - "Open menu" → drawer → Street Sweepers goes to `/sweepers`, with no `testID="camera"` and no `<video>`
  - "Open menu" on the route list → Vendor Management returns to `/`
  - Escape closes the drawer
  - Screenshots: `msc-c2-ac10-*.png`
- **Note:** the Scanner's `viewfinder` wrapper stays mounted at zero size while `/sweepers` is focused (the drawer keeps screens mounted). It is out of the accessibility tree, and the AC-10 check on `testID="camera"` passes. The camera's unmount on blur is covered by Jest. On the web the camera never starts without permission, so this is not a defect.

## New defects (cycle 2)

### NEW-1: The drawer's invisible "Close drawer" overlay is a keyboard tab stop for every user, including vendor-only
- **Severity:** Minor (web only; keyboard users)
- **Related:** BUG-4 and the AC-13 / vendor "no change" intent. It does not contradict any AC bullet as written.
- **Steps:**
  1. On the web, sign in as `qa-msc-vendor`, `qa-msc-sweeper` or `qa-msc-dual`.
  2. With the drawer closed, press Tab repeatedly.
- **Expected:**
  - The closed drawer adds no tab stop.
  - Vendor-only users in particular get the same tab order as before the feature (they never see a drawer).
- **Actual:**
  - After the last visible control, focus moves to a `<button aria-label="Close drawer" tabindex="0">` that covers the whole screen (375×812) with `pointer-events: none`, inside an `aria-hidden="true"` ancestor.
  - Focus lands on nothing visible, and there is no focus ring (`msc-c2-new1-vendor-close-drawer-focused.png`).
  - Pressing Enter does nothing.
  - Because it is a focusable element inside `aria-hidden`, it is also an ARIA "aria-hidden contains focusable content" violation.
  - Tab orders observed:
    - vendor: Allow camera, Scanner, Results, Account, **Close drawer**
    - dual: Open menu, Allow camera, Scanner, Results, Account, **Close drawer**
    - dual on `/sweepers`: … Route 17, **Close drawer**
- **Source:** the overlay of the vendored react-native-drawer-layout web `Drawer.js`. The new ModulesNavigator wraps every module user in it, so vendor-only users now have it too.
  - The cycle 1 tab order already listed it, but it was not raised then.
  - A likely fix: give the overlay `tabIndex={-1}` / `inert` while the drawer is closed, or don't render the drawer navigator's overlay for single-module users.
- **Not a blocker:** no visual or pointer change, and no AC bullet requires it. I recommend a follow-up fix.

## Final per-AC table (cycle 2)

Abbreviations: **J** = Jest in this cycle (full run 814/814), **W** = web/Playwright in this cycle, **C** = command run in this cycle.

| AC | Result | Basis (this cycle) |
|---|---|---|
| AC-1 Parse rating | PASS | C: backend `npm test` 475/475 (`sweepers-input.test.ts` rating cases) |
| AC-2 Stored | PASS (smoke from cycle 1) | The backend is untouched by fix cycle 1, and `npm test` passes. The `dev:check-in` smoke was not repeated. |
| AC-3 Backward compatible | PASS (cmd part); "added lines only" NOT TESTED | As cycle 1 (backend unchanged). No git baseline. |
| AC-4 Duplicate keeps rating | NOT TESTED | Needs `test:emulator`, which is not in the gate list |
| AC-5 Rejections unchanged | NOT TESTED | Same as AC-4 |
| AC-6 Backend gates | PARTIAL | `npm test` PASS. build, lint and test:emulator are not in the QA gate list. |
| AC-7 Role helpers | PASS | J |
| AC-8 Vendor-only | PASS | W: landing, no menu or drawer, three redirects. J: 5 tests. (NEW-1: keyboard-only overlay stop, Minor.) |
| AC-9 Sweeper-only | PASS | W: `/sweepers` landing, Account button and wording. J |
| AC-10 Dual-module | PASS | W: drawer open, selection, navigation both ways, no camera/video, Escape. `aria-selected` exposed (BUG-3 fixed). J |
| AC-11 No module | PASS | J (web unchanged from cycle 1; not re-run on web) |
| AC-12 PIN activation | PASS | J |
| AC-13 Vendor regression | PASS, with the cycle 1 caveat | J full pass. Vendor URLs, screens and wording unchanged on W. Deviation 1 still needs the reviewer's explicit acceptance. |
| AC-14 Routes and shift | PASS | W: 17 rows, district picker, statuses ("Checked in 4:03 AM", "Off shift"), light and dark. J |
| AC-15 Schedule utils | PASS | J |
| AC-16 Minimal reads | PASS | J. C: grep finds no `sweeperCheckIns`, `persistentLocalCache` or `enableIndexedDbPersistence` in `src` |
| AC-17 Refresh and errors | **PASS** (was FAIL) | W: first-load error with Retry, and Retry recovers. The offline refresh keeps the rows and shows the info banner, which clears on reconnect. Two blocking methods, light and dark. J: 8 + 3 new tests. Pull-to-refresh is J only. |
| AC-18 Camera | PASS (J); device NOT TESTED | J. C: no `exif`/`additionalExif` in non-test `src` |
| AC-19 Location permission | PASS (J); device NOT TESTED | J |
| AC-20 Live fix | PASS (J); device NOT TESTED | J |
| AC-21 Rating | PASS (J) | J, including `aria-selected` on stars (web-a11y) |
| AC-22 Request | PASS (J) | J |
| AC-23 Accepted | PASS (J) | J |
| AC-24 Rejection messages | PASS (J) | J, including the "Needs new location" handling |
| AC-25 Account not allowed | PASS (J) | J |
| AC-26 No silent loss | PASS (J); device NOT TESTED | J, including the offline-open guard with server-only reads |
| AC-27 Automatic retry | PASS (J) | J: Retry all skips fixable items, and foreground does not resend them |
| AC-28 Survives restart | PASS (J); device NOT TESTED | J |
| AC-29 Leaving and signing out | PASS (J), deviation 6 still for the reviewer | J: resume, Keep/Discard. W: Account wording for each role (BUG-5 fixed) |
| AC-30 Privacy | PASS | J. C: `expo-location` imported only in `src/services/location.ts` |
| AC-31 Foreground only | PASS | C: introspect shows CAMERA, FINE and COARSE present; BACKGROUND and FOREGROUND_SERVICE_LOCATION only as remove/blocked; no RECORD_AUDIO; no file under `android/` newer than `package.json` |
| AC-32 Dependencies | PASS (expo-doctor not re-run) | C: `expo-location ~58.0.24`, `expo-crypto ~58.0.9`; no drawer, netinfo or media-library packages; version 1.2.0 |
| AC-33 Web fallback | PASS | W: fallback text on `/sweepers/check-in/d2-r03`, light and dark. J |
| AC-34 Accessibility | PASS (J + W) | W: names, `aria-selected`/`aria-checked`, closed drawer hidden and not tabbable, no ".." in names. NEW-1 is a Minor keyboard issue outside the AC bullets. |
| AC-35 Mobile gates and scope | PASS (gates); scope NOT TESTED | C: jest, tsc and lint pass. No git baseline for scope. |
| AC-36 Device check | NOT TESTED | Rollout only, by plan |

## Defect status after cycle 2

| ID | Severity | Status |
|---|---|---|
| BUG-1 | Major | Fixed, verified (web and Jest) |
| BUG-2 | Minor | Fixed, verified (web and Jest) |
| BUG-3 | Minor | Fixed, verified (web DOM, plus Jest for the stars) |
| BUG-4 | Minor | Fixed for the drawer content, verified (Tab walk and a11y tree). The overlay is tracked as NEW-1. |
| BUG-5 | Cosmetic | Fixed, verified (web) |
| BUG-6 | Cosmetic | Fixed, verified (web and Jest) |
| Stuck retries (dev. 7/8) | Minor | Fixed, verified (Jest only; the outbox is empty on web by design) |
| NEW-1 | Minor (web) | Open. Recommend a follow-up; not blocking any AC. |
| OBS-1 (`/home` guard) | Observation | Unchanged, out of scope |

## Still NOT TESTED (cycle 2)
These are the same as cycle 1:
- real camera, GPS, mock location, Android permission dialogs, the on-device outbox and resume across a real app kill, airplane-mode retry, and TalkBack (AC-36)
- the Android back button
- pull-to-refresh on the web
- AC-4, AC-5, and the AC-6 build, lint and test:emulator steps
- git-baseline scope checks (AC-3, AC-35)
- expo-doctor

## Leftover test data (cycle 2)
- No new users or check-ins were created. The `qa-msc-*` users from cycle 1 remain in the emulator.
- Firestore was blocked only inside the Playwright browser contexts. The shared emulators kept running throughout.

---

# Re-test (cycle 3)

**Verdict: PASS.** I checked every item from `release-review.md` (NOT READY) and the "Fix cycle 2" notes myself in this cycle. All of them are fixed. The blocking item is the cached board kept across users. NEW-1 is the drawer overlay tab stop. The other two are the `onSend` catch and the stale comment. All four gates pass. Nothing from cycles 1 and 2 has come back. No new defects. Two web keyboard/wording observations are listed below; neither breaks an AC. Real-device items are still NOT TESTED (AC-36).

Tester: ui-qa-engineer, cycle 3, 2026-12-07.

## Environment (cycle 3)
- **Mode:** web only (the user asked for web-first testing with no simulator). No device, simulator or emulator was used.
- **App:** `citypass/` served by `CI=1 npx expo start --web --port 8094`. Ports 8081, 8091 and 8092 belong to other sessions and I left them alone. I stopped my server at the end and confirmed that 8094 no longer answers.
- **Browser:** Playwright Chromium (headless), mobile emulation (`isMobile`, `hasTouch`, DPR 2), 375×812, light and dark.
- **Backend:** the shared emulators on 127.0.0.1 (Auth 9099, Firestore 8080). I did not start, stop or restart them. To make Firestore unreachable, I blocked it inside the test browser context only (`context.route(... abort('internetdisconnected'))`).
- **Users:** the existing emulator-only `qa-msc-*` users. For this cycle I added two more with a script (`seed-c3.mjs`) that refuses any host other than 127.0.0.1. I checked the guard: it exits 1 for `10.0.0.1`. The new users:
  - `qa-msc-sweeper2`: `streetSweeper` claim, active `officers` doc.
  - `qa-msc-inactive`: `streetSweeper` claim, `officers` doc with **`active: false`**. Firestore rules (`isActiveSweeperStaff`) refuse all of this user's sweeper reads.
  - Passwords are random, kept only in the session scratchpad, and not recorded here.
- **Scripts** (session scratchpad, not in the repo):
  - `c3-cache.mjs`: the blocking item
  - `c3-new1.mjs` and `c3-focus.mjs`: NEW-1
  - `c3-regress.mjs`: the cycle 2 script `c2-a11y.mjs` re-run
  - `c3-offline.mjs`: BUG-1 and BUG-2 re-run
  - `c3-cam.mjs`: camera node check

## Gates run in this cycle (each run alone, one after another)

| Gate | Where | Result |
|---|---|---|
| `npx jest --ci` | `citypass/` | **PASS**: exit 0, 63 suites, 824 tests (cycle 2: 62 / 814) |
| `npx tsc --noEmit` | `citypass/` | **PASS**: exit 0 |
| `npx expo lint` | `citypass/` | **PASS**: exit 0, no errors or warnings |
| `npm test` | `citypass-backend/functions/` | **PASS**: exit 0, 24 files, 475 tests |
| Targeted Jest, `--json` (4 suites, 60 tests): `route-list-offline`, `drawer-overlay-web`, `firebase-errors`, `CheckInScreen` | `citypass/` | **PASS**: 60/60 |

I also compared timestamps against `release-review.md`. The files changed since then are exactly the 14 listed under "Files changed in fix cycle 2". Nothing under `android/`, `ios/`, `eas.json`, `firestore.rules` or `citypass-portal/src` changed. No `resetSessionDistrict` reference is left.

## Fix verification

### 1. [MAJOR, blocking] Cached board and district kept across users: FIXED, verified on web and in Jest

**Code read** (`use-sweeper-board.ts`, `use-auth.tsx`, `errors.ts`):
- `setSweeperSessionUser(uid)` clears `lastBoard` and `sessionDistrictId` on sign-out (`null`) and whenever the uid changes.
- `AuthProvider` routes every whole-state change through a wrapper that calls it before React state updates.
- `useSweeperRoute` falls back to `lastBoard` only when `isConnectionError` is true (`unavailable`, `deadline-exceeded`, `auth/network-request-failed`). Any other error gives `status: 'error'` with no route, assignments or cleaners, even if the screen had loaded the route earlier.

**Web, with no page reload between the two users.** I set a `window` marker before A signed out and checked it was still there after B signed in. That proves module memory survived, so the test can tell a fixed build from an unfixed one.

| Step | Result (light and dark) |
|---|---|
| A (`qa-msc-sweeper`) loads `/sweepers` (17 rows, District 2), then picks **QA District** | QA District is `aria-checked` |
| A signs out in the app (Account → Sign out). B signs in through the login form, still in the app | Lands on `/sweepers` |
| **B = `qa-msc-sweeper2` (active)** | District 2 is checked, **not** A's QA District. The 17 rows are B's own server read. Before the fix, `sessionDistrictId` would have carried A's choice over. |
| **B = `qa-msc-inactive` (reads refused)** | Shows the error banner "Could not load routes. Check your connection." with Retry: 0 rows, no district chips, and none of A's route labels or cleaner names. |
| B opens `/sweepers/check-in/d2-r01`, both client-side (`pushState` + `popstate`, no reload) and as a direct URL | Only the web fallback "Check-ins are available in the Android app." appears, with no route label and no cleaner names (no "Route 1 ·" and no "SAMPLE, …"), for both B users. |

- **Evidence:**
  - `msc-c3-cache-other-sweeper-list-light.png`, `msc-c3-cache-other-sweeper-list-dark.png`, `msc-c3-cache-other-sweeper-checkin-light.png`
  - `msc-c3-cache-refused-list-error-light.png`, `msc-c3-cache-refused-list-error-dark.png`
  - `msc-c3-cache-refused-checkin-dark.png`, `msc-c3-cache-refused-checkin-direct-light.png`
- **Limit of the web check:** on the web, `CheckInScreen.web.tsx` is a static fallback and never calls `useSweeperRoute`. So the check-in deep link cannot show cached data on the web, whether or not the fix is in place. The cached-route path on the check-in screen exists only on Android, so the Jest tests below are what prove it. The web check that does discriminate is the district carry-over and the refused route list, and both pass.
- **Jest:** I ran the 5 new tests myself (`route-list-offline.test.tsx`, describe "the cached board belongs to one account"). All 5 pass:
  1. a permission-denied read shows the error state, not the cached route
  2. an unauthenticated read shows the error state, not the cached route
  3. a different account signing in cannot see the previous board through a deep link
  4. a different account taking over the session without a sign-out cannot see the previous board
  5. signing out from the account screen clears the cached board
- **Supporting tests, also passing:**
  - AC-26 "offline, a route the list already loaded still opens for check-in": same user, `unavailable`, so the offline fallback still works
  - BUG-1 and BUG-2 offline tests
  - `firebase-errors.test.ts`: "isConnectionError … is true only when the server could not be reached" and "is false for refusals and unknown errors"
- **Not checked independently:** the developer's claim that each half of the fix was reverted on its own and the matching tests then failed. Reproducing it would mean editing source code, which QA does not do. The assertions I read do target the right conditions.

### 2. NEW-1 (Minor, web): closed drawer's "Close drawer" overlay was a tab stop: FIXED, verified with a real signed-in Tab walk

- **Closed drawer:** the overlay button still has `tabindex="0"`, but the new CSS rule makes it compute to `visibility: hidden`, under an `aria-hidden="true"` parent. Calling `.focus()` on it does nothing. I checked this for every user below.

| User | Pages | Tab order with the drawer closed (one full cycle) | Close drawer focused? |
|---|---|---|---|
| vendor-only | `/` | Allow camera, Scanner, Results, Account, (body) | No |
| vendor-only | `/results` | Scanner, Results, Account, (body) | No |
| vendor-only | `/account` | Sign out, Scanner, Results, Account, (body) | No |
| sweeper-only | `/sweepers` | Account, 3 district chips, Route 1 … Route 17, (body) | No |
| sweeper-only | `/sweepers/account` | Sign out, (body) | No |
| dual-module | `/` | Open menu, Allow camera, Scanner, Results, Account, (body) | No |
| dual-module | `/sweepers` | Open menu, chips, Route 1 … Route 17, (body) | No |
| Super Admin | `/`, `/sweepers` | same as dual-module | No |

- The vendor-only tab order now matches the pre-feature order. NEW-1 had added "Close drawer" after Account.
- **Open drawer (dual-module and Super Admin), keyboard only:**
  - Focus "Open menu" and press Enter: the drawer opens, and the overlay computes to `visible`, so it can be clicked and focused.
  - Tab reaches **Vendor Management** and **Street Sweepers**.
  - Enter on Street Sweepers goes to `/sweepers`.
  - Escape closes the drawer, the overlay is hidden again, and a 26-step Tab walk afterwards reaches neither "Close drawer" nor a drawer item.
  - A pointer click on the dimmed area still closes the drawer.
- **Evidence:** `msc-c3-new1-{vendor,sweeper,dual,super}-closed-light.png`, `msc-c3-new1-dual-open-light.png`, `msc-c3-new1-super-open-light.png`.
- **Jest:** `drawer-overlay-web.test.tsx`, 2/2 pass:
  - "the closed overlay is hidden, so it is not a tab stop"
  - "the open overlay stays visible and can be focused"

### 3. `onSend` catch and the stale comment: FIXED, verified in code and Jest
- **`CheckInScreen.tsx` `onSend`:** now `try { … } catch { setLocalError(SAVE_FAILED) } finally { setBusy(false) }`.
- **Jest:** "a send that fails after saving (the kept photo cannot be read) is reported, not dropped silently" passes. `readPhoto` rejects once, and the test expects:
  - `check-in-local-error` with `SAVE_FAILED`
  - no `submitCheckIn`
  - both outbox files kept
- **`check-in-errors.ts`:** the `final` comment now reads "the item is deleted at once (it can never be accepted); the reason is shown". That matches `runSend`.

### 4. Regression
- **BUG-1 (web, light):** I blocked Firestore and reloaded `/sweepers`.
  - After 1.5 s: "Could not load routes. Check your connection." with Retry, 0 rows, and no "No districts yet".
  - Retry while still blocked stays in the error state.
  - After unblocking, Retry renders the rows in 0.35 s.
  - Evidence: `msc-c3-bug1-first-load-error-light.png`, `msc-c3-bug1-retry-recovered-light.png`
- **BUG-2 (web, light):** I blocked Firestore after an online load.
  - After 70 s, all 17 rows are kept and the banner reads "Could not refresh the routes. Showing the last loaded list.", with no horizontal overflow.
  - After unblocking, the banner clears on the next refresh (48 s).
  - Evidence: `msc-c3-bug2-refresh-offline-light.png`
- **BUG-3:**
  - Drawer items: Vendor Management / Street Sweepers `aria-selected` is true/false on `/` and swaps on `/sweepers` (dual-module and Super Admin).
  - District chips: `role="radio"` with exactly one `aria-checked="true"`, which follows the selection (light and dark). Evidence: `msc-c3-bug3-district-checked-dark.png`
- **BUG-4:**
  - With the drawer closed, its root is `aria-hidden="true"`, its items have `tabindex="-1"`, and the accessibility tree has no drawer items and no "Signed in as".
  - With it open, the items are in the tree and can be reached by Tab.
- **BUG-5:**
  - Sweeper-only Account (light and dark): "Signing out keeps check-ins not sent yet on this phone."
  - Dual-module and Super Admin, `/account` and `/sweepers/account`: keep the scan-results wording.
  - Vendor-only: unchanged.
  - Evidence: `msc-c3-bug5-sweeper-account-light.png`, `msc-c3-bug5-dual-sweepers-account-light.png`
- **BUG-6:** none of the 17 row names contains "..", in light or dark. Route 3 reads "Route 3 · Leon Kilat Jct. SAMPLE, CHARLIE. …".
- **Stuck retries:** the Jest suites pass in the full run (`RouteListScreen` "kept check-ins that need a new location", `outbox-restart`, `CheckInScreen` resume and discard). On the web, there is no outbox banner, no "Needs new location" badge and no Retry all, and the check-in fallback is unchanged. The outbox is empty on the web by design.
- **Vendor-only:**
  - lands on `/` with Allow camera
  - has no Open menu or drawer on `/`, `/results` or `/account`
  - is redirected from `/sweepers`, `/sweepers/check-in/d2-r01` and `/sweepers/account` to `/`
  - Its tab order is now the same as before the feature (see NEW-1 above).
- **Dual-module and Super Admin drawer:**
  - Open menu → Street Sweepers → `/sweepers`
  - Open menu → Vendor Management → `/`
  - Escape and an overlay click both close the drawer
- **Camera after switching modules (dual-module and Super Admin):** on `/sweepers`, there are 0 `<video>` elements and 0 `testID="camera"` nodes. The Scanner `viewfinder` wrapper stays mounted at 0×0 and is not visible, the same as noted in cycle 2. My re-used cycle 2 script checks for that wrapper too, so it prints "BAD" on that one line; that is a false alarm, and AC-10 (`testID="camera"`) holds.

## Observations (cycle 3, not defects against any AC)
- **OBS-3 (web, keyboard, library behaviour, not a regression):** while the drawer is open, the screen behind it is `aria-hidden`, but its controls stay in the tab order. Focus does not move into the drawer when it opens. After Enter on "Open menu", Tab goes to Allow camera, Scanner, Results, Account, Close drawer and (body) before it reaches Vendor Management. The items can be reached and Escape works, so the cycle 3 requirement is met. The cycle 2 "open" tab order was the same. A focus move or trap on open would improve this. Suggested follow-up; not blocking.
- **OBS-4 (wording):** a user whose reads are refused (inactive `officers` doc) sees "Could not load routes. Check your connection.", although the cause is not the connection. This matches AC-17 as written, which covers any failing first load, so it is not a defect. AC-25's "Your account cannot send check-ins…" applies only to submits. The product owner could consider a refusal-specific message later.

## Final per-AC table (cycle 3)

Abbreviations: **J** = Jest in this cycle (full run 824/824), **W** = web/Playwright in this cycle, **C** = command run in this cycle.

| AC | Result | Basis (this cycle) |
|---|---|---|
| AC-1 Parse rating | PASS | C: backend `npm test` 475/475 |
| AC-2 Stored | PASS (smoke from cycle 1) | Backend untouched since cycle 1. `npm test` passes. The `dev:check-in` smoke was not repeated. |
| AC-3 Backward compatible | PASS (cmd part); "added lines only" NOT TESTED | Backend unchanged. No git baseline. |
| AC-4 Duplicate keeps rating | NOT TESTED | Needs `test:emulator` (not in the QA gate list). The release review ran it (683/683). |
| AC-5 Rejections unchanged | NOT TESTED | Same as AC-4 |
| AC-6 Backend gates | PARTIAL | `npm test` PASS. build, lint and test:emulator are not in the QA gate list. |
| AC-7 Role helpers | PASS | J |
| AC-8 Vendor-only | PASS | W: landing, no menu or drawer, three redirects, tab order back to the pre-feature order (NEW-1 fixed). J |
| AC-9 Sweeper-only | PASS | W: `/sweepers` landing, Account wording, Tab walk. J |
| AC-10 Dual-module | PASS | W: drawer by pointer and keyboard, selection state, both directions, no camera/video, Escape, overlay click. J |
| AC-11 No module | PASS | J |
| AC-12 PIN activation | PASS | J |
| AC-13 Vendor regression | PASS, with the cycle 1 caveat | J full pass. W: vendor URLs, screens, wording and tab order unchanged. Deviation 1 still needs the reviewer's acceptance. |
| AC-14 Routes and shift | PASS | W: 17 rows, district picker, statuses, light and dark. J |
| AC-15 Schedule utils | PASS | J |
| AC-16 Minimal reads | PASS | J. The cache is memory only and is now limited to one account (release-review item fixed). |
| AC-17 Refresh and errors | PASS | W: first-load error with Retry and recovery; offline refresh banner and recovery; a refused user gets the error state. J |
| AC-18 Camera | PASS (J); device NOT TESTED | J |
| AC-19 Location permission | PASS (J); device NOT TESTED | J |
| AC-20 Live fix | PASS (J); device NOT TESTED | J |
| AC-21 Rating | PASS (J) | J |
| AC-22 Request | PASS (J) | J |
| AC-23 Accepted | PASS (J) | J |
| AC-24 Rejection messages | PASS (J) | J, including the new `onSend` catch test |
| AC-25 Account not allowed | PASS (J) | J. Refused reads no longer fall back to the cache (permission-denied and unauthenticated tests). |
| AC-26 No silent loss | PASS (J); device NOT TESTED | J: the offline fallback is kept for the same user on connection errors only |
| AC-27 Automatic retry | PASS (J) | J |
| AC-28 Survives restart | PASS (J); device NOT TESTED | J |
| AC-29 Leaving and signing out | PASS (J), deviation 6 still for the reviewer | J: sign-out clears the board. W: in-app sign-out → sign-in as another user, Account wording per role. |
| AC-30 Privacy | PASS | J. W: no previous account's route or cleaner names shown to the next user (blocking item fixed) |
| AC-31 Foreground only | PASS (cycle 2 result) | No `app.json`, `android/` or dependency changes since cycle 2 (timestamps checked) |
| AC-32 Dependencies | PASS (cycle 2 result) | Same; `package.json` unchanged in fix cycle 2 |
| AC-33 Web fallback | PASS | W: fallback on `/sweepers/check-in/d2-r01` (client-side and direct), light and dark |
| AC-34 Accessibility | PASS (J + W) | W: closed drawer and overlay out of the tab order and the tree; open drawer reachable by keyboard; ARIA states; no ".." in names. OBS-3 is outside the AC bullets. |
| AC-35 Mobile gates and scope | PASS (gates); git scope NOT TESTED | C: jest, tsc and lint pass. File timestamps match the declared change list. No git baseline. |
| AC-36 Device check | NOT TESTED | Rollout only, by plan |

## Defect status after cycle 3

| ID | Severity | Status |
|---|---|---|
| Release review: cached board kept across users | Major | **Fixed, verified** (web: district carry-over and refused user; Jest: 5 new tests) |
| NEW-1 | Minor (web) | **Fixed, verified** (real signed-in Tab walk for vendor-only, sweeper-only, dual-module and Super Admin) |
| `onSend` with no `catch` | Nit | Fixed, verified (code and Jest) |
| Stale comment in `check-in-errors.ts` | Nit | Fixed, verified (code) |
| BUG-1 to BUG-6, stuck retries | — | Still fixed (web and Jest re-run) |
| OBS-3 (no focus move into the open drawer, web) | Observation | Open; suggested follow-up |
| OBS-4 (refused read worded as a connection error) | Observation | Matches AC-17 as written |

## Still NOT TESTED (cycle 3)
- real camera, GPS, Android permission dialogs, the on-device outbox and the cached-route fallback on Android, airplane-mode retry, the Android back button, and TalkBack (AC-36)
- pull-to-refresh on the web
- AC-4, AC-5, and the AC-6 build, lint and test:emulator steps (the release review ran these)
- git-baseline scope checks (AC-3, AC-35)
- expo-doctor

## Leftover test data (cycle 3)
- Two new emulator-only Auth users with their `officers` docs: `qa-msc-sweeper2` (active) and `qa-msc-inactive` (`active: false`). The earlier `qa-msc-*` users remain.
- No check-ins were created. Firestore was blocked only inside Playwright browser contexts. The shared emulators kept running the whole time, and no production project was contacted.
