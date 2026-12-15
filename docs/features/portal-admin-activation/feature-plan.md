# Feature plan: portal-admin-activation

## Request

1. Make account activation work properly for portal users (Admin, Super Admin, Officer). The admin copies an activation link and sends it to the new person. That person opens the link, creates a password, confirms it, and signs in. Inspectors keep the existing QR code + 6-digit PIN activation in the CityPass Verifier.
2. Hide Street Sweepers and CCTO Personnel in the portal: navigation, routes, landing pages, the User Accounts role checklist, and role badges and labels. Hide them behind one switch that can be turned back on. Do not delete the code.

User's words: "Please add activate account feature for citypass-portal. This is a creating password and confirm password for officer like the one will manage the new registration. Like copy link and send to someone else for a new admin or new super admin. We have a working activate account for inspector which is pin and confirm pin. And lastly, please hide/comment out the Street Sweeper and CCTO Personnel. Including the user accounts setting roles."

## What exists today (verified in code)

- `createAccount` and `regenerateActivation` return a single-use token that is valid for 24 hours. `ActivationPanel` shows the same content for every account: Verifier/PIN wording, a 240 px QR code, the link, Copy link, "Valid until", and a single-use banner. The two places that use it are the create path (`AccountFormDialog`) and the regenerate path (`UserAccountsScreen`).
- `/activate#token=…` (`ActivateScreen`) already checks the token and shows the name, email and role badges. It has Password and Confirm password fields that follow `password-policy.ts`, redeems the token with `redeemActivationWeb`, signs the user in, and routes them with `landingPath`. The orchestrator tested this end to end for a Super Admin.
- **Tokens are single use on both channels.** `consumeActivation` (`citypass-backend/functions/src/accounts/store.ts`) marks the token used whether it is redeemed on the web (password) or on mobile (PIN).
- **`redeemActivationMobile` does not check roles.** Any account's token can enrol a phone PIN. If someone scans a portal-only admin's QR code with the Verifier, the token is used up and the admin has no web password. This is the main reason the QR code is dropped for portal-only accounts (decision D1).
- The Verifier (`citypass/`) also supports email + password sign-in, and `SCANNER_ROLES` includes `officer`. An officer who activates on the web can still use the Verifier with their email and password.
- `portalOrigin()` on web returns `window.location.origin` (`src/services/portal-origin.web.ts`). On native it returns `EXPO_PUBLIC_PORTAL_ORIGIN`. `buildActivationUrl(origin, token)` builds `<origin>/activate#token=…`. Neither the portal's activation path nor the backend hardcodes an origin. Only a comment in `lib/activation.ts` mentions the origin.
- The role helpers are in `src/utils/roles.ts`. `CHECKLIST_MODULES` drives `sortRoles` (through `CHECKLIST_ORDER`) and `moduleRolesOf`, which feeds the scope mirror and the "admin needs a module" validation. **If `CHECKLIST_MODULES` is filtered to hide the modules, `sortRoles` will silently drop hidden roles when an account is edited.** It must stay unchanged. See D5.

## Decisions (recommended defaults; not blocking)

- **D1. Activation mode by role.** A new pure helper, `activationModeFor(roles)`, returns:
  - `web` for any account with `superAdmin`. A Super Admin holds every role, including `inspector`, through `expandRoles`, so it would otherwise count as a Verifier account.
  - `verifier` for accounts whose roles include a Verifier role (`inspector`, `streetSweeper`) and no portal role (`officer`, `admin`). `streetSweeper` stays a Verifier role: existing sweepers activate their phones in the Verifier, even though the portal module is hidden.
  - `both` for accounts with a Verifier role and a portal role (for example Inspector + Officer, or Inspector + Admin).
  - `web` for everything else (Admin, Officer, Admin + Officer, `ccto`-only).
