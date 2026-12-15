# Implementation notes: portal-admin-activation

Portal only (`citypass-portal/`). No backend, Verifier, `package.json`, `ios/` or `android/` changes.
All open questions use the plan's defaults: no QR code for Officer-only or Super Admin accounts; Share
shown only where `navigator.share` exists; hidden roles kept without notice; today's Super Admin untick
behaviour kept; no domain change; the server-side mobile-redeem check is left as a follow-up (D10).

## Decisions and deviations

- **Sweeper guard redirect.** The `(sweepers)` guard is `MODULE_ENABLED.streetSweeper && hasRole(…, 'streetSweeper')`.
  `redirectTo` is `'/'` while the switch is off (D6) and `'/home'` while it is on. With the switch on, the
  behaviour is exactly the old one, so `street-sweepers-routing.test.tsx` passes with only the switch mock
  added (AC-14). I checked the SDK 58 docs (router/advanced/protected): `redirectTo` takes a Link-style
  href, it is available in SDK 58 and later, and the outermost failing guard decides the redirect. A
  signed-out visitor therefore still goes to `/login`.
- **Share icon.** `@packages/ui` has no `share` icon. "Share link" uses the existing `upload` icon
  (iOS `square.and.arrow.up`, the iOS share glyph). I did not add a new icon to the UI package.
- **Fake share service.** It is unsupported by default, like Firefox desktop and native, so existing
  screen tests see no Share button. Tests turn it on with `__setSupported(true)`. It is in
  `jest/fakes/share.ts`, re-exported and wired from `jest/fakes/index.ts`.
- **Switch in tests.** Whole sweeper suites use
  `jest.mock('@/constants/modules', () => ({ MODULE_ENABLED: { …all true } }))`. Suites that test both
  states use a new helper, `jest/module-switch.ts` (`withAllModulesOn()` inside a `describe`). It turns
  every module on in `beforeEach` and restores the defaults in `afterEach`. This works because the
  helpers read `MODULE_ENABLED[role]` when they are called.
- **Three sweeper screen suites were not in the plan's list.** `StreetSweepersScreen.test.tsx`,
  `DistrictsRoutesScreen.test.tsx` and `CleanersScreen.test.tsx` render through the router, so they also
  needed the switch mocked on. The only change to each is that mock. No sweeper source changed.
- **"No portal role" also covers legacy accounts with `roles: []`.** Hotel Legacy previously showed no
  badge; it now shows the neutral "No portal role" badge, because the rule is "when `displayRoles` is
  empty".
- **Copy-failed text placement.** The copy-failed alert is now a sibling below the actions row
  (`testID activation-copy-failed`) instead of inside it, and the share-failed alert sits next to it.
  The text is unchanged.
- **`regenerateMessage(account)`** is exported from `UserAccountsScreen.tsx` and builds the mode-aware
  confirm text.

## Changes per acceptance criterion

| AC | What changed |
|---|---|
| AC-1, AC-3 | `ActivationPanel` web mode: `WEB_INTRO`, no QR, link, primary Copy link, Share if supported, valid until, single-use banner. `activation-intro` testID. |
| AC-2, AC-25 | `activationModeFor` returns `web` for any set with `superAdmin`. `expandRoles` is unchanged, so a Super Admin is still created with all six roles. |
| AC-4 | Verifier mode keeps the existing intro (`VERIFIER_INTRO`), a 240 px QR, the link, Copy link (secondary), valid until and the banner. |
| AC-5 | Both mode adds `BOTH_INTRO` and the `activation-one-use` info banner (`BOTH_ONE_USE_TEXT`). |
| AC-6 | New `src/utils/activation-mode.ts` (`ActivationMode`, `VERIFIER_ROLES`, `activationModeFor`). |
| AC-7 | `regenerateMessage`: web mode drops "and QR code". The panel gets `roles`/`email` from `activation.account`. |
| AC-8 | The copy behaviour is unchanged in every mode. |
| AC-9 | New `src/services/web-share.ts` (`createWebShareService`, `webShareService`): feature-detected, never throws, `AbortError` → `cancelled`. Wired as `shareService` in `instances.ts` and `services/index.ts`. The panel shows "Share link" when `canShare(url)` is true. A failure shows the alert "Could not share. Copy the link instead."; a cancel shows nothing. |
| AC-10 | The no-origin banner is unchanged. |
| AC-11, AC-12 | No code change needed. The Activate screen copy is unchanged. These are browser QA. |
| AC-13 | Links still come only from `portalOrigin()` through `buildActivationUrl`. A grep of `src/` for `citypass.ph`, `cebucitypass` and `web.app` (outside tests) finds nothing. |
| AC-14 | New `src/constants/modules.ts` (`streetSweeper: false`, `ccto: false`). No sweeper or CCTO code or route deleted. |
| AC-15 | `SidebarNav`: the Street Sweepers module only when enabled and held, CCTO "Coming soon" only when `MODULE_ENABLED.ccto`, and the "Accreditation Modules" group not rendered when empty. `workflowGroupFor` never returns `sweepers` while the module is off. `NavSheet` reuses `SidebarNav`. |
| AC-16 | The `RootNavigator` guard (see above). |
| AC-17 | `landingPath` checks `MODULE_ENABLED.streetSweeper` before `/street-sweepers`. |
| AC-18 | `RoleChecklist` renders the Street Sweepers and CCTO rows only when `isRoleVisible`. |
| AC-19, AC-20 | `CHECKLIST_MODULES`, `CHECKLIST_ORDER`, `sortRoles`, `moduleRolesOf`, `expandRoles`, `toggle*`, scope helpers and validation are unchanged. Hidden roles stay in the form's `roles` state and are saved. |
| AC-21 | `displayRoles` drops roles that are not visible. `AccountRow` shows a neutral "No portal role" badge (`NO_PORTAL_ROLE_LABEL`, a11y "Role: none in the portal") when that list is empty. |
| AC-22, AC-23 | These follow from `displayRoles`, `accountRoleLabel` and `landingPath`. `NoModulesScreen` changed in its doc comment only. |
| AC-24 | `visibleGrantableRoles(scope)` in `account-scope.ts` drives `canCreate`. `RoleChecklist` shows `NO_VISIBLE_MODULES_HINT` (`role-no-visible-modules-hint`) for a scoped viewer with no enabled visible module. |
| AC-26, AC-28 | `citypass-backend/` and `citypass/` were not edited by this feature. Their `git status` shows only files I did not touch (`.DS_Store` files and `citypass/.easignore`). No dependency was added. |
| AC-27 | See the test results below. |

