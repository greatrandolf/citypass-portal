# Implementation notes: account-menu

Plan: `feature-plan.md` (AM1–AM18), using the default answers to the open questions:
- OQ1: `ThemeModeMenu` stays on the login screen only.
- OQ2: the trigger shows avatar, name, role and chevron at 1024 px and up, and the avatar only below that.
- OQ3: there is no sign-out confirmation.

Step 9 (the OQ1 "remove everywhere" variant) was skipped.

## Files changed

New
- `packages/ui/src/Popover/index.ts`, `styles.ts`, `Popover.tsx`: the anchored dropdown shell. It is a transparent Modal with a measured, right-aligned and clamped panel and a non-focusable backdrop. It exports `popoverPosition` (pure) and `POPOVER_FALLBACK_ANCHOR`.
- `src/navigations/PortalNavigator/AccountMenu/index.ts`, `styles.ts`, `AccountMenu.tsx`: the trigger (`full` / `compact`) and the menu (profile header, Settings, Sign out). Also exports `SETTINGS_PATH`.
- `src/utils/menu-keys.ts`: `menuKeyTarget(key, current, count)`, which handles ArrowUp/ArrowDown/Home/End for the menu (see Deviations).
- `packages/ui/src/__tests__/Popover.test.tsx`
- `src/navigations/__tests__/account-menu.test.tsx`
- `src/utils/__tests__/menu-keys.test.ts`

Changed
- `src/utils/roles.ts`: adds `accountRoleLabel(roles, desk)`, the old `OfficerFooter` rule.
- `src/utils/__tests__/roles.test.ts`: adds the `accountRoleLabel` cases (AM6).
- `src/components/ThemeModeMenu/ThemeModeMenu.tsx` and `styles.ts`: now built on `Popover`. The testIDs and labels are unchanged. Its own `measureInWindow`, backdrop and overlay code is removed.
- `src/navigations/PortalNavigator/TopBar/TopBar.tsx`: `ThemeModeMenu` is replaced by `<AccountMenu variant="full" testID="topbar-account-menu" />` (wide only). The comment is updated.
- `src/navigations/PortalNavigator/TopBar/styles.ts`: adds `actionsWide` (`justifyContent: 'flex-end'`, `marginLeft: 'auto'`). It keeps the account trigger right-aligned when the bar wraps at 1024–1440 px (R1).
- `src/navigations/PortalNavigator/AppBar/AppBar.tsx`: `ThemeModeMenu` is replaced by `<AccountMenu variant="compact" testID="appbar-account-menu" />`.
- `src/navigations/PortalNavigator/NavSheet/NavSheet.tsx`: `SettingsLink` and `OfficerFooter` are removed and the doc comment is updated.
- `src/navigations/PortalNavigator/PortalNavigator.tsx`: `SettingsLink` and `OfficerFooter` are removed from the sidebar (only the ScrollView remains, with `paddingBottom: insets.bottom` kept). The doc comment is updated.
- Tests:
  - `src/navigations/__tests__/portal-wide.test.tsx`
  - `src/navigations/__tests__/theme-setting.test.tsx`
  - `src/navigations/__tests__/topbar-narrow.test.tsx`
  - `src/navigations/__tests__/auth-guard.test.tsx`
  - `src/navigations/__tests__/role-routing.test.tsx`

Deleted
- `src/navigations/PortalNavigator/OfficerFooter/` (`index.ts`, `styles.ts`, `OfficerFooter.tsx`)
- `src/navigations/PortalNavigator/SettingsLink/` (`index.ts`, `styles.ts`, `SettingsLink.tsx`)

Not touched:
- `src/services/auth.firebase.ts` and its test: the uncommitted role-refresh fix is intact (`getIdTokenResult(true)` is still there).
- `LoginScreen`, `SettingsScreen`, the backend and `citypass/`.

## Commands run (in `citypass-portal/`)

