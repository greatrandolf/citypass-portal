# Feature plan: account-menu

## Request
Move the account controls out of the sidebar footer and into a top-right **account menu**. The sidebar footer currently has the "Settings" item, the profile block (initials avatar, name, role) and "Sign out". The new menu goes at the top right of every signed-in portal page. Remove the top-bar / app-bar **Display mode** quick toggle (`ThemeModeMenu`), because the Settings screen already offers System / Light / Dark.

From the user's annotated screenshot: the sidebar footer (Settings, the "RD / Randolf Dini-ay / Super Admin" profile block, Sign out) is circled, and so is the sun icon at the top right. An arrow goes from the sidebar footer to the top right. The user wrote: "Please update and replace the menu settings, profile details, logout and the top right based on the screenshot. Remove the dropdown for theme-mode since settings already have that user interface."

## Open questions
- **OQ1. The login screen's Display mode control.** `ThemeModeMenu` is also used on the signed-out login screen (`src/screens/shared/Login/LoginScreen.tsx`, `testID="login-theme-toggle"`). It is covered by theme-setting TS3/TS5 (`theme-setting.test.tsx`: "survives sign-out and relaunch, and the login control uses it", "a stored Dark preference applies to the login screen"). Signed-out users cannot open `/settings`, so the user's reason ("settings already have that user interface") does not apply there. **This plan's default:** remove the control from the signed-in portal shell only (TopBar and AppBar), and keep `ThemeModeMenu` and its login tests. The orchestrator's brief says to delete `ThemeModeMenu` entirely. If the user confirms the login control should go too, apply the "OQ1 = remove everywhere" variant in step 9. That variant also removes TS5's login half and turns AM17 into an absence check.
- **OQ2. Wide-screen trigger content.** This plan shows the avatar, name, role label and a chevron at ≥ 1024 px (when the sidebar is shown), and the avatar only below 1024 px. Confirm that 1024 px is the right switch point. The screenshot shows only the desktop.
- **OQ3. No sign-out confirmation.** The existing sign-out has no confirmation (`OfficerFooter.handleSignOut` calls `signOut()` directly). The plan keeps it that way. Say so if the user wants one.

## Architecture notes
- **All signed-in layouts share one shell.** `src/app/(vendors)/_layout.tsx`, `(accounts)/_layout.tsx`, `(home)/_layout.tsx` and `(settings)/_layout.tsx` all default-export `PortalNavigator`. `/vendors/[id]` is inside `(vendors)`. One change in `src/navigations/PortalNavigator/` therefore covers vendors, vendor detail, accounts, home and settings. `/login` and `/activate` are outside the shell and do not change.
- **Today:**
  - **Wide (`hasSidebar`, ≥ 1024 px):** the sidebar is `ScrollView(SidebarNav)` + `SettingsLink` + `OfficerFooter`. `TopBar` renders the actions row when `showActions || hasSidebar`. The last item in that row is `<ThemeModeMenu testID="topbar-theme-toggle" />`.
  - **Narrow (< 1024 px):** `AppBar` shows the menu button, brand and `<ThemeModeMenu testID="appbar-theme-toggle" />`. `NavSheet` (a Modal) renders `SidebarNav` + `SettingsLink onNavigate={onClose}` + `OfficerFooter onSignedOut={onClose}`.
- **Reuses:**
  - `InitialsAvatar` (`@packages/ui/InitialsAvatar`, `shape="circle"`; it exposes `initialsOf`).
  - `Icon` (`settings`, `logout`, `expand-more`, `close` all exist in `packages/ui/src/Icon/icons.ts`).
  - `useAuth()` (`session.officer.{name,email,desk}`, `session.roles`, `signOut`).
  - `hasRole`, `roleSummary`, `ROLE_LABELS` from `src/utils/roles.ts`.
  - `ariaCurrentPage` (`PortalNavigator/a11y.ts`).
  - `useBreakpoint().hasSidebar`.
  - The theme tokens `Typography`, `Spacing`, `Radius`, `Shadows`, `MinTouchTarget` from `src/constants/theme.ts`.