- **D2. No QR code in `web` mode.** The QR code would invite the Verifier to scan it. That would use up the token through PIN enrolment (the backend has no role check) and leave the admin without a password. The recipient is also usually remote ("copy link and send to someone"), and a credential QR on screen can be photographed over the admin's shoulder. A phone can still open the link if it is pasted into a chat.
- **D3. `both` mode wording** tells the admin that the link works once, either for a phone PIN or for a web password. To set up the other one, they regenerate the activation.
- **D4. Share button.** Show "Share link" only when the browser supports the Web Share API (`typeof navigator.share === 'function'` and, when `navigator.canShare` exists, `canShare({ url })` is true). If the user cancels (`AbortError`), show nothing. Any other failure shows "Could not share. Copy the link instead." Where sharing is not supported, the button is not rendered. The Web Share API is a browser API, not an Expo API. It needs a secure context (https or localhost) and a user gesture; the button press is that gesture.
- **D5. Hidden roles are kept on save, without notice.** `CHECKLIST_MODULES`, `CHECKLIST_ORDER`, `sortRoles`, `moduleRolesOf`, `expandRoles`, `scopeOf`, `canManage` and `validateAccountForm` keep their current semantics. Only rendering is filtered. One case to be aware of: unticking Super Admin on an account that was loaded as a Super Admin restores every other role, including the hidden `streetSweeper` and `ccto`. This is the current behaviour, and the hidden roles stay on the account without being visible.
- **D6. Direct URLs.** The `(sweepers)` guard becomes `MODULE_ENABLED.streetSweeper && hasRole(…, 'streetSweeper')` with `redirectTo="/"`. `/` is `LandingRedirect`, so the user lands on their own landing page: officer → `/vendors`, admin → `/accounts`, otherwise `/home`. A signed-out user still goes to `/login` through the outer guard. The other guards keep `/home`.
- **D7. Accounts that only have hidden roles.**
  - In User Accounts, the row shows one neutral badge: **"No portal role"**.
  - The account menu shows no role line. `accountRoleLabel` returns `''`, and the menu already skips an empty label.
  - The `/home` screen (`NoModulesScreen`) and the Activate screen show no role badges.
  - Their landing page is `/home`.
- **D8. Scoped Admin whose modules are all hidden** (for example `['streetSweeper', 'admin']`):
  - They land on `/accounts`.
  - "New account" is disabled and shows the existing "You have no modules to assign" hint, because the button now checks only *visible* grantable roles.
  - In the Edit dialog, the checklist shows the new hint "You have no visible modules to assign." when the viewer has no visible module enabled. Saving a name change keeps the roles.
- **D9. The sidebar's "Accreditation Modules" group is not rendered when it has no items.** This happens for a viewer without `officer` once CCTO "Coming soon" is gone.
- **D10. Backend unchanged.** The sweeper callables stay deployed, and they are harmless because nothing in the portal calls them. Recommended follow-up, not in this feature: `redeemActivationMobile` should reject accounts without a Verifier role. That would close the D2 risk on the server.
- **D11. `PortalNavigator.chromeFor`, `TopBar` sweeper actions and the sweeper screens stay unchanged.** They can only be reached through the guarded routes, so they are dead code while the switch is off and come back when it is turned on.

## Open questions (each has a default; implementation does not wait for answers)

1. Should a pure Officer (no Inspector) also get the QR code/PIN option? **Default: no (`web` mode).** The user described the officer as a password user, and officers can sign in to the Verifier with email + password.
2. Should Super Admins get a QR code? **Default: no (`web` mode).**
3. Should the Share button be included? **Default: yes, only where it is supported (D4).**
4. Should the edit dialog say "This account also has hidden roles (kept)"? **Default: no.** Roles are kept without notice (D5), so the modules stay fully hidden.
5. Should unticking Super Admin on a loaded Super Admin drop the hidden roles? **Default: no.** This keeps today's behaviour and the stored role semantics.
6. Domain: the user says `cebu.citypass.ph`, but `README.md` and `scripts/deploy-prod.sh` use `cebucitypass.com`. **Default: no change in this feature.** See the release considerations.
7. Should the server reject mobile redemption for portal-only accounts (D10)? **Default: a separate backend follow-up.**

## Architecture notes

- **Reuses:**
  - `@packages/ui`: `Banner`, `Button`, `QrCode`, `Badge`, `Dialog`, `Checkbox`.
  - `Typography`, `Colors` and `useTheme` from `src/constants/theme.ts` and `src/hooks/use-theme`.
  - `clipboardService` and its Jest fake.
  - `buildActivationUrl` and `formatManilaDateTime`.
  - `NO_MODULES_TO_ASSIGN_TEXT`.
  - The existing fixtures in `jest/fakes/data.ts`: `streetSweeper`, `ccto`, `adminSweeper`, `mixed-test-1`, and `sweeper-test-1` (Charlie Sweeper).