| Command | Result |
| --- | --- |
| `npx jest` (baseline, before changes) | 59 suites, 561 tests passed |
| `npx jest` (final) | **62 suites, 605 tests passed**, 0 failed. The "worker failed to exit gracefully" warning also appears at baseline. |
| `npx tsc --noEmit` | exit 0, no errors |
| `npx expo lint` | exit 0, no warnings |
| `npx expo export -p web --output-dir <scratchpad>/web-export` | succeeded. The output went to a temp dir so no `dist/` is left in the repo. |
| `grep -rn "OfficerFooter\|SettingsLink" src packages` | no matches |
| `grep -rn "topbar-theme-toggle\|appbar-theme-toggle" src` | no matches |
| `grep -rn "ThemeModeMenu" src/navigations` | no matches |
| hex/rgb grep over the new and changed component files | no matches |
| `curl` against the running dev server (:8092): `/status` and the web entry bundle | `packager-status:running`; bundle HTTP 200. The server was not restarted. |

## Deviations from the plan

1. **The backdrop is a responder `View`, not a `Pressable`** (`Popover`). In react-native-web 0.21.4, `Pressable` always sets a `tabIndex` (0 or -1). A `tabIndex=-1` element can still be focused programmatically, and the Modal focus trap's `focusFirstDescendant`/`focusLastDescendant` call `element.focus()`, so the trap would land on the backdrop. `focusable={false}` alone is therefore not enough. The backdrop is now a plain `View` with `onStartShouldSetResponder` / `onResponderRelease`. It has no tabIndex, and RN-web's View supports the responder system. It is also rendered **after** the panel (the panel has `zIndex: 1`), so focus goes first to "Settings" on open, and Shift+Tab wrapping never reaches the backdrop. The backdrop has testID `<testID>-backdrop` for tests. The login `ThemeModeMenu` also benefits: before this change its backdrop received focus first.
2. **Arrow-key logic is in a pure helper, `src/utils/menu-keys.ts`**, with unit tests. It was not in the plan's file list. `AccountMenu` calls it from the panel's `onKeyDown`, and only on web.
3. **Route-change close** uses React's "adjust state while rendering" pattern (it stores the last pathname and closes the menu when it changes) instead of a `useEffect` on `pathname`. The result is the same, with no extra render pass and no lint warning.
4. **"Signing out…" pending state.** R5 says to close the menu before awaiting `signOut()`. The item is therefore not visible while the sign-out is pending unless the user reopens the menu. If they do, the item reads "Signing out…" and is disabled (tested). The two requirements conflict a little, and closing first (R5) takes priority.
5. **Panel `role`.** The panel has `role="menu"` and `accessibilityLabel="Account"`, but it is not `accessible` (on native, that would merge the items into one element). Tests therefore check the `role` prop through `getByTestId('account-menu')` instead of `getByRole('menu')`. `Popover` sets `aria-modal` only for `role="dialog"` (ThemeModeMenu), not for menus.
6. **Tests do not use the old toggle testIDs.** To keep the `topbar-theme-toggle` / `appbar-theme-toggle` grep clean (AM14, step 7), the absence checks in tests use `queryByRole('button', { name: /^Display mode: / })` instead.
7. `aria-expanded` cannot be checked as a prop in native Jest (the host turns it into `accessibilityState`). Tests use `toBeExpanded()` / `toBeCollapsed()`, which read both.
8. **The account-menu header** is one accessible element labelled "`<name>, <email>, <role>`", so the full email is announced even where native truncates it (R2). On web the email uses `overflowWrap: 'anywhere'`; RN-web's `createReactDOMStyle` passes unknown keys through. On native the email uses `numberOfLines={2}` with `ellipsizeMode="middle"`.
9. The top-bar trigger also uses the `surfaceContainerHigh` highlight **while the menu is open**, not only on press or hover. This shows which control owns the open menu.

## Test coverage added or updated

- `account-menu.test.tsx` (27 tests) covers:
  - the trigger name and content at 1440, 375 and 320 px;
  - expanded/collapsed state;
  - menu content and order;
  - the role label for officer, Super Admin, Street Sweepers and Admin;
  - Settings from `/vendors`, `/vendors/CEB-VND-2026-0001`, `/accounts` (admin) and `/home` (street sweeper) at 1440 and 375 px, plus Settings as the current page on `/settings`;
  - closing on backdrop press, `requestClose` and a route change (and staying closed when coming back);
  - Sign out at 1440 and 375 px, and the pending "Signing out…" state;
  - no footer in the sidebar or nav sheet;
  - no Display mode button in the shell.