- **The dropdown mechanism is reused from `ThemeModeMenu`:**
  - a transparent RN `Modal` with a full-screen backdrop `Pressable` (outside click closes);
  - a panel positioned absolutely from `measureInWindow` on the trigger, clamped to the viewport, with `FALLBACK_ANCHOR` in tests;
  - `aria-expanded` / `accessibilityState.expanded` on the trigger.

  I checked the installed react-native-web 0.21.4 Modal source (`node_modules/react-native-web/dist/exports/Modal/ModalContent.js`, `ModalFocusTrap.js`). It closes on Escape (a document `keyup` listener calls `onRequestClose`), traps Tab focus inside the modal, focuses the first focusable descendant on open, and returns focus to the previously focused element (the trigger) on close. `packages/ui/src/Dialog` already relies on the same behavior. `packages/ui` has **no** Menu or Popover component today.
- **New:**
  - `packages/ui/src/Popover/{index.ts, styles.ts, Popover.tsx}`: the anchored, non-modal-looking dropdown shell, extracted from `ThemeModeMenu`. It has a transparent backdrop (no scrim), and it is measured, clamped and dismissable. It has two users: `AccountMenu` and `ThemeModeMenu` (on login, per OQ1 default). That is why it goes into `packages/ui`, per the `ui-design-system` skill.
    - Props: `visible`, `onRequestClose`, `anchorRef`, `width`, `accessibilityLabel`, `children`, `testID`.
  - `src/navigations/PortalNavigator/AccountMenu/{index.ts, styles.ts, AccountMenu.tsx}`: the trigger button and the menu content. It lives with the navigator because only the portal shell uses it.
  - `accountRoleLabel(roles, desk)` in `src/utils/roles.ts`: the label logic now inline in `OfficerFooter`, unchanged:
    - desk for a non-Super-Admin officer with a real desk (not `'—'`);
    - otherwise `roleSummary(roles)`, which gives "Super Admin" for Super Admins.
  - `SETTINGS_PATH` moves from `SettingsLink` into `AccountMenu` (export it from `AccountMenu/index.ts`).
- **Removed:**
  - `src/navigations/PortalNavigator/OfficerFooter/` (whole folder)
  - `src/navigations/PortalNavigator/SettingsLink/` (whole folder)
  - the `ThemeModeMenu` usages in `TopBar` and `AppBar`

### Account menu spec
- **Trigger** (`Pressable`, `accessibilityRole="button"`):
  - `testID`: `topbar-account-menu` (wide) or `appbar-account-menu` (narrow).
  - Accessible name: `Account menu for <name>` (fallback `Account menu` when the name is empty).
  - `accessibilityHint="Profile, settings and sign out"`.
  - `aria-haspopup="menu"` (web) and `aria-expanded` / `accessibilityState.expanded`.
  - At least 44×44.
  - **Wide:** a 32 px circle avatar, then a column with the name (`Typography.labelMd`, `onSurface`, `numberOfLines={1}`) and the role label (`Typography.labelSm`, `onSurfaceVariant`, `numberOfLines={1}`), then an `expand-more` icon. The text column has a `maxWidth` of about 200 px and can shrink, so a long name truncates instead of widening the top bar.
  - **Narrow:** a 36 px circle avatar only.
  - Pressed or hovered state: `surfaceContainerHigh` background, `Radius.md`.
