# Release review: vendor-dialog-preview (deploying with account-menu and the role-refresh fix)

**Verdict: RELEASE READY.** No blocking items. The release-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle (citypass-portal/)
- `npx jest`: 66 suites, 682 tests passed. This includes the account-menu and role-refresh tests.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- `npx expo export -p web` (to the scratchpad): exit 0. `emulatorsEnabled()` compiles to `return!1`, there is no `10.0.2.2`, and the project ID `citypass-29c3b` is inlined.
- VD1–VD32 are met, and the source matches (480/400 pane widths, aside `flexGrow:0`, DOB min/max/clearable, civil status options).
- The diff is clean (by mtime). No backend source changed after 11:45.

## Non-blocking
1. **[minor, a11y]** After "Clear" on Date of Birth, focus falls back to the page body.
2. **[nit]** "Not set" is styled like a placeholder.
3. **[docs]** The plan's D1 and VD1/VD2 still list 400/340; VD32 replaces those values.

## Deploy notes
- Run a fresh `npx expo export -p web` right before `eas deploy --prod`; don't use the 17:37 `dist/`. Make sure no `EXPO_PUBLIC_*` emulator variables are set in the shell.
- Portal only. No backend deploy is needed. The user-accounts backend and IAM are already live in production.
- After deploy, smoke-test on production:
  - the Add vendor pane at 1440 and 1024;
  - Civil Status Escape and focus, and a legacy "SINGLE" value;
  - Date of Birth Clear and the max date;
  - the account menu (long email, Shift+Tab, sign out);
  - role refresh after a role change plus a reload.
- **User-visible changes:**
  - Settings and User Accounts are now in the account menu.
  - The Add vendor dialog is wider and shows the card preview.
  - Date of Birth is a date picker and Civil Status is a dropdown, both in the Add dialog and the row editor.