- **New:**
  - `src/constants/modules.ts`: `export const MODULE_ENABLED: Readonly<Record<ModuleRole, boolean>> = { officer: true, inspector: true, streetSweeper: false, ccto: false };`, with a comment explaining how to turn a module back on. Annotate it as `Record<…, boolean>` so TS and lint do not narrow it to a literal `false` (this avoids constant-condition warnings). The file holds data only. The helpers live in `roles.ts` and read `MODULE_ENABLED[role]` when they are called, so tests can `jest.mock('@/constants/modules', …)` to turn modules on.
  - `src/utils/activation-mode.ts`: `ActivationMode`, `VERIFIER_ROLES`, `activationModeFor(roles)` (pure).
  - `src/services/web-share.ts`: `ShareService` with `canShare(url): boolean` and `share({ title, text, url }): Promise<'shared' | 'cancelled' | 'failed'>`. The browser implementation feature-detects `navigator.share` and never throws. It is wired as `shareService` in `src/services/instances.ts`, and a fake is added to `jest/fakes/index.ts` (supported/unsupported toggle, records calls, can fail or cancel next).

## Affected areas

- **Screens:**
  - `UserAccountsScreen`: visible-only `canCreate`, mode-aware regenerate confirm text, and passing `roles`/`email` to the panel.
  - `AccountFormDialog`: passing `roles`/`email` to the panel.
  - `ActivateScreen`: badges filtered through `displayRoles`. No copy change is needed. The existing copy ("Choose a password for the CityPass portal. You will sign in with your email and this password.") is correct for Admin and Super Admin.
  - `NoModulesScreen`: the doc comment only. Its badges are filtered by `displayRoles`.
- **Components:**
  - `ActivationPanel`: three modes and Share.
  - `RoleChecklist`: Street Sweepers/CCTO rows rendered only when enabled, and the "no visible modules" hint.
  - `AccountRow`: the "No portal role" fallback badge.
  - `SidebarNav`: sweeper module, CCTO "Coming soon", sweeper workflows, empty group.
- **Hooks / services / types:**
  - `src/utils/roles.ts`: `isRoleVisible`, `VISIBLE_CHECKLIST_MODULES` (or a function), `displayRoles` filter, `landingPath` guard.
  - `src/utils/account-scope.ts`: `visibleGrantableRoles(scope)`.
  - New `src/utils/activation-mode.ts`, `src/services/web-share.ts`, and the `shareService` instance and fake.
- **Navigation:**
  - `RootNavigator.tsx`: the `(sweepers)` guard and its redirect.
  - `SidebarNav/workflow-group.ts`: the sweeper group only when enabled.
  - `SidebarNav.tsx`.
  - `NavSheet` reuses `SidebarNav`, so it changes with it.
- **APIs:** none changed. `createAccount`, `regenerateActivation`, `checkActivation`, `redeemActivationWeb` and `redeemActivationMobile` are used as they are.

## Dependencies and risks

- **Packages:** none. No `npx expo install`.
- **Native / dev build needed:** no.
- **Expo docs:** this planning session could not fetch web pages. The plan uses only Expo APIs that the portal already uses in the same way: `expo-router` `Stack.Protected` `guard`/`redirectTo`, `Redirect`, `usePathname`, and `expo-clipboard` `setStringAsync`. Before editing `RootNavigator.tsx`, the developer must check `Stack.Protected` against https://docs.expo.dev/versions/v58.0.0/ and the router protected-routes page linked from https://docs.expo.dev/llms.txt, as `AGENTS.md` requires. The Web Share API is documented on MDN (`Navigator.share`, `Navigator.canShare`).
- **Risks:**
  - **Hidden roles silently stripped on save.** This happens if the developer filters `CHECKLIST_MODULES`. Mitigation: D5, plus AC-19 and AC-20 unit and component tests.
  - **Sweeper test coverage lost.** About 70 assertions in `street-sweepers-routing.test.tsx`, the sweeper `*.router.test.tsx` files, `workflow-group.test.ts` and `roles.test.ts` expect the module to be on. Mitigation: those suites run with `jest.mock('@/constants/modules', …)` set to all enabled, so the reversible path stays tested. New tests cover the default (hidden) state.
  - **Web Share differences.** Support varies by browser: Chrome on macOS and Windows, Safari, and mobile browsers have it; Firefox desktop does not. Mitigation: feature detection, and Copy link is always present.
  - **Token used up through the Verifier for portal-only accounts.** D2 reduces this risk; it does not remove it, because someone could type the link into a QR generator. The server-side fix is D10.
  - **Single-use confusion for `both` accounts.** Mitigation: D3 wording.
  - **`Stack.Protected redirectTo="/"`.** `/` is an unprotected `index` route that redirects again (two hops). AC-16 checks the final path for each role. If the docs advise against it, fall back to `/home` and update AC-16 to `/home`.
  - **Offline and slow network.** Not affected. The panel is rendered from the mutation result. Copy and Share are local.