The README has a new "Hidden modules" section and an "Account activation links" section with the
activation-origin release note.

## Files

New:
- `src/constants/modules.ts`
- `src/utils/activation-mode.ts`
- `src/services/web-share.ts`
- `jest/fakes/share.ts`
- `jest/module-switch.ts`
- `src/utils/__tests__/activation-mode.test.ts`
- `src/services/__tests__/web-share.test.ts`
- `src/screens/admin/UserAccounts/__tests__/ActivationPanel.test.tsx`
- `src/navigations/__tests__/hidden-modules.test.tsx`

Modified source:
- `src/utils/roles.ts`
- `src/utils/account-scope.ts`
- `src/services/instances.ts`
- `src/services/index.ts`
- `jest/fakes/index.ts`
- `src/screens/admin/UserAccounts/ActivationPanel/{ActivationPanel.tsx,index.ts}`
- `src/screens/admin/UserAccounts/AccountFormDialog/AccountFormDialog.tsx`
- `src/screens/admin/UserAccounts/UserAccountsScreen.tsx`
- `src/screens/admin/UserAccounts/RoleChecklist/{RoleChecklist.tsx,index.ts}`
- `src/screens/admin/UserAccounts/AccountRow/{AccountRow.tsx,index.ts}`
- `src/screens/shared/NoModules/NoModulesScreen.tsx` (comment only)
- `src/navigations/RootNavigators/RootNavigator.tsx`
- `src/navigations/PortalNavigator/SidebarNav/{SidebarNav.tsx,workflow-group.ts}`
- `README.md`

Modified tests:
- `roles.test.ts`
- `account-scope.test.ts`
- `workflow-group.test.ts`
- `account-menu.test.tsx`
- `portal-wide.test.tsx`
- `role-routing.test.tsx`
- `street-sweepers-routing.test.tsx`
- `polygon-editor-web.router.test.tsx`
- `route-map-web.router.test.tsx`
- `StreetSweepersScreen.test.tsx`
- `DistrictsRoutesScreen.test.tsx`
- `CleanersScreen.test.tsx`
- `UserAccountsScreen.test.tsx`
- `UserAccountsScreen.scope.test.tsx`
- `RoleChecklist.a11y.test.tsx`
- `RoleChecklist.scope.test.tsx`
- `ActivateScreen.test.tsx`

Not touched (from the plan's must-not-change list): `src/app/**`, sweeper screen sources,
`src/services/sweepers*`, `PortalNavigator.tsx`, `TopBar/**`, `ActivateScreen.tsx`, `package.json`.

The working tree also has uncommitted changes from the earlier `ccfava-card-logo` feature (IdCard,
id-card-html, id-card-assets, ccfava logo). They are not part of this feature and were left as they were.

## Test results (run in this cycle, from `citypass-portal/`, one at a time)

| Command | Result |
|---|---|
| `npx jest --ci --selectProjects native` | **89 suites / 1089 tests passed** (baseline before the feature: 85 / 987) |
| `npx jest --ci --selectProjects web-router` | **6 suites / 13 tests passed** (unchanged count; the sweeper router tests run with the switch on) |
| `npx tsc --noEmit` | exit 0, no errors |
| `npx expo lint` | exit 0, no warnings |

Note: one of the three full native runs had 7 failures in `CleanersScreen.test.tsx`. That suite passes
on its own, and the next two full runs passed completely (89 / 1089). This looks like flakiness under
parallel load, not a regression; the only change to that suite is the switch mock. Jest also prints
the existing "worker process has failed to exit gracefully" warning, which appeared in the baseline too.

The running dev server (port 8091) still serves the web bundle (HTTP 200), and the bundle contains the
new strings. Browser QA (AC-1, AC-7, AC-9, AC-11, AC-12, AC-15, AC-16, AC-18, AC-22, AC-24, both themes)
is left to the UI QA step.