- **Panel** (`Popover`, width `min(288, windowWidth − 2·Spacing.sm)`, anchored under the trigger and right-aligned to it):
  - It has `testID="account-menu"`, `role="menu"` and `accessibilityLabel="Account"`.
  - **Header** (not focusable, `testID="account-menu-profile"`): a 44 px circle avatar, the full name (`titleMd`), the email (`bodyMd`, `onSurfaceVariant`) and the role label (`labelSm`, the same text as the trigger). Name and email wrap and are never clipped. A long email with no break points must not widen the panel (see Risks).
  - A divider (`outlineVariant`).
  - **"Settings"** item (`accessibilityRole="menuitem"`, `settings` icon):
    - closes the menu, then `router.navigate('/settings')` unless the user is already on `/settings`;
    - carries `ariaCurrentPage(true)` / `accessibilityState.selected` when on `/settings`.
  - **"Sign out"** item (`accessibilityRole="menuitem"`, `logout` icon):
    - closes the menu, then `await signOut()`; the route guard redirects to `/login`;
    - shows "Signing out…" and is disabled while the call is pending (as `OfficerFooter` does today with its loading button);
    - has no confirmation (OQ3).
  - Every item is at least 44 px tall. Item text is `labelLg` in `onSurface` and icons are `onSurfaceVariant`. Pressed and hovered items use `surfaceContainer`. The panel uses `surfaceContainerLowest`, a 1 px `outlineVariant` border, `Radius.lg` and `Shadows.card`. There are no hex literals.
- **Close behavior:** Escape (RN-web Modal), backdrop or outside click, Android back (`onRequestClose`), choosing an item, and a route change. The trigger gets focus back after closing (the RN-web focus trap restores it).
- **Keyboard:**
  - Tab and Shift+Tab cycle within the open menu (focus trap).
  - On open, focus goes to the first menu item ("Settings"). The backdrop must be `focusable={false}` / `tabIndex={-1}` so the trap skips it.
  - On web, ArrowDown and ArrowUp move between the menu items, and Home and End go to the first and last item. Use `onKeyDown` on the panel `View`, which RN-web forwards, and refs to the items' DOM nodes. This is the WAI-ARIA menu-button pattern.
  - Enter and Space activate the focused item (RN-web Pressable default).

## Affected areas
- Screens: none of the route screens change. `SettingsScreen` (`src/screens/shared/Settings/SettingsScreen.tsx`) keeps the display-mode radio group as the only in-portal theme control. `LoginScreen` is unchanged under the OQ1 default.
- Components:
  - New `packages/ui/src/Popover/`.
  - New `PortalNavigator/AccountMenu/`.
  - Changed: `TopBar`, `AppBar`, `NavSheet`, `PortalNavigator`, and `ThemeModeMenu` (refactored onto `Popover`, no visible change).
  - Deleted: `OfficerFooter`, `SettingsLink`.
- Hooks / services / types: `src/utils/roles.ts` gains `accountRoleLabel`. No service or type changes; `Officer.email` already exists.
- Navigation: there is no longer a sidebar or nav-sheet "Settings" link. Settings is reached from the account menu at every width, and `sectionFor('/settings')` still sets the breadcrumb. No routes are added or removed.
- APIs: none. There is no backend (`citypass-backend/`) change.