- **Release considerations (no change now):**
  - Activation links use the origin of the browser tab where the admin generated them. Admins must create links from the production domain, or the links point to `web.app` or `localhost`. A link from another origin still works while that origin hosts the portal, because the token is validated by the backend.
  - Moving to `cebu.citypass.ph` (or `cebucitypass.com`; see open question 6) needs that domain in:
    - Firebase Auth authorized domains
    - Storage CORS (`citypass-backend/storage-cors.json`)
    - `scripts/deploy-prod.sh` `CUSTOM_DOMAIN_URL`
    - `EXPO_PUBLIC_VENDOR_LINK_ORIGIN` if vendor links are turned on
    - `EXPO_PUBLIC_PORTAL_ORIGIN` for any native portal build
  - No hardcoded origin was found in the activation code path: `grep` of `src/` and `citypass-backend/functions/src/` for `citypass.ph`, `cebucitypass` and `web.app` (outside tests and docs) finds nothing.

## Implementation steps

1. **Module switch and role helpers.**
   - Add `src/constants/modules.ts`.
   - In `src/utils/roles.ts`, add:
     - `isRoleVisible(role)`: tier roles are always visible; a module role is visible when `MODULE_ENABLED[role]`.
     - `visibleChecklistModules()`: `CHECKLIST_MODULES.filter(isRoleVisible)`.
   - Change `displayRoles` to drop roles that are not visible. A Super Admin still shows `['superAdmin']`. `roleSummary` and `accountRoleLabel` follow from `displayRoles`.
   - Change `landingPath` to check `MODULE_ENABLED.streetSweeper` before `/street-sweepers`.
   - Leave `CHECKLIST_MODULES`, `sortRoles`, `moduleRolesOf`, `expandRoles` and `toggle*` unchanged.
   - Add `visibleGrantableRoles(scope)` to `src/utils/account-scope.ts`.
   - Update `roles.test.ts`: put the existing sweeper expectations in a `describe` with the switch mocked on, and add switch-off tests (AC-17, AC-21 logic).
   - Add `account-scope` tests for `visibleGrantableRoles`.
2. **Navigation hiding.**
   - `RootNavigator.tsx`: the `(sweepers)` guard ANDs `MODULE_ENABLED.streetSweeper`, with `redirectTo="/"` (check the docs first).
   - `workflow-group.ts`: return `sweepers` only when it is enabled.
   - `SidebarNav.tsx`: include `STREET_SWEEPERS_MODULE` only when it is enabled, include the CCTO coming-soon entry only when `MODULE_ENABLED.ccto`, and do not render the modules group when the list is empty.
   - Update `account-menu.test.tsx`, `portal-wide.test.tsx` and `role-routing.test.tsx`. Their sweeper and CCTO expectations either move under the mocked-on switch or are inverted for the default.
   - Mock the switch on in `street-sweepers-routing.test.tsx`, `workflow-group.test.ts`, `polygon-editor-web.router.test.tsx` and `route-map-web.router.test.tsx`.
   - Add `src/navigations/__tests__/hidden-modules.test.tsx` for AC-15, AC-16 and AC-22.
3. **User Accounts hiding.**
   - `RoleChecklist.tsx`: render the Street Sweepers and CCTO rows only when they are visible.
   - Add `NO_VISIBLE_MODULES_HINT = 'You have no visible modules to assign.'`, shown for a scoped viewer with no enabled visible module (testID `role-no-visible-modules-hint`).
   - `UserAccountsScreen.tsx`: `canCreate = visibleGrantableRoles(scope).length > 0`.
   - `AccountRow.tsx`: when `displayRoles` is empty, render a neutral `Badge` "No portal role" (`NO_PORTAL_ROLE_LABEL`, accessibilityLabel "Role: none in the portal").
   - Update `UserAccountsScreen.test.tsx`, `RoleChecklist.a11y.test.tsx`, `RoleChecklist.scope.test.tsx` and `UserAccountsScreen.scope.test.tsx`:
     - Tests that tick Street Sweepers or CCTO either use Inspector/Officer instead or run with the switch mocked on.
     - Add preservation tests (AC-19, AC-20, AC-24).
