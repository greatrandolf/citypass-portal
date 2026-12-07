# Acceptance review: account-menu (cycle 1, including Amendment A)

**Verdict: PASS.** All 22 criteria (AM1–AM22) are MET, and there are no critical or major defects.

The acceptance-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle
- `npx jest`: 62 suites, 626 tests passed.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- `npx expo export -p web`: OK (output went to the scratchpad).
- Greps found no `OfficerFooter`, `SettingsLink`, `topbar-theme-toggle`, `appbar-theme-toggle` or nav `ThemeModeMenu` left, and no color literals.
- The role-refresh fix in `auth.firebase.ts:138` is intact, and its 4 regression tests pass.

## QA-1 (hidden duplicate account button at 375 px): not a defect
The duplicate is the previous route's screen, still mounted in the root Stack. On web, expo-router hides it with `display:none`, so it is outside the accessibility tree and the tab order. No fix is needed.

## Defects (non-blocking)
1. **[minor]** In `AccountMenu.tsx:71-80`, `handleSignOut` uses try/finally with no catch, and `AuthProvider.signOut` re-throws. A Firebase signOut rejection would cause an unhandled promise rejection, although the user still lands on `/login`. Fix: add a catch.
2. **[minor, a11y]** In `AccountMenu.tsx:135-160`, the profile header is a role-less element inside `role="menu"`. Fix: move it outside the menu role, or give it `role="group"` with a label.
3. **[nit, a11y]** `AccountMenu.tsx:216` emits `aria-selected` on menuitems. Drop it on web; `aria-current` is already set.

## Gaps the reviewer recommended for browser spot-checks
The orchestrator ran these afterwards; see the ui-test-report addendum.
- 1024 px: PASS.
- Sign out: PASS.
- Login Display mode: PASS, apart from the QA-2 Escape timing note.
- Not run: the long-email wrap and Shift+Tab wrapping.