## Dependencies and risks
- **Packages:** none.
- **Native / dev build needed:** no. Only RN core `Modal`/`Pressable`, `expo-router` (`router`, `usePathname`, already in use) and existing UI primitives are used. AGENTS.md asks for a check against the versioned Expo docs (`https://docs.expo.dev/versions/v58.0.0/`). The planner environment had no web access, so the plan uses only Expo Router APIs that already work in this codebase (`router.navigate`, `usePathname`). The Modal keyboard and focus behavior was checked against the installed react-native-web source instead. The developer should confirm the `expo-router` v58 `router.navigate` docs if they change the call.
- **Risks:**
  - **R1. Top bar width at 1024–1440 px on `/vendors`.** The bar now holds Import Google XLS, Export Print Batch and the wide account trigger (about 260 px), where the theme toggle took 44 px. The `TopBar` root and actions row already `flexWrap`, so overflow becomes wrapping. Cap the trigger text column's width and let it shrink. QA checks 1024 and 1440 for no horizontal scroll, and that the account trigger stays right-aligned.
  - **R2. Long email or name in the panel.** RN `Text` wraps at spaces, but an email is one unbroken token. On web, apply `overflowWrap: 'anywhere'` (or `wordBreak: 'break-word'`) through `Platform.select` / a web-only style for the email text. RN-web passes these style keys through; verify this in the browser. Native falls back to `numberOfLines={2}` with `ellipsizeMode="middle"`, and the full email goes in the header's accessibility label.
  - **R3. Focus trap and backdrop.** The RN-web focus trap focuses the *first* focusable descendant. In `ThemeModeMenu` the backdrop `Pressable` comes first and can receive focus. Mark the backdrop non-focusable in `Popover`, or render it after the panel, so focus lands on "Settings".
  - **R4. Losing the in-shell theme quick toggle.** This is intentional (user request). Theme changes in the portal now go only through `/settings`. TS2/TS5 tests that used the quick toggle must be rewritten, not just deleted, so re-theming and persistence stay covered (see Tests).
  - **R5. Signing out while the menu is open.** Close the menu before awaiting `signOut()`. Otherwise the Modal can stay mounted while the shell unmounts, which leaves a React warning or a stuck overlay. The same applies to the route-change close: add an effect on `pathname` that sets `open=false`.
  - **R6. Shell-level menu state.** Wide and narrow render different hosts (TopBar or AppBar). The trigger lives inside one host at a time, so the open state is local to `AccountMenu`. A resize across 1024 px while the menu is open unmounts it, which is acceptable. Do not hoist state.
  - **R7. Test churn.** Five existing navigator test files assert the footer, the sidebar Settings link or the theme toggles (listed below). Update them in the same commits that change the behavior, so `npm test` stays green at every step.
  - **R8. Platform.** The portal is tested on web only for now (per project memory). Native still compiles and works: `Modal` + `measureInWindow` already work for `ThemeModeMenu`. Arrow-key handling is web-only and a no-op on native.

## Implementation steps
1. **`accountRoleLabel` helper.**
   - Add `accountRoleLabel(roles: readonly AccountRole[], desk: string | undefined): string` to `src/utils/roles.ts`, with exactly today's `OfficerFooter` rule.
   - Use it in `OfficerFooter` (temporarily) so there is no behavior change.
   - Unit tests in `src/utils/__tests__/roles.test.ts`:
     - officer with desk → desk;
     - officer with `'—'` → "Officer";
     - Super Admin with a desk → "Super Admin";
     - Street Sweepers → "Street Sweepers";
     - Admin + Officer with a desk → the desk.
2. **`Popover` primitive.**
   - Create `packages/ui/src/Popover/` by extracting the anchored-Modal pattern from `ThemeModeMenu`:
     - measure via `anchorRef.current?.measureInWindow`, with a fallback anchor when the measurement is not finite;
     - right-align to the trigger and clamp so `left ≥ Spacing.sm` and `right ≥ Spacing.sm` for the given `width` (also clamped to `windowWidth − 2·Spacing.sm`);
     - transparent backdrop that closes on press and is non-focusable and hidden from accessibility;
     - `onRequestClose` for Escape and Android back;
     - forward `role`, `accessibilityLabel`, `testID` and an optional `onKeyDown` to the panel.
   - Tokens only.
   - Add `packages/ui/src/__tests__/Popover.test.tsx`: hidden when not visible; backdrop press calls `onRequestClose`; `onRequestClose` is wired to the Modal; the panel width is clamped at 320 px.
3. **Refactor `ThemeModeMenu` onto `Popover`** (OQ1 default; it stays for login). Keep the same testIDs (`theme-mode-menu`), labels and behavior. The existing login assertions in `theme-setting.test.tsx` must pass unchanged.
4. **`AccountMenu` component.**
   - Create `src/navigations/PortalNavigator/AccountMenu/` following the spec above. It takes a `variant: 'full' | 'compact'` prop (default `'compact'`) and a `testID`.
   - Inputs: `useAuth`, `usePathname`, `router`, `accountRoleLabel`.
   - Behavior:
     - close on pathname change;
     - close before sign-out;
     - "Signing out…" pending state;
     - `aria-current` on Settings when on `/settings`;
     - web arrow, Home and End key handling.
   - Export `AccountMenu` and `SETTINGS_PATH` from `index.ts`.