4. **Activation mode helper.** Add `src/utils/activation-mode.ts` with `activationModeFor`, and add unit tests over the role sets listed in AC-1 to AC-6.
5. **Share service.** Add `src/services/web-share.ts` (feature-detected and never throws), the `shareService` export in `instances.ts` and `services/index.ts`, and a fake in `jest/fakes/index.ts`. Add unit tests for the browser implementation: `navigator.share` missing, `canShare` false, resolve, `AbortError`, and other rejections.
6. **ActivationPanel modes.**
   - Add props `email: string` and `roles: readonly AccountRole[]`.
   - Add exported copy constants:
     - `WEB_INTRO(name, email)`: "Send this link to {name}. They open it in a web browser, create a password and confirm it, then sign in with {email}."
     - `VERIFIER_INTRO(name)`: the current sentence, unchanged.
     - `BOTH_INTRO(name, email)`: "In the CityPass Verifier app, {name} scans this QR code and creates a 6-digit PIN. For the web portal, send them the link: they open it in a web browser, create a password and confirm it, then sign in with {email}."
     - `BOTH_ONE_USE_TEXT`: "The link works once: for a phone PIN or a web password, not both. Regenerate the activation to set up the other."
   - Layout in `web` mode: intro (testID `activation-intro`), link box, actions (Copy link as the **primary** `Button` variant, plus Share link if supported), valid until, and the single-use banner. No QR code.
   - Layout in `verifier` and `both` modes: the current layout, plus Share if supported. `both` mode adds `BOTH_ONE_USE_TEXT` as an info `Banner` (testID `activation-one-use`).
   - Share text: title "CityPass account activation", text "Activate your CityPass account ({email}). The link works once and expires {validUntil} (Asia/Manila).", url = the activation URL.
   - Share feedback: a cancel shows nothing. A failure shows `accessibilityRole="alert"` text: "Could not share. Copy the link instead."
   - Pass `email` and `roles` from `AccountFormDialog` and `UserAccountsScreen` (`created.account` / `activation.account`).
   - Mode-aware regenerate confirm message:
     - `web`: "{REGENERATE_CONFIRM_TEXT} A new single-use link valid for 24 hours will be created for {name}."
     - Other modes: the current text.
   - Add component tests for AC-1 to AC-10.
7. **Activate screen check.** Add or adjust `ActivateScreen.test.tsx`:
   - An Admin preview shows the right badges and the password copy.
   - A street-sweeper-only preview shows no hidden badges and lands on `/home`. This replaces the current `/street-sweepers` expectation.
   - No production copy change unless a test shows the copy is wrong.
8. **Docs.** In `citypass-portal/README.md`, add a short "Hidden modules" section: where the switch is, what it hides, that roles are kept, and that backend and Verifier are unchanged. Also add the release note about the activation origin.
9. **Gates.** From `citypass-portal/`, run:
   - `npx tsc --noEmit`
   - `npx expo lint`
   - `npx jest --selectProjects native`
   - `npx jest --selectProjects web-router` (run one project at a time)
   - then browser QA (see the test plan).

## Acceptance criteria

Tags: [unit], [component], [router], [browser], [code], [cmd].

### Activation (portal users)

- **AC-1** [component, browser]: Given a Super Admin on User Accounts, when they create an account with Admin + Officer, then the activation panel shows:
  - the text "Send this link to {name}. They open it in a web browser, create a password and confirm it, then sign in with {email}."
  - the link `<origin>/activate#token=<token>`
  - a primary "Copy link" button
  - "Valid until … (Asia/Manila)"
  - the single-use banner

  It shows no QR image (`activation-qr` absent) and no text matching `/Verifier|PIN/`.
