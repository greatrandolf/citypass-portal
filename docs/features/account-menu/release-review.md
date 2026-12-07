# Release review: account-menu (with Amendment A) + role-refresh fix

**Verdict: RELEASE READY.** No blocking items. The release-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle (citypass-portal/)
- `npx jest`: 62 of 62 suites, 626 of 626 tests passed. The key suites were re-run on their own: 104 of 104 passed.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- `npx expo export -p web` (to the scratchpad): exit 0. The bundle has the account menu and `getIdTokenResult(!0)`, and no emulator hosts.
- The acceptance review passed (22 of 22). No code changed after it (newest source mtime 18:28, review at 18:34).
- The diff is clean: no console, debugger, TODO, `.only`/`.skip` or secrets in the 27 in-scope files, and the files match the plan.

## Non-blocking
1. **[minor] QA-2:** on the login Display mode menu, the first Escape right after opening sometimes doesn't close it. Likely RN-web Modal timing that predates this change (unconfirmed).
2. **[minor]** `AccountMenu.tsx:71-80`: `handleSignOut` has no catch, so a rejected sign-out becomes an unhandled rejection.
3. **[minor, a11y]** The profile header has no role inside `role="menu"`.
4. **[nit, a11y]** `aria-selected` is set on menu items.
5. **Not browser-tested:** a long email wrapping in the panel, Shift+Tab wrapping, and the role refresh end to end against production. These are the first post-deploy smoke tests.

## Deploy notes
- Do not deploy the existing `dist/` (built 17:37, before both changes). Run a fresh `npx expo export -p web` right before `eas deploy --prod`. Make sure `EXPO_PUBLIC_USE_FIREBASE_EMULATORS` is not set in the shell, and grep the bundle for emulator hosts.
- Client-only change; no backend deploy is needed.
- Settings and User Accounts now live only in the account menu, and the in-shell theme toggle is gone. Consider telling users.
