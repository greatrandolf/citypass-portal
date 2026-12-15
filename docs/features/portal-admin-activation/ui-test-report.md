# UI test report: portal-admin-activation

Cycle: 1 (first UI QA pass). All results below come from browser runs in this session (2026-12-07).

## Environment

| Item | Value |
|---|---|
| App | `citypass-portal` web, Expo dev server at http://localhost:8091 (already running, not started or stopped by QA) |
| Backend | Firebase emulators: Auth 9099, Firestore 8080, Functions 5001, Storage 9199 (already running) |
| Browser | Playwright (`playwright-core`) driving Chromium headless shell 1234 (arm64) |
| Viewports | 1440x900 desktop (sidebar), 375x812 mobile (`isMobile`, `hasTouch`, DPR 2, nav sheet) |
| Themes | Light for every flow; dark spot checks of the New account form, the activation panel (web and both modes, 1440 and 375) and the Activate page (375) |
| Simulator / device | None. Per instructions this feature is tested web-first; no iOS simulator or Android emulator was used |
| Network | Every request stayed on `localhost` / `127.0.0.1` (non-local hosts observed: none) |
| Sign-in | Super Admin `qa-admin@example.test` (password read from the scratchpad file at run time, never printed). Existing seeded emulator accounts `qa-msc-*@example.test`. New accounts created by QA all use `qa-paa-*@example.test` |

Web Share: the headless Chromium shell has no `navigator.share` (`typeof navigator.share === 'undefined'`), so it is the "unsupported" case. The "supported" case was tested with an `addInitScript` stub that defines `navigator.share` (records the payload; can resolve, throw `AbortError`, or throw a generic `Error`) and `navigator.canShare = () => true`. Real Safari / Chrome share sheets and Firefox were not run.

## Results per acceptance criterion