- **AC-2** [component]: Given a Super Admin creates a Super Admin account (payload roles = all six), then the panel is in `web` mode, as in AC-1 (no QR code), even though the stored roles include `inspector`.
- **AC-3** [component]: Given a new Officer-only account, then the panel is in `web` mode (no QR code, no Verifier/PIN text).
- **AC-4** [component]: Given a new Inspector-only account, then the panel shows the current text unchanged ("In the CityPass Verifier app, {name} scans this QR code and creates a 6-digit PIN. On a computer, they open the link and set a password."), a 240 px QR code whose payload equals the link, Copy link, valid-until and the single-use banner.
- **AC-5** [component]: Given a new Inspector + Officer account (and, separately, Inspector + Admin), then the panel shows `BOTH_INTRO`, the QR code, the link, and the `activation-one-use` banner "The link works once: for a phone PIN or a web password, not both. Regenerate the activation to set up the other."
- **AC-6** [unit]: `activationModeFor` returns:

  | Roles | Mode |
  |---|---|
  | `['streetSweeper']` | `verifier` |
  | `['ccto']` | `web` |
  | `['admin','officer']` | `web` |
  | `['inspector','streetSweeper']` | `verifier` |
  | `['inspector','officer']` | `both` |
  | `['inspector','admin']` | `both` |
  | all six | `web` |

  A street-sweeper-only panel contains no "Street Sweeper" text.
- **AC-7** [component, browser]: Given an active Admin account row, when the Super Admin presses "Regenerate activation" and confirms, then:
  - the confirm message reads "The current link will stop working. A new single-use link valid for 24 hours will be created for {name}." (no "QR code")
  - the activation dialog shows the `web` mode panel

  For an Inspector account, the confirm message is the current one and the panel shows the QR code.
- **AC-8** [component]: Pressing "Copy link" calls `clipboardService.copy` with exactly the displayed URL, and the button reads "Copied" for about 2.5 s. When copy fails, "Could not copy. Select the link and copy it." appears. (This is the existing behaviour, kept in every mode.)
- **AC-9** [component, unit]: Share works as follows:
  - When `shareService.canShare(url)` is true, a "Share link" button is rendered. Pressing it calls `share` with `{ url }` equal to the displayed URL and a title of "CityPass account activation".
  - A `cancelled` result shows no message.
  - A `failed` result shows "Could not share. Copy the link instead."
  - When sharing is not supported, no "Share link" button is rendered and nothing throws.
  - The browser implementation returns `cancelled` for an `AbortError`, `failed` for other rejections, and `false` from `canShare` when `navigator.share` is missing.
- **AC-10** [component]: Given `origin` is null (a native build without `EXPO_PUBLIC_PORTAL_ORIGIN`), the panel still shows only the `activation-no-origin` banner. This is unchanged.
- **AC-11** [browser]: Given a fresh browser profile, when an admin copies a new Admin + Inspector account's link (and, separately, a Super Admin's) and opens it:
  - The activate page shows the name, the email, and the badges ("Admin", "Inspector", or "Super Admin").
  - A mismatched Confirm password shows the mismatch error.
  - "abc" shows the policy error.
  - A valid matching password signs the user in and lands them on `/accounts` (Admin + Inspector) or `/vendors` (Super Admin).
- **AC-12** [browser]: Opening the same link again after it was redeemed shows the activation-invalid message. Regenerating gives a new link that works, and the old one stays invalid.
- **AC-13** [code]: Activation URLs come only from `portalOrigin()` (`window.location.origin` on web) through `buildActivationUrl`. No production domain is hardcoded under `src/`.

### Hiding Street Sweepers and CCTO Personnel

- **AC-14** [code, unit]: `src/constants/modules.ts` is the only switch (`MODULE_ENABLED.streetSweeper` and `.ccto` are `false`). With the switch mocked to all `true`, the existing sweeper suites pass without other changes: `street-sweepers-routing.test.tsx`, `workflow-group.test.ts`, the sweeper `*.router.test.tsx` files, and the sweeper parts of `roles.test.ts`. No sweeper or CCTO code or route file is deleted.
- **AC-15** [component, browser]: For every signed-in role set (Super Admin, Officer, Admin, `streetSweeper`-only, `ccto`-only, `adminSweeper`), at 1440 px (sidebar) and at 375 px (nav sheet):
  - The sidebar shows no "Street Sweepers" link, no "CCTO Personnel" entry, and no "Sweeper Workflows" group.
  - When the viewer has no visible module, the "Accreditation Modules" label is not rendered.
