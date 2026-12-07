# Release report: sweeper-mobile-check-in (cycle 2, after fix cycle 2)

Verdict: RELEASE READY

_This file was saved by the orchestrating session from the release reviewer's returned report, because the reviewer runs read-only. The cycle 1 report (NOT READY) is kept below._

## Checks (all run in this cycle)

| # | Check | Result |
|---|---|---|
| 1a-c | Mobile (`citypass/`): jest, tsc, lint | Exit 0. 63 suites, 824 tests. |
| 1d-g | Backend: lint, build, `npm test`, `test:emulator` | Exit 0. 475 unit tests, 683 emulator tests (isolated ports, project `demo-citypass`). |
| 1h-j | Portal: jest, tsc, lint | Exit 0. 91 suites, 999 tests. |
| 2 | Shared emulators | Not touched (same PIDs before and after). |
| 3 | Open defects | Nothing critical or major is open. |
| 4 | Acceptance criteria | AC-1 to AC-35 MET. AC-36 is a rollout device check. |
| 5 | Diff hygiene | No debug code, focused or skipped tests, TODO or FIXME, or secrets. |
| 6 | Scope | Exactly the fix cycle 2 files, plus gitignored generated files. No changes under `android/`, `ios/`, `eas.json`, the rules, `citypass-portal/src` or the backend source. |

**Process note:** the first mobile jest, tsc and lint runs were batched together. Jest was then rerun alone and passed: 63 suites, 824 tests.

## Cycle 1 blocking item: FIXED
- `setSweeperSessionUser` clears the cached board and district on sign-out and on any uid change.
- The cache is used only when `isConnectionError` is true.
- It is wired into `use-auth.tsx` before any React state update.
- The 5 new tests pass.

## New items from acceptance review cycle 3 (none blocking)
1. **[minor] A mounted screen keeps the previous account's data after a uid change without a sign-out (web only).** This is not blocking:
   - native can't reach this state, because the login route is guarded so a sign-out always comes first and unmounts `(app)`;
   - on the web it needs a second tab and an unusual auth event sequence;
   - nothing new is disclosed beyond what was already on that tab's screen;
   - server rules still govern B's reads.

   This judgement was reasoned from the code; the two-tab case was not reproduced. **Follow-up:** key `(app)` on `session.user.id` or reset the hook state on a uid change.
2. **[minor] `jsdom` is not declared as a devDependency.** It resolves through jest-expo's copy, pinned by the lockfile. **Follow-up:** declare it.
3. **[nit] Misleading `SAVE_FAILED` text after a send failure.** Nothing is lost.
4. **[nit] Fragile NEW-1 CSS selector.** It depends on the English label.

Open observations: OBS-3 (drawer focus on the web) and OBS-4 (wording for a refused read).

## Blocking items
None.

## Rollout steps (each needs the user's explicit approval; none was done)
1. **Exclude the stale `citypass/android/` from the EAS upload:** add a `.easignore` excluding `/android` and `/ios`, or run `npx expo prebuild --clean -p android`.
2. **Deploy the backend** `submitRouteCheckIn` rating change (`firebase deploy --only functions`), before or together with the app.
3. **EAS preview build:** `EAS_PROJECT_ROOT=/Users/fullscale/Desktop/cp-agents/citypass EAS_NO_VCS=1 npx eas-cli@latest build -p android --profile preview`.
4. **AC-36 checks on an Android phone:**
   - the drawer switches modules;
   - location permission and the accuracy readout;
   - an accepted check-in colours the route in the portal;
   - airplane mode gives "Not sent yet", then the check-in is accepted after reconnecting;
   - the edge swipe, the Android back button and TalkBack;
   - the offline cached-route fallback for the same user, and that a different user after sign-out does not see it.
5. **Decide retention (Q4)** for check-in photos, locations and ratings.

## Suggested follow-ups
- Items 1 to 4 and OBS-3 and OBS-4 above.
- Clean up the emulator-only `qa-msc-*` test users.

---

## Earlier report: cycle 1 (superseded)

Verdict: NOT READY

All tests, typechecks and lint pass, and the scope is clean. One open item from the acceptance review blocks release on privacy grounds (RA 10173): the cached route data in `use-sweeper-board.ts`. It is a small fix, and only 1 of the 3 allowed fix cycles has been used.

_This file was saved by the orchestrating session from the release reviewer's returned report, because the reviewer runs read-only._