5. **Wide layout: put the account menu in the TopBar and strip the sidebar footer.**
   - In `TopBar`, replace `<ThemeModeMenu testID="topbar-theme-toggle" />` with `<AccountMenu variant="full" testID="topbar-account-menu" />` (only when `hasSidebar`), and drop the `ThemeModeMenu` import.
   - Update the comment: "Below the sidebar breakpoint the account menu lives in the app bar instead."
   - Check the trigger's width constraints for R1.
   - In `PortalNavigator`, remove `<SettingsLink />` and `<OfficerFooter />` from the sidebar. The sidebar becomes the `ScrollView` only, still with `paddingBottom: insets.bottom`.
   - Update `portal-wide.test.tsx` (AC12) and the wide tests in `theme-setting.test.tsx` and `role-routing.test.tsx` in the same commit.
6. **Narrow layout: put the account menu in the AppBar and strip the nav sheet footer.**
   - In `AppBar`, replace `<ThemeModeMenu testID="appbar-theme-toggle" />` with `<AccountMenu variant="compact" testID="appbar-account-menu" />`.
   - In `NavSheet`, remove `<SettingsLink …/>` and `<OfficerFooter …/>` and update its doc comment ("the same nav as the sidebar").
   - Update `topbar-narrow.test.tsx`, `auth-guard.test.tsx` (the sign-out and nav-sheet tests) and the narrow test in `theme-setting.test.tsx`.
7. **Delete leftovers.**
   - Delete `src/navigations/PortalNavigator/OfficerFooter/` and `src/navigations/PortalNavigator/SettingsLink/`.
   - Grep shows no other importers of `OfficerFooter`, `SettingsLink` or `SETTINGS_PATH`, and no remaining `topbar-theme-toggle` / `appbar-theme-toggle` strings in `src/`.
   - Leave `docs/features/*` history alone.
8. **New integration tests.** Add `src/navigations/__tests__/account-menu.test.tsx` covering AM1–AM16 (see Tests).
9. **OQ1 variant.** Skip this whole step under the OQ1 default. Do it only if the user confirms removing the login control too.
   - Delete `src/components/ThemeModeMenu/`.
   - Remove the control and the `displayControl` wrapper and its extra top padding from `LoginScreen` and its `styles.ts`.
   - Keep `src/constants/theme-modes.ts`: `SettingsScreen` still uses it.
   - Rewrite the login parts of `theme-setting.test.tsx` to assert that the stored preference still themes `/login` (gold-rule color) without a control.
   - `Popover` stays in `packages/ui`, with `AccountMenu` as its only user.
10. **Verification.** From `citypass-portal/`, run `npm test`, `npx tsc --noEmit`, `npx expo lint` and `npx expo export -p web` (the web build), plus the browser QA checklist below.

## Tests

### Update existing
- `src/navigations/__tests__/portal-wide.test.tsx`, "shows the sidebar with modules, workflows and officer footer (AC12)":
  - rename it, drop the footer assertions, and assert that the sidebar has no `Sign out` button and no `Settings` link;
  - assert that the `topbar-account-menu` trigger has the name "Account menu for Test Officer" and shows "Test Officer" / "Test Desk";
  - open the trigger and assert that the menu shows the email `officer@example.test` and the `Sign out` menu item.
- `src/navigations/__tests__/theme-setting.test.tsx`:
  - **TS1/TS4 "sidebar Settings item":** open the account menu, press menuitem "Settings", and assert that `/settings` is reached. Reopen and assert that Settings is selected / `aria-current`. Assert the breadcrumb `… / Settings`.
  - **TS2/TS5 "top-bar quick toggle":** rewrite as "Settings radios re-theme the portal and persist". Choose Dark on `/settings`, then assert the `appearance-card` background, the stored `'dark'`, and that no button matches `/^Display mode: /` in the portal shell (wide).
  - **"survives sign-out…":** sign out via the account menu (open the trigger, then press menuitem "Sign out") instead of `button 'Sign out'`. Keep the login control assertions (OQ1 default).
  - **"on narrow widths…":** assert that `appbar-account-menu` exists and that neither `appbar-theme-toggle` nor `topbar-theme-toggle` exists. Reach Settings through the app-bar account menu. Open the nav sheet and assert that it has **no** `Settings` link and no `Sign out`.