- `Popover.test.tsx` (8 tests) covers:
  - hidden when not visible;
  - role and label;
  - backdrop press and Modal `requestClose`;
  - the 320 px clamp;
  - `popoverPosition` math.
- `roles.test.ts` adds `accountRoleLabel` (5 tests). `menu-keys.test.ts` has 4 tests.
- The updated tests are the ones listed in the plan's "Update existing" section. The theme-setting TS3/TS5 login assertions are unchanged apart from signing out via the account menu (AM17).

## Browser QA checklist (http://localhost:8092)

Sign in as an officer (desk), a Super Admin, an Admin-only user and a Street Sweepers user. Check Light and Dark (switch on `/settings`).

Widths: 1440, 1024, 375, 320. Pages: `/vendors`, `/vendors/<id>`, `/accounts` (admin), `/home` (street sweeper), `/settings`.

- [ ] AM1. At 1440 and 1024 px the top bar's right end shows the avatar initials, name, role label and chevron. The accessible name is "Account menu for <name>". There is no sun/moon button.
- [ ] AM1/R1. On `/vendors` at 1024 and 1440 px, Import Google XLS, Export Print Batch and the account button fit or wrap, the account button stays at the right, and a long name truncates with an ellipsis.
- [ ] AM2. At 375 and 320 px the app bar shows the menu button, the brand and an avatar-only account button (at least 44×44) at the right. There is no Display mode button.
- [ ] AM3. The account button appears on every page listed above, at both 1440 and 375 px.
- [ ] AM4. Opening the menu shows the panel under the button, right-aligned. DevTools shows `aria-expanded="true"` and `aria-haspopup="menu"` on the trigger, and `"false"` after closing.
- [ ] AM5. The panel shows the avatar, full name, email and role label, a divider, then "Settings" and "Sign out". DevTools shows `role="menu"` on the panel and `role="menuitem"` on the items.
- [ ] AM6. The role label is "Test Desk"-style for an officer, "Super Admin" for a Super Admin, and "Street Sweepers" / "Admin" for other roles.
- [ ] AM7. Settings navigates to `/settings` and closes the menu. The breadcrumb reads "… / Settings" and the System/Light/Dark radios are shown. On `/settings` the item has `aria-current="page"` and choosing it only closes the menu.
- [ ] AM8. Sign out closes the menu and lands on `/login` with no confirmation. Browser Back does not return to the portal.
- [ ] AM9. Escape closes the menu and focus returns to the account button (visible focus ring).
- [ ] AM10. A click anywhere outside the panel closes it, without navigating or signing out.
- [ ] AM11. Tab to the trigger and press Enter: focus lands on "Settings". ArrowDown and ArrowUp move between the items, and Home and End go to the first and last item. Tab and Shift+Tab stay inside the menu and never land on an invisible element. Enter and Space activate the focused item. The trigger and items show a visible focus ring.
- [ ] AM12. The sidebar (at 1024 px and up) shows only the brand and the module and workflow navigation. There is no Settings, profile or Sign out.
- [ ] AM13. The nav sheet ("Open navigation menu") shows only the brand, close button and navigation. Its close behavior is unchanged.
- [ ] AM14. Choosing Dark on `/settings` immediately re-themes the sidebar, top bar, account trigger and open menu. `localStorage` / secure store `citypass.theme-preference` = `dark`.
- [ ] AM15. The trigger and menu are legible in both Light and Dark. Take screenshots of each.
- [ ] AM16. `document.documentElement.scrollWidth <= window.innerWidth` with the menu closed and open:
  - at 320 and 375 px on `/vendors` and `/settings`;
  - at 1440 px on `/vendors`, `/vendors/<id>` and `/accounts`.

  The open panel keeps at least 8 px from both viewport edges. A long email wraps inside the panel without widening it (check with a long test email if one is available).
- [ ] AM17. `/login` still has its Display mode control (`login-theme-toggle`). It opens, focus lands on its Close button (not an invisible backdrop), and Escape and outside click close it.
- [ ] Resize across 1024 px with the menu open: the menu disappears cleanly, with no stuck transparent overlay blocking clicks.