- **AC-16** [router, browser]: Visiting `/street-sweepers`, `/street-sweepers/cleaners` or `/street-sweepers/areas` directly ends on:

  | Account | Final path |
  |---|---|
  | Super Admin | `/vendors` |
  | `streetSweeper`-only | `/home` |
  | `adminSweeper` | `/accounts` |
  | Signed out | `/login` |

  No sweeper screen content (for example "Route Assignment") renders at any point.
- **AC-17** [unit]: For every subset of the six roles (64 sets), `landingPath` never returns `/street-sweepers`. `landingPath(['streetSweeper'])` is `/home`.
- **AC-18** [component, browser]: In New account and Edit, for Super Admin and scoped viewers, the checklist has no "Street Sweepers" or "CCTO Personnel" checkbox (`role-street-sweeper` and `role-ccto` are absent). Administration and Vendor Management (Inspector, Officer) are unchanged.
- **AC-19** [component]: Hidden roles are kept on save:
  - A Super Admin edits Charlie Sweeper (`['streetSweeper']`), ticks Officer and saves. `update` is called with `roles: ['officer', 'streetSweeper']`.
  - A Super Admin edits Echo Mixed (`['inspector','streetSweeper']`), changes only the name and saves. `update` is called with `roles: ['inspector', 'streetSweeper']`.
  - Unticking Inspector on Echo Mixed saves `['streetSweeper']`.
- **AC-20** [component, unit]: Saving an account whose only roles are hidden (`['ccto']`) with only a name change gives no validation error. `validateAccountForm({ …, roles: ['admin','streetSweeper'] })` still returns `{}`.
- **AC-21** [component, unit]: In User Accounts rows:
  - `['streetSweeper']` and `['ccto']` accounts show exactly one neutral badge, "No portal role".
  - Echo Mixed shows only "Inspector".
  - A Super Admin shows only "Super Admin".
  - No "Street Sweepers" or "CCTO Personnel" text appears anywhere on `/accounts`.

  `displayRoles(['admin','ccto','officer'])` is `['officer','admin']`, and `roleSummary(['streetSweeper'])` is `''`.
- **AC-22** [component, browser]: Signed in as `streetSweeper`-only, and separately as `ccto`-only:
  - The user lands on `/home` ("No modules available yet") with no role badges.
  - The account-menu trigger and profile show the name and email with no role line.
  - Neither "Street Sweepers" nor "CCTO Personnel" appears.
- **AC-23** [component]: On `/activate`, a `streetSweeper`-only preview shows no hidden-role badge. After a successful redeem, the user lands on `/home`.
- **AC-24** [component, browser]: Signed in as `adminSweeper` (`['streetSweeper','admin']`):
  - The user lands on `/accounts`.
  - "New account" is disabled and shows "You have no modules to assign".
  - Opening Edit on a manageable account shows a checklist with no enabled box and the hint "You have no visible modules to assign.".
  - Saving a name change calls `update` with the account's original roles.
- **AC-25** [component]: Creating a Super Admin still sends all six roles (`expandRoles` is unchanged), and editing a Super Admin row still shows the single "Super Admin" badge.

### Scope and gates

- **AC-26** [cmd]: `git status --porcelain citypass-backend citypass` shows no change made by this feature. The backend and the mobile Verifier are not touched.
- **AC-27** [cmd]: From `citypass-portal/`, all of these pass: `npx tsc --noEmit`, `npx expo lint`, `npx jest --selectProjects native` and `npx jest --selectProjects web-router` (run separately).
- **AC-28** [code]: No new dependency in `package.json`, and nothing changes under `ios/` or `android/`.

## Test plan

- **Unit:**
  - `roles.test.ts`: switch off and switch mocked on.
  - `account-scope.test.ts`: `visibleGrantableRoles`.
  - New `activation-mode.test.ts`.
  - New `web-share.test.ts` (stub `globalThis.navigator`).
  - `account-form.test.ts` (unchanged; it must still pass).
- **Component (native project):**
  - `UserAccountsScreen.test.tsx`: create in each mode, regenerate wording, preservation, badges.
  - New `ActivationPanel.test.tsx`: modes, Share on/off/cancel/fail, copy, no origin.
  - `RoleChecklist.*.test.tsx`.
  - `UserAccountsScreen.scope.test.tsx` (`adminSweeper`).
  - `ActivateScreen.test.tsx`.
  - `account-menu.test.tsx`, `portal-wide.test.tsx`, `role-routing.test.tsx`.
  - New `hidden-modules.test.tsx`.
