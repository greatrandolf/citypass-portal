# Acceptance review: vendor-dialog-preview (after fix cycle 1 and the cycle 2 retest)

**Verdict: PASS.** VD1–VD32 are all MET; VD32 replaces the 400/340 pane widths. There are no critical or major defects.

The acceptance-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle
- `npx jest`: 66 suites, 682 tests passed.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- Targeted suites (XLS import, account menu, role refresh, navigators): 12 suites, 156 tests passed.

## Review notes
- **Backend and XLS import:** the backend is untouched (by mtime), `association-sheet.ts` is unchanged, and the import tests pass.
- **Legacy civil status:**
  - A case-insensitive match checks the matching option without rewriting the stored value.
  - An unknown value shows as "(current value)" and is kept.
  - A blank value shows as "Not set".
- **Date of Birth:** max is today (local date), min is 1900-01-01. It can be cleared, and it is stored as `YYYY-MM-DD` or null.
- **Shared UI:**
  - `Dialog`'s other users (the UserAccounts dialogs) pass no aside and are unchanged.
  - `SelectField` is used only by the vendor form.
  - Expiry does not use `clearable`.
- **Earlier uncommitted work:** the account menu and the role-refresh fix are intact, and their tests pass.
- **Unexplained writes at 20:23–20:28:** the current file contents are coherent and include the BUG-1 fix. No source file changed after 20:32.

## Defects (non-blocking)
1. **[minor]** `DateField.web.tsx:76-78`: after pressing "Clear", focus drops to `body`. Fix: focus the input after clearing.
2. **[minor, evidence]** Vertical fit of the card at 1440×900 was not yet shown. The orchestrator then confirmed it (ui-test-report addendum).
3. **[nit]** `SelectField.tsx:116` styles the "Not set" value like a placeholder.