## Amendment A: User Accounts in the account menu (AM19–AM22)

### Changes
- `src/navigations/PortalNavigator/AccountMenu/AccountMenu.tsx`: adds a "User Accounts" `menuitem` (`manage-accounts` icon) between the profile header and Settings.
  - It is shown only to account managers, using `hasRole(session.roles, 'admin')`. That is the same rule as the `/accounts` route guard in `RootNavigator` and `landingPath`. Super Admins (expanded roles) and scoped Admins get it. A bare `{ superAdmin }` session does not, which matches the guard.
  - It navigates to `/accounts` and closes the menu. On `/accounts` it is current (`accessibilityState.selected` plus `aria-current="page"` on web, the same pattern as Settings), and choosing it only closes the menu.
  - Item refs are now `[User Accounts, Settings, Sign out]`. The key handler skips unmounted refs, so ArrowUp/ArrowDown/Home/End and the focus order include the new item when it is shown (AM22). The first focusable item on open is "User Accounts" for account managers and "Settings" for everyone else.
  - `ACCOUNTS_PATH` moves here from `SidebarNav` and is exported from `AccountMenu/index.ts`.
- `src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx`: removes the Administration section (heading and User Accounts item), along with the now-unused `ACCOUNTS_PATH`, `isAdmin` and `isAccounts`. The nav sheet renders `SidebarNav`, so the change applies to both the wide sidebar and the narrow nav sheet (A2). Nothing else in the sidebar changes.
- The `/accounts` route, its guard and the admin landing redirect are unchanged (A3).

### Tests
- `src/navigations/__tests__/account-menu.test.tsx` now has 47 tests, up from 27:
  - AM19: Super Admin, Admin, Admin of street sweepers and Vendor Management Admin get the items `User Accounts, Settings, Sign out` in that order.
  - AM19: User Accounts reaches `/accounts` from `/vendors`, `/vendors/<id>` and `/settings`, at 1440 and 375 px, and the menu closes.
  - AM19: on `/accounts` the item is current and only closes the menu.
  - AM20: officer, inspector, street sweeper, CCTO and bare `{ superAdmin }` have no User Accounts item.
  - AM21: no "Administration" heading or User Accounts link in the 1440 px sidebar or the 375 px nav sheet, for Super Admin, Admin and Vendor Management Admin.
- `src/navigations/__tests__/role-routing.test.tsx`: every sidebar `link 'User Accounts'` assertion now goes through the account menu `menuitem 'User Accounts'`. Each admin case also checks that the sidebar has no Administration section.
- `src/utils/__tests__/menu-keys.test.ts`: adds a three-item cycling case (AM22).

### Commands (rerun after Amendment A, in `citypass-portal/`)

| Command | Result |
| --- | --- |
| `npx jest` (full suite) | **62 suites, 626 tests passed**, 0 failed |
| `npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0 |
| `grep -rn "ACCOUNTS_PATH\|Administration" src/navigations` (excluding tests) | only `AccountMenu` |
| Dev server web entry bundle (:8092) | HTTP 200 (server not restarted) |

The role-refresh fix in `src/services/auth.firebase.ts` is still intact. Nothing was committed or deployed.

### Deviations
None beyond those listed above. The User Accounts item uses the existing `admin` role rule; there is no new "account manager" helper.

### Browser QA additions
- [ ] AM19. As a Super Admin and as a scoped Admin, the menu shows the header, then User Accounts, Settings and Sign out. User Accounts opens `/accounts` and closes the menu. On `/accounts` the item has `aria-current="page"`.
- [ ] AM20. As an officer-only or inspector-only user, the menu has only Settings and Sign out.
- [ ] AM21. No "Administration" section in the sidebar at 1024/1440 px or in the nav sheet at 375/320 px, for any role.
- [ ] AM22. For an admin, focus lands on "User Accounts" when the menu opens. ArrowDown goes User Accounts → Settings → Sign out → User Accounts. Home and End go to the first and last item, and Tab stays inside the menu.
- [ ] AM16 recheck: an admin at 320 px with the menu open (now three items) has no overflow, and the panel stays inside the viewport.