- `src/navigations/__tests__/topbar-narrow.test.tsx`: "keeps the theme quick toggle reachable in the app bar" becomes "keeps the account menu reachable in the app bar at 320 px" (`appbar-account-menu`, no `appbar-theme-toggle`).
- `src/navigations/__tests__/auth-guard.test.tsx`:
  - "sign out from the nav sheet…" becomes "sign out from the account menu…": open `appbar-account-menu`, assert "Test Officer", "Test Desk" and the email, press menuitem "Sign out", then assert `/login`, a cleared session and no portal in history.
  - The nav-sheet close test is unchanged.
- `src/navigations/__tests__/role-routing.test.tsx`:
  - "limited roles show their roles in the footer…": assert "Street Sweepers" on the account trigger or in the menu, and no "Market Admin Desk".
  - The Super Admin test asserts that the trigger shows "Super Admin".
- `src/utils/__tests__/roles.test.ts`: `accountRoleLabel` cases (step 1).

### Add
- `packages/ui/src/__tests__/Popover.test.tsx` (step 2).
- `src/navigations/__tests__/account-menu.test.tsx`, an integration test with `renderRouter(appRoutes())` and the `useBreakpoint` mock at 1440, 375 and 320. It covers AM1–AM16:
  - trigger name and `expanded` state;
  - menu content per role (officer desk, Super Admin, Street Sweepers, Admin);
  - Settings navigation from `/vendors`, `/vendors/CEB-VND-2026-0001`, `/accounts` (admin), `/home` (street sweeper) and `/settings`;
  - the menu closes on backdrop press, on `onRequestClose` (the Escape/back path; fire `requestClose` on the Modal), after Settings and after Sign out;
  - Sign out → `/login`;
  - no `Display mode:` button anywhere in the shell at 1440 or 375;
  - no footer in the sidebar or nav sheet.
- Escape, Tab focus and arrow keys are web DOM behaviors. Jest covers the `onRequestClose` wiring. The real keyboard behavior is checked in browser QA (AM9–AM11).

## Acceptance criteria
- **AM1.** At 1440 px and 1024 px, given a signed-in officer on `/vendors`, the top bar's right end shows an account button with the avatar initials, the full name, the role label (desk or roles, per AM6) and a chevron. Its accessible name is "Account menu for <name>". No sun/moon "Display mode" button is present.
- **AM2.** At 375 px and 320 px, given a signed-in user, the app bar shows the menu button, the brand and, at the right, an avatar-only account button with the accessible name "Account menu for <name>", at least 44×44. No "Display mode" button is present (`appbar-theme-toggle` is absent).
- **AM3.** On every signed-in shell page, the account button is present and opens the same menu:
  - `/vendors`, `/vendors/<id>` and `/settings` (officer);
  - `/accounts` (admin);
  - `/home` (role with no modules, e.g. Street Sweepers).

  This holds at both 1440 px and 375 px.
- **AM4.** Given the menu is closed, when the user activates the account button, then a dropdown anchored under the button opens. The button exposes `aria-expanded="true"` (web) / `accessibilityState.expanded=true`, and `false` when the menu is closed.
- **AM5.** The open menu shows a profile header with the avatar initials (e.g. "RD" for "Randolf Dini-ay"), the full name, the account email and the role label. Below it are two menu items in order, "Settings" and "Sign out". The container has `role="menu"` and each item has `role="menuitem"`.
- **AM6.** The role label equals today's footer rule (`accountRoleLabel`):
  - officer with a desk (not Super Admin) → the desk (e.g. "Test Desk");
  - Super Admin → "Super Admin";
  - other roles → `roleSummary` (e.g. "Street Sweepers", "Admin").

  Unit tests cover each case.