| AC | Result | Evidence |
|---|---|---|
| AC-1 Admin + Officer panel (web mode) | **PASS** (1440 + 375, light + dark) | Intro text exactly "Send this link to {name}. They open it in a web browser, create a password and confirm it, then sign in with {email}."; link `http://localhost:8091/activate#token=…`; Copy link is the primary (filled navy, `rgb(0,39,74)`; light-blue in dark) button; "Valid until Dec 08, 2026, 9:18 PM (Asia/Manila)"; single-use banner present; `activation-qr` absent; panel text has no `Verifier`/`PIN`. `w1440-light-panel-adminOfficer.png`, `m375-light-panel-adminOfficer.png`, `d1440-dark-panel-adminOfficer.png`, `d375-dark-panel-adminOfficer.png` |
| AC-2 Super Admin panel | **PASS** (browser) | Ticking Super Admin and creating gives web mode: WEB intro, no QR, no Verifier/PIN text. `w1440-light-panel-super.png`, `m375-light-panel-super.png`. (The six-role payload itself is a component-level check; the Firestore doc of the earlier-created Super Admin probe holds all six roles.) |
| AC-3 Officer-only panel | **PASS** (browser) | Web mode, no QR, no Verifier/PIN text. `w1440-light-panel-officer.png` |
| AC-4 Inspector-only panel | **PASS** (browser) | Intro unchanged ("In the CityPass Verifier app, {name} scans this QR code and creates a 6-digit PIN. On a computer, they open the link and set a password."); QR rendered at 240x240 CSS px; Copy link (secondary), valid-until, single-use banner. QR payload equality with the link was not decoded in the browser (unit/component scope). `w1440-light-panel-inspector.png`, `m375-light-panel-inspector.png` |
| AC-5 Inspector + Officer panel (both mode) | **PASS** (browser, Inspector + Officer). Inspector + Admin: panel seen via Regenerate on an Admin + Inspector account (QR present, both-mode confirm text). | BOTH intro text exact; QR 240x240; link; `activation-one-use` banner "The link works once: for a phone PIN or a web password, not both. Regenerate the activation to set up the other." `w1440-light-panel-inspOfficer.png`, `m375-light-panel-inspOfficer.png`, `d375-dark-panel-inspOfficer.png`, `a1440-regen-panel-adminInspector.png` |
| AC-6 `activationModeFor` table | Unit: **NOT TESTED** here (unit scope). Browser part **PASS**: a street-sweeper-only account's regenerated panel is Verifier mode with QR and contains no "Street Sweeper" text. | `x1440-regen-panel-sweeper-only.png` |
| AC-7 Regenerate wording | **PASS** | Admin + Officer: confirm reads "The current link will stop working. A new single-use link valid for 24 hours will be created for {name}." (no "QR code"), then web-mode panel without QR. Inspector: confirm keeps "…single-use link and QR code valid for 24 hours…", panel shows QR. `a1440-regen-confirm-adminOfficer.png`, `a1440-regen-panel-adminOfficer.png`, `a1440-regen-confirm-inspector.png`, `a1440-regen-panel-inspector.png` |
| AC-8 Copy link | **PASS** (browser) | In every mode, clipboard contents equal the displayed URL exactly; label changes to "Copied" and reverts to "Copy link" after ~2.8 s; five rapid clicks leave it in "Copied" with no error. Copy-failure path not reproducible in the browser (clipboard permission granted) -> component scope. `w1440-light-panel-adminOfficer-copied.png` |
| AC-9 Share | **PASS** (browser, stubbed API) | Stub present: "Share link" rendered in all modes; payload `{ title: "CityPass account activation", text: "Activate your CityPass account ({email}). The link works once and expires … (Asia/Manila).", url: <displayed URL> }`; `AbortError` shows nothing; generic error shows "Could not share. Copy the link instead." No stub (headless default): no Share button in any mode, no console error. `w1440-light-panel-adminOfficer-share-failed.png`, `d1440-dark-panel-adminOfficer-share-failed.png`, `m375-light-panel-*.png` (no Share). Real browsers (Chrome/Safari share sheet, Firefox) **NOT TESTED**. |
| AC-10 No-origin banner | **NOT TESTED** (native-only path; web always has an origin) | — |
| AC-11 Activation end to end (fresh profile) | **PASS** (activate page at 1440 and at 375) | Admin + Inspector: name, email, badges "Inspector", "Admin"; mismatch -> "Passwords don't match" (stays on /activate); "abc" -> "Use 10 to 128 characters"; valid password -> signed in, lands `/accounts`. Super Admin: single "Super Admin" badge, same errors, lands `/vendors`. A normal email+password sign-in with the new password also works and lands on the same page. `a1440-activate-adminInspector*.png`, `a375-activate-adminInspector*.png`, `a1440-activate-super*.png`, `a375-activate-super*.png` |
| AC-12 Reuse and regenerate | **PASS** | Reopening a redeemed link in a fresh context shows "This activation link has expired or was already used. Ask your administrator for a new one." Regenerate on an unredeemed Admin + Officer account: old link -> invalid; new link -> sets password and signs in (lands `/vendors`, correct for an Officer per D6); old link still invalid afterwards; new link invalid after use. `a1440-activate-super-reused.png`, `a1440-regen-old-link-invalid.png`, `a1440-activate-admin-regen*.png` |
| AC-13 No hardcoded origin | **PASS** (code grep + browser) | `grep` of `src/` (non-test) for `citypass.ph`, `cebucitypass`, `web.app`: no hits. Links in the browser use `http://localhost:8091` (= `window.location.origin`). |
| AC-14 Switch / sweeper suites | **NOT TESTED** (code/unit scope) | — |
| AC-15 No hidden modules in nav | **PASS** (1440 sidebar + 375 nav sheet) | Role sets: Super Admin, Officer-only (new, activated in-run), Admin + Inspector (new, activated in-run), `streetSweeper`-only, `ccto`-only, `adminSweeper`. No "Street Sweepers", "CCTO Personnel" or "Sweeper Workflows" at either width. "Accreditation Modules" label is absent for viewers without a visible module (Admin + Inspector, sweeper-only, ccto-only, adminSweeper) and present for Super Admin / Officer. See low-severity note B-1. `h1440-*-landing.png`, `h375-*-navsheet.png` |
| AC-16 Direct sweeper URLs | **PASS** | Full page loads of `/street-sweepers`, `/street-sweepers/areas`, `/street-sweepers/cleaners` end on: Super Admin `/vendors`; Officer `/vendors`; Admin + Inspector `/accounts`; sweeper-only `/home`; ccto-only `/home`; adminSweeper `/accounts`; signed out `/login`. Same result at 1440 and 375, and for an in-app `history.pushState` to `/street-sweepers`. A 40 ms DOM poll never saw "Route Assignment", "Street Sweepers", "Districts & Routes", "Import Roster XLS" or "Print District" during any redirect. `h1440-*-after-direct-cleaners.png` |
| AC-17 `landingPath` 64 sets | **NOT TESTED** (unit). Browser landings for the six role sets match the table above. | — |
| AC-18 Checklist has no hidden rows | **PASS** | New account (Super Admin, 1440/375, light/dark) and Edit (Super Admin on sweeper, dual, ccto and Super Admin rows; adminSweeper on a sweeper row): `role-street-sweeper` and `role-ccto` count 0; Administration (Super Admin, Admin) and Vendor Management (Inspector, Officer) unchanged. `w1440-light-new-account-form.png`, `m375-light-new-account-form.png`, `e1440-edit-super.png`, `e1440-adminsweep-edit.png` |
| AC-19 Hidden roles kept on save | **PASS** (browser + Firestore emulator) | QA Sweeper Two `['streetSweeper']` + tick Officer -> `['officer','streetSweeper']`; QA Dual Module `['inspector','streetSweeper']` name-only -> unchanged roles; untick Inspector -> `['streetSweeper']`. All changes reverted afterwards (verified in Firestore). `e1440-edit-sweeper2-tick-officer.png`, `e1440-edit-dual-name-only.png` |
| AC-20 Hidden-only account saves | **PASS** (browser part) | QA CCTO Only `['ccto']` name-only save: no form or roles error, roles stay `['ccto']`; name reverted. `validateAccountForm` unit part NOT TESTED. `e1440-edit-ccto-name-only.png` |
| AC-21 Row badges | **PASS** | sweeper-only, ccto-only and the deactivated sweeper show one neutral "No portal role" badge (a11y "Role: none in the portal"); QA Dual Module and the long-name dual account show only "Inspector"; QA Super Admin shows only "Super Admin"; adminSweeper shows only "Admin". No "Street Sweepers" or "CCTO Personnel" text on `/accounts` (the only "CCTO" text is the seeded account name "QA CCTO Only"). `e1440-rows-no-portal-role.png`, `e1440-rows-dual-super.png` |
| AC-22 Sweeper-only / ccto-only landing | **PASS** (1440 + 375) | Both land on `/home` "No modules available yet" with name + email and 0 role badges; account-menu trigger and profile show name and email with no role line (profile a11y label "QA Sweeper Only, qa-msc-sweeper@example.test"). `h1440-sweeperOnly-account-menu.png`, `h375-cctoOnly-account-menu.png` |
| AC-23 Activate page, sweeper-only | **PASS** (preview only, browser) | Regenerated QA Sweeper Two link opened at 375 dark: name + email, 0 role badges. Redeem-and-land was not run for this account (component scope; would change the seeded account's password). `x375-dark-activate-sweeper-only.png` |
| AC-24 adminSweeper | **PASS** | Lands `/accounts`; "New account" `aria-disabled="true"` with hint "You have no modules to assign"; force-click opens no dialog. Edit on QA Sweeper Only: all boxes unchecked and disabled, no Street Sweepers row, hint "You have no visible modules to assign."; name-only save succeeds and roles stay `['streetSweeper']` (Firestore); name reverted. `e1440-adminsweep-accounts.png`, `e1440-adminsweep-edit.png` |
| AC-25 Super Admin create / edit | **PASS** (browser part) | Super Admin row shows a single "Super Admin" badge; edit dialog shows all visible boxes ticked and no hidden rows. Payload check is component scope. |
| AC-26 Backend / Verifier untouched | **NOT TESTED** by QA. Note: `citypass-backend/` and `citypass/` are entirely untracked in git (`??`), so `git status --porcelain` cannot show per-feature changes there. | — |
| AC-27 tsc / lint / jest gates | **NOT TESTED** by QA (command gates, not UI) | — |
| AC-28 No new deps / no ios-android | **NOT TESTED** by QA (code check) | — |

### Other checks

- **Console errors:** the only console errors in every run were `Failed to load resource: 404` for `http://127.0.0.1:9199/v0/b/citypass-29c3b.firebasestorage.app/o/vendor-photos%2FCEB-VND-2026-0136%2F….png` on `/vendors` (a seeded vendor photo missing from the Storage emulator; unrelated to this feature). No `pageerror`, no React warnings logged as errors, none on `/accounts`, `/activate`, `/home`.
- **Horizontal overflow at 375:** none. `scrollWidth == clientWidth == 375` on `/accounts`, the New account form, every activation panel (including an 80-character name with a long email), the Activate page in all states, `/home`, and the landing page of every role set. No element extends past the viewport.
- **Rapid repeated taps:** double-click plus an extra click on "Create account" created exactly one account (one Firestore doc for the email) and one panel.
- **Long text:** an 80-character name and a 70-character email wrap cleanly in the dialog title, success banner, intro, QR frame and link box at 375 (`x375-panel-long-name.png`). An 87-character name is rejected with "Name must be 2 to 80 characters" (existing validation, `x375-long-name-create-fail.png`).
- **Admin-only role set:** creating an account with only Admin ticked is blocked with "Select at least one module for this admin" (existing validation, `a1440-admin-only-validation.png`), so "Admin" in AC-15 / AC-16 was tested as Admin + Inspector and Admin + Officer.
- **Not covered:** keyboard avoidance and rotation (no simulator for this web-first feature); slow / failed network on the activation flow; real Web Share in Safari / Chrome and its absence in Firefox; Android back button.

## Bugs and findings

No failures against the acceptance criteria were found.

| ID | Severity | Title |
|---|---|---|
| B-1 | Low (UX, not an AC failure) | Empty sidebar / nav sheet for viewers with no visible module |

**B-1. Empty sidebar / nav sheet for viewers with no visible module**
- Steps: sign in as an Admin + Inspector account (or `qa-msc-adminsweep`, `qa-msc-sweeper`, `qa-msc-ccto`); at 1440 look at the sidebar; at 375 tap "Open navigation menu".
- Expected (product): navigation shows at least one item, or the hamburger is hidden when there is nothing to navigate to.
- Actual: the sidebar under the brand is blank, and at 375 the hamburger opens a full-height sheet that has only the brand header and a close button. This matches D9 and AC-15 (the empty "Accreditation Modules" group is not rendered). Before this feature, the CCTO "Coming soon" entry was always there, so the sheet was never empty. User Accounts and Settings are still reachable from the account menu.
- Screenshots: `h1440-admin-landing.png`, `h375-admin-navsheet.png`, `h375-sweeperOnly-navsheet.png`, `h375-adminSweeper-navsheet.png`.

## Test data left in the emulator

- New pending or active accounts `qa-paa-*@example.test` (about 30) were created by these runs.
- Seeded accounts edited during AC-19, AC-20 and AC-24 (QA Dual Module, QA Sweeper Two, QA CCTO Only, QA Sweeper Only) were restored to their original names and roles. This was verified in Firestore.
- QA Sweeper Two's activation token was regenerated and not redeemed. Its existing password is unchanged.

## Commands and tool actions

Scripts are in `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa/paa/`. Raw results are in the `*.json` files next to them.

- `lib.mjs`: Playwright helpers (launch, context with clipboard permission, optional `navigator.share` stub, login, overflow probe, non-local-request logger).
- `node create.mjs 1440 share light w`, `node create.mjs 375 noshare light m adminOfficer,super,inspector,inspOfficer`, `node create.mjs 1440 share dark d adminOfficer,inspOfficer`, `node create.mjs 375 share dark d adminOfficer,inspOfficer`: create accounts and check the panel (mode, QR, copy, share).
- `node activate.mjs 1440`, `node activate.mjs 375`: run the activation flow end to end, the reused-link check and the regenerate flow.
- `node hidden.mjs`: checks nav, the nav sheet, the account menu and direct URLs for six role sets at both widths, and direct URLs while signed out.
- `node edit.mjs`: checks row badges, hidden-role preservation (verified in Firestore through `127.0.0.1:8080`; the script refuses any other host) and the adminSweeper scope.
- `node extra.mjs`, `ONLYLONG=1 node extra.mjs`: sweeper-only regenerate and activate preview, double submit, long text.

## Verdict

**UI QA: PASS**. Every AC that can be tested in the browser passed at 1440 and 375 in light mode, and the dark spot checks passed. AC-10, AC-14, AC-17 (unit part), AC-26, AC-27 and AC-28, plus the unit and component parts of AC-6, AC-20 and AC-25, were not tested here. The command, unit and code reviewers must cover them. There is one Low UX finding (B-1).