- **Router (web-router project):** the sweeper router tests with the switch mocked on. Add a `*.router.test.tsx` for the AC-16 direct-URL redirects if `role-routing` cannot express them.
- **Browser QA (web only, emulators, http://localhost:<port>):**
  - AC-1 and AC-7: screenshots of the panel in web and both modes, at 1440 and 375.
  - AC-9: Share in Chrome and Safari; the button is absent in Firefox.
  - AC-11 and AC-12: end to end in a fresh profile.
  - AC-15, AC-16, AC-18, AC-22 and AC-24: as written.
  - Light and dark themes for the panel.
  - No simulator.

## Expected changed files

All paths are relative to `citypass-portal/`.

**New files:**
- `src/constants/modules.ts`
- `src/utils/activation-mode.ts`
- `src/utils/__tests__/activation-mode.test.ts`
- `src/services/web-share.ts`
- `src/services/__tests__/web-share.test.ts`
- `src/screens/admin/UserAccounts/__tests__/ActivationPanel.test.tsx`
- `src/navigations/__tests__/hidden-modules.test.tsx`
- `src/navigations/__tests__/hidden-modules.router.test.tsx` (only if needed for AC-16)
- `docs/features/portal-admin-activation/feature-plan.md` (this file)

**Modified source files:**
- `src/utils/roles.ts`
- `src/utils/account-scope.ts`
- `src/services/instances.ts`
- `src/services/index.ts`
- `jest/fakes/index.ts`
- `jest/fakes/data.ts` (only if a new fixture is needed)
- `src/screens/admin/UserAccounts/ActivationPanel/ActivationPanel.tsx`
- `src/screens/admin/UserAccounts/ActivationPanel/index.ts`
- `src/screens/admin/UserAccounts/ActivationPanel/styles.ts`
- `src/screens/admin/UserAccounts/AccountFormDialog/AccountFormDialog.tsx`
- `src/screens/admin/UserAccounts/UserAccountsScreen.tsx`
- `src/screens/admin/UserAccounts/RoleChecklist/RoleChecklist.tsx`
- `src/screens/admin/UserAccounts/AccountRow/AccountRow.tsx`
- `src/screens/shared/NoModules/NoModulesScreen.tsx` (comment only)
- `src/navigations/RootNavigators/RootNavigator.tsx`
- `src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx`
- `src/navigations/PortalNavigator/SidebarNav/workflow-group.ts`
- `README.md` ("Hidden modules" section and the activation-origin release note)

**Modified tests:**
- `src/utils/__tests__/roles.test.ts`
- `src/utils/__tests__/account-scope.test.ts`
- `src/navigations/PortalNavigator/SidebarNav/__tests__/workflow-group.test.ts`
- `src/navigations/__tests__/account-menu.test.tsx`
- `src/navigations/__tests__/portal-wide.test.tsx`
- `src/navigations/__tests__/role-routing.test.tsx`
- `src/navigations/__tests__/street-sweepers-routing.test.tsx` (switch mocked on)
- `src/screens/sweepers/DistrictsRoutes/__tests__/polygon-editor-web.router.test.tsx` (switch mocked on)
- `src/screens/sweepers/StreetSweepers/__tests__/route-map-web.router.test.tsx` (switch mocked on)
- `src/screens/admin/UserAccounts/__tests__/UserAccountsScreen.test.tsx`
- `src/screens/admin/UserAccounts/__tests__/UserAccountsScreen.scope.test.tsx`
- `src/screens/admin/UserAccounts/__tests__/RoleChecklist.a11y.test.tsx`
- `src/screens/admin/UserAccounts/__tests__/RoleChecklist.scope.test.tsx`
- `src/screens/shared/Activate/__tests__/ActivateScreen.test.tsx`

**Not expected to change** (a change here is out of scope):
- `citypass-backend/**`
- `citypass/**`
- `src/app/**`
- `src/screens/sweepers/**` (source)
- `src/services/sweepers*`
- `src/navigations/PortalNavigator/PortalNavigator.tsx`
- `src/navigations/PortalNavigator/TopBar/**`
- `src/screens/shared/Activate/ActivateScreen.tsx` (unless AC-11 shows wrong copy)
- `package.json`