- **AM7.** When the user activates "Settings" from any shell page, the menu closes and the app navigates to `/settings`. The breadcrumb reads "Office of the City Market Administrator / Settings" and the Appearance (System / Light / Dark) radio group is shown. On `/settings`, the Settings item is marked current (`aria-current="page"` on web) and activating it only closes the menu.
- **AM8.** When the user activates "Sign out", the menu closes, the session is cleared (`authService` has nothing persisted) and the app lands on `/login`. The portal is not reachable via history. No confirmation dialog appears (matching the current behavior). While sign-out is pending, the item reads "Signing out…" and is disabled.
- **AM9.** On web, pressing Escape while the menu is open closes it, and focus returns to the account button.
- **AM10.** Clicking or tapping anywhere outside the menu panel closes it without navigating or signing out.
- **AM11.** On web, when the menu opens, keyboard focus moves to "Settings". Tab and Shift+Tab stay within the menu. ArrowDown and ArrowUp move between "Settings" and "Sign out", and Enter or Space activates the focused item. Every item and the trigger show a visible focus indicator.
- **AM12.** The sidebar at ≥ 1024 px contains no "Settings" link, no profile block (avatar, name or role) and no "Sign out" button. Only the brand and the module and workflow navigation remain.
- **AM13.** The narrow nav sheet (opened from "Open navigation menu") contains no "Settings" link, no profile block and no "Sign out" button. Its navigation links and close behavior are unchanged (existing AC13 test passes).
- **AM14.** No `ThemeModeMenu` is rendered in the signed-in portal shell at any width. A grep of `src/navigations/` finds no `ThemeModeMenu`, `topbar-theme-toggle` or `appbar-theme-toggle`. The display mode can still be changed on `/settings`, and choosing Dark there immediately re-themes the shell (sidebar, top bar, account trigger and menu) and persists (`citypass.theme-preference` = `dark`).
- **AM15.** The account trigger and the menu use only theme tokens (no new hex or rgb literals outside `src/constants/theme.ts`) and are legible in both Light and Dark. Text uses `onSurface`/`onSurfaceVariant` on `surfaceContainerLowest`/`surfaceContainerLow`. Browser QA screenshots are taken in both modes.
- **AM16.** No horizontal page overflow (`document.documentElement.scrollWidth ≤ window.innerWidth`) with the menu closed and open, at:
  - 320 and 375 px on `/vendors` and `/settings`;
  - 1440 px on `/vendors` (with Import/Export), `/vendors/<id>` and `/accounts`.

  The open panel stays fully inside the viewport, with at least `Spacing.sm` margin on both sides. A long name truncates in the wide trigger. A long name or email wraps inside the panel without widening it.
- **AM17.** (OQ1 default) The login screen keeps its Display mode control (`login-theme-toggle`), and the existing theme-setting TS3/TS5 login tests pass unchanged after the `Popover` refactor.
- **AM18.** `OfficerFooter/` and `SettingsLink/` are deleted. No file imports them. `npm test`, `npx tsc --noEmit` and `npx expo lint` pass, and `npx expo export -p web` succeeds.

## Browser QA checklist (orchestrator)
- Sign in with a fake or emulator officer and a Super Admin. Visit `/vendors`, `/vendors/<id>`, `/accounts`, `/home` and `/settings` at 1440, 1024, 375 and 320 px, in Light and Dark.
- For each page: open the menu by mouse and by keyboard (Tab to the trigger, then Enter). Check the focus position, arrow keys, Escape (focus returns), outside click, Settings and Sign out.
- Check overflow with `scrollWidth` at each width, with the menu open and closed.
- Open the narrow nav sheet and confirm the footer is gone.