## Checks (all run in this cycle)

| # | Check | Command (directory) | Result |
|---|---|---|---|
| 1a | Mobile tests | `npx jest --ci` (`citypass/`) | Exit 0. 62 suites, 814 tests. |
| 1b | Mobile typecheck | `npx tsc --noEmit` (`citypass/`) | Exit 0 |
| 1c | Mobile lint | `npx expo lint` (`citypass/`) | Exit 0 |
| 1d | Backend lint | `npm run lint` (`citypass-backend/functions`) | Exit 0 |
| 1e | Backend build | `npm run build` | Exit 0 |
| 1f | Backend unit tests | `npm test` | Exit 0. 24 files, 475 tests. |
| 1g | Backend emulator tests | `npm run test:emulator` (isolated ports, project `demo-citypass`) | Exit 0. 29 files, 683 tests. |
| 1h | Portal tests | `npx jest --ci` (`citypass-portal/`) | Exit 0. 91 suites, 999 tests. |
| 1i | Portal typecheck and lint | `npx tsc --noEmit`, `npx expo lint` (`citypass-portal/`) | Exit 0, exit 0 |
| 2 | Vendor Verifier regression | Same mobile Jest run | All vendor suites pass. The only pre-existing tests modified are `role-routing.test.tsx`, `CreatePinScreen.test.tsx` and `auth.test.ts` (added cases only). |
| 3 | Open defects | Reports | One item raised to **Major** (see "Blocking items"). |
| 4 | Acceptance criteria | Plan vs acceptance review | AC-1 to AC-35 are MET. AC-36 is a rollout check, not a gate. |
| 5 | Diff hygiene | grep over the changed files | No debug code, no skipped tests, no TODO or FIXME. The only key-like string is an emulator placeholder. |
| 6 | Scope | file timestamps, `git log` | No edits under `android/`, `ios/`, `eas.json`, the rules or `citypass-portal/src`. No commits, deploys or EAS commands. |

**About the Jest runs:** the first run started all three suites at once, and under that load some tests timed out after 5 s. Each suite then passed in full when run alone. This is a reliability risk on a busy machine, not a feature defect.

## Blocking item

**[MAJOR] `citypass/src/hooks/use-sweeper-board.ts`: the in-memory last board and district are kept across users.**

- `lastBoard` holds routes, assignments and cleaners' full names, and `sessionDistrictId` holds the last district. Both are module-level variables.
- `resetSessionDistrict()` is called only from tests, never from app code.
- The fallback to `lastBoard` happens on **any** error, including `permission-denied`.
- **Scenario on a shared phone:**
  1. Sweeper A loads the route list, then signs out.
  2. A deactivated sweeper B signs in.
  3. B opens a check-in deep link.
  4. The Firestore rules refuse B's reads, but the screen shows A's cached route and the cleaners' full names.
- The exposure is narrow, but it overrides a server access decision about third parties' personal data.
- **Fix:**
  - Clear both variables when the uid changes and on sign-out.
  - Fall back to the cache only for connection errors, never for `permission-denied` or `unauthenticated`.
  - Add tests for both cases.
  - Correct the BUG-1 note in `implementation-notes.md`.

## Non-blocking items

- **[minor] NEW-1:** on the web, the closed drawer's invisible "Close drawer" overlay is a keyboard tab stop. Android is not affected.
- **[nit] `check-in-errors.ts`:** a comment is out of date.
- **[nit] `CheckInScreen.tsx`:** `onSend` has no `catch`.

## Rollout steps (after RELEASE READY; each needs the user's explicit approval)

1. **EAS archive:** add a `citypass/.easignore` that excludes `/android` and `/ios`, or run `npx expo prebuild --clean -p android` first. The local `android/` folder is stale and would override the new permissions and version.
2. **Backend deploy** of the `submitRouteCheckIn` rating change, before or together with the app.
3. **EAS preview build** of version 1.2.0, with `EAS_PROJECT_ROOT` and `EAS_NO_VCS=1` set.
4. **AC-36 device checks:**
   - the drawer switches modules;
   - location permission and the accuracy readout work;
   - an accepted check-in colours the route in the portal;
   - airplane mode gives "Not sent yet", then the check-in is accepted after reconnecting;
   - the edge swipe, the Android back button and TalkBack.
5. **Retention (Q4):** decide how long check-in photos, locations and ratings are kept, before production use.
