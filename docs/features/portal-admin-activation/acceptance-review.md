# Acceptance review: portal-admin-activation

Verdict: **PASS**

_This file was saved by the orchestrating session from the acceptance reviewer's returned report, because the reviewer runs read-only._

All 28 acceptance criteria are MET. Typecheck, lint and both Jest projects pass in this cycle. No critical or major defects were found. UI QA's B-1 does not block.

## Checks (run by the reviewer this cycle, from `citypass-portal/`, one at a time)
| Command | Result |
|---|---|
| `npx jest --ci --selectProjects native` | exit 0. 89/89 suites, 1089/1089 tests. The CleanersScreen flake did not occur. |
| `npx jest --ci --selectProjects web-router` | exit 0. 6/6 suites, 13/13 tests. |
| `npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, no warnings |

## Criteria
| ID | Status | Evidence |
|---|---|---|
| AC-1 | MET | `ActivationPanel.tsx`: `WEB_INTRO`; no QR in web mode; Copy link is primary. Test "Admin + Officer (AC-1)" checks there is no Verifier/PIN text. UI: `w1440-light-panel-adminOfficer.png`, plus 375 and dark versions. |
| AC-2 | MET | `activation-mode.ts` returns `web` for `superAdmin` first. Tests in activation-mode and UserAccountsScreen. UI: `w1440-light-panel-super.png`. |
| AC-3 | MET | `['officer'] → web`. Panel test. UI: `w1440-light-panel-officer.png`. |
| AC-4 | MET | `VERIFIER_INTRO` is unchanged; QR payload equals the URL at 240 px. UI: `w1440-light-panel-inspector.png`. |
| AC-5 | MET | `BOTH_INTRO` plus the one-use banner. UI: `w1440-light-panel-inspOfficer.png`. |
| AC-6 | MET | `activation-mode.test.ts` covers the full table. A sweeper-only panel shows no "Street Sweeper" text. |
| AC-7 | MET | `regenerateMessage()` drops "and QR code" in web mode. Test plus UI `a1440-regen-*`. |
| AC-8 | MET | Copy logic unchanged (2500 ms feedback, failure text). Tests plus UI clipboard check. |
| AC-9 | MET | `web-share.ts` never throws: `AbortError` → cancelled, anything else → failed. Unit and panel tests; UI checked with a stub. |
| AC-10 | MET | The no-origin path is unchanged. Panel test. |
| AC-11 | MET | ActivateScreen test plus UI end to end at 1440 and 375. |
| AC-12 | MET | UI: a reused link is invalid; regenerate gives a working new link. |
| AC-13 | MET | The URL comes only from `portalOrigin()`. A grep found no hardcoded domains in `src/`. |
| AC-14 | MET | One switch in `src/constants/modules.ts`. The sweeper suites changed only by the mock block. No deletions. |
| AC-15 | MET | SidebarNav and workflow-group are gated. Tests plus UI at both widths. |
| AC-16 | MET | RootNavigator guard, `redirectTo '/'` while off. Router tests and UI for 7 role sets. |
| AC-17 | MET | `roles.test.ts` loops over all 64 role sets. |
| AC-18 | MET | RoleChecklist renders only visible rows. Tests plus UI. |
| AC-19 | MET | Role helpers unchanged. Update payloads tested. UI checked against the emulator Firestore. |
| AC-20 | MET | `account-form.ts` unchanged. A ccto-only account saves a name change. |
| AC-21 | MET | "No portal role" neutral badge. UI `e1440-rows-no-portal-role.png`. |
| AC-22 | MET | Lands on /home with no badges and no role line in the account menu. |
| AC-23 | MET | ActivateScreen test: the sweeper-only preview has no role badge. |
| AC-24 | MET | adminSweeper: New account disabled, Edit hint, a name-only save keeps the roles. |
| AC-25 | MET | `expandRoles` unchanged. Super Admin sends six roles. |
| AC-26 | MET | Checked by file mtime. No source changes in `citypass-backend/` or `citypass/` since the feature began (21:02:49). |
| AC-27 | MET | All four commands pass. |
| AC-28 | MET | No changes to package, app.json, ios or android. No new third-party imports. |

## Security and error handling
- **Tokens:** no `console.*` in changed sources. The token appears only in the displayed, copied or shared URL. The share text holds the email and expiry, not the token.
- **Origin:** comes only from `portalOrigin()`.
- **Hidden roles and privileges:** hidden roles are preserved because only rendering is filtered. Role, scope and validation helpers and the backend are unchanged.
- **Unhandled rejections:** `shareService.share` never rejects. The press handlers use `void`.
- **Feedback:** the alerts use `accessibilityRole="alert"`, a cancelled share is silent, and the copy timer is cleaned up on unmount.

## Defects
1. **[minor, non-blocking]** `SidebarNav.tsx:90` (UI QA B-1). Viewers with no visible module get a blank sidebar, and at 375 px an empty nav sheet. This matches plan D9 and AC-15, and User Accounts and Settings stay reachable from the account menu. **Follow-up:** hide the hamburger and collapse the sidebar when there is nothing to show, or show a "No modules" note.
2. **[nit]** `account-form.test.ts` does not assert `['admin','streetSweeper']` (only `['admin','ccto']`, which uses the same path).
3. **[nit]** "Share link" uses the `upload` icon, because `@packages/ui` has no share icon.
4. **[nit]** Screenshots show full localhost emulator activation tokens. Redact them before sharing the docs outside the team.
5. **[info, out of scope]** D10: `redeemActivationMobile` has no role check. This is a backend follow-up.

## Scope
- **Extra test-only files:** `jest/fakes/share.ts`, `jest/module-switch.ts`, and the switch mock added to three sweeper screen test suites. All are justified in the implementation notes.
- **Must-not-change list:** respected.
- **Excluded from this review:** the earlier uncommitted ccfava-card-logo changes.