## Expected changed files
- `citypass-portal/src/utils/roles.ts`
- `citypass-portal/src/utils/__tests__/roles.test.ts`
- `citypass-portal/packages/ui/src/Popover/index.ts` (new)
- `citypass-portal/packages/ui/src/Popover/styles.ts` (new)
- `citypass-portal/packages/ui/src/Popover/Popover.tsx` (new)
- `citypass-portal/packages/ui/src/__tests__/Popover.test.tsx` (new)
- `citypass-portal/src/components/ThemeModeMenu/ThemeModeMenu.tsx` (refactor onto Popover)
- `citypass-portal/src/components/ThemeModeMenu/styles.ts` (refactor onto Popover)
- `citypass-portal/src/navigations/PortalNavigator/AccountMenu/index.ts` (new)
- `citypass-portal/src/navigations/PortalNavigator/AccountMenu/styles.ts` (new)
- `citypass-portal/src/navigations/PortalNavigator/AccountMenu/AccountMenu.tsx` (new)
- `citypass-portal/src/navigations/PortalNavigator/PortalNavigator.tsx`
- `citypass-portal/src/navigations/PortalNavigator/TopBar/TopBar.tsx`
- `citypass-portal/src/navigations/PortalNavigator/TopBar/styles.ts` (only if R1 needs it)
- `citypass-portal/src/navigations/PortalNavigator/AppBar/AppBar.tsx`
- `citypass-portal/src/navigations/PortalNavigator/NavSheet/NavSheet.tsx`
- `citypass-portal/src/navigations/PortalNavigator/OfficerFooter/` (deleted: `index.ts`, `styles.ts`, `OfficerFooter.tsx`)
- `citypass-portal/src/navigations/PortalNavigator/SettingsLink/` (deleted: `index.ts`, `styles.ts`, `SettingsLink.tsx`)
- `citypass-portal/src/navigations/__tests__/account-menu.test.tsx` (new)
- `citypass-portal/src/navigations/__tests__/portal-wide.test.tsx`
- `citypass-portal/src/navigations/__tests__/theme-setting.test.tsx`
- `citypass-portal/src/navigations/__tests__/topbar-narrow.test.tsx`
- `citypass-portal/src/navigations/__tests__/auth-guard.test.tsx`
- `citypass-portal/src/navigations/__tests__/role-routing.test.tsx`
- Only for the OQ1 = remove-everywhere variant (step 9):
  - `citypass-portal/src/components/ThemeModeMenu/` (deleted)
  - `citypass-portal/src/screens/shared/Login/LoginScreen.tsx`
  - `citypass-portal/src/screens/shared/Login/styles.ts`

Out of scope: the backend (`citypass-backend/`), `SettingsScreen` content, `/activate` (it keeps its own "Sign out" button), and the scanner app (`citypass/`).

---

## Amendment A: User Accounts moves into the account menu (user decision, 2026-11-30)

The user asked: "Please include the administration / user accounts". They chose to **move** it, not duplicate it.

- **A1.** The account menu shows, in order:
  1. the profile header
  2. **User Accounts**: only for account managers (the same rule the portal uses today to show the Administration section and to guard `/accounts`). It navigates to `/accounts` and is marked current on `/accounts`.
  3. Settings
  4. Sign out
- **A2.** Remove the sidebar's **Administration** section (heading plus the User Accounts item) from both the wide sidebar and the narrow nav sheet. Nothing else in the sidebar changes.
- **A3.** The `/accounts` route, its guard and the landing redirect for admin-only users are unchanged.

### New acceptance criteria
- **AM19.** For an account manager (Super Admin, or scoped Admin), the menu has a "User Accounts" `menuitem` between the profile header and Settings. Pressing it navigates to `/accounts` and closes the menu. On `/accounts` it is marked current (`aria-current="page"` or the same pattern Settings uses).
- **AM20.** For a non-admin (for example officer-only or inspector-only), the menu has no User Accounts item.
- **AM21.** Neither the wide sidebar nor the nav sheet renders an "Administration" heading or a User Accounts item, for any role.
- **AM22.** Arrow, Home and End keys and focus order include the new item. Existing AM criteria still hold.
