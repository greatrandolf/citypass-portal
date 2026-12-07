# UI test report: user-accounts-role-access (cycle 1)

- **Date:** 2026-11-30
- **Scope:** web portal, plus the mobile activation and PIN callables called directly on the Functions emulator. No device or simulator run, because portal testing is web-first.
- **Build:** `expo start --web` on http://localhost:8092 (8091 was taken by another server), using the Firebase emulators.
- **Browser:** Claude built-in browser (Chromium), at 1440 px (pane width) and 320 px, in dark mode.
- **Tester:** orchestrator session (the ui-qa-engineer agent has no browser tools).
- **Data:** synthetic `@example.test` users only (`qa-admin` is officer and admin, `qa-adminonly` is admin only, `qa-inspector2` was created during this run).

## Results

| AC | Result | Evidence |
|---|---|---|
| UA2 | PASS | `grant-officer --role admin` for both admins; claims merged. |
| UA15 | PASS (browser) | Admin-only signs in to `/accounts`. Officer and admin sign in to `/vendors`. The activated inspector lands on `/home` "No modules available yet". |
| UA16 | PASS (visual) | Admin-only sidebar shows Administration → User Accounts and no Vendor Workflows. |
| UA17 | PASS | Dialog shows Vendor Management with Inspector and Officer, then Street Sweepers and CCTO Personnel. Ticking Inspector only gives `aria-checked`: Vendor Management=mixed, Inspector=true, others false. |
| UA18 | PASS | Success banner, white-backed QR, link `http://localhost:8092/activate#token=…`, Copy link, "Valid until Dec 01, 2026, 11:09 AM (Asia/Manila)" (24 h), and a single-use note. |
| Data check | PASS | `officers/{uid}`: `roles:['inspector']`, `createdVia:'admin'`, `active:true`. `activationTokens` doc ID = sha256(token); the raw token is in no Firestore doc. Auth: `{"inspector":true}`, no password. |
| UA20 | PASS | Regenerate confirm: "The current link will stop working…" leads to a new panel with a new token. Deactivate confirm leads to the "QA Inspector Two was deactivated." banner, and the Auth user is `disabled: true`. The admin's own row has no Deactivate. |
| UA22 | **FAIL (partial)** | Name, email and role chip are shown. A weak password shows "Use 10 to 128 characters" inline. A valid password signs in and lands on `/home`. Reusing the link shows "This activation link has expired or was already used…". **But the `#token=` fragment stays in the address bar** (see BUG-1). |
| UA23 | PASS (320 px, dark) | `/activate`, `/accounts`, the regenerate confirm and the activation panel: `scrollWidth == innerWidth == 320`; the QR is inside the viewport (x 40–280). Light mode was not re-checked. |
| UA10 (emulator, direct) | PASS | Using the regenerated token: `checkActivation` returns name and roles. PIN `123456` is rejected ("Don't use digits in a row…"). `480215` returns deviceId, deviceSecret and customToken. Reusing the token gives `activation-invalid`. |
| UA11 (emulator, direct) | PASS | The correct PIN returns a customToken. Wrong PINs give attemptsLeft 4, 3, 2, 1, then `device-locked`. The correct PIN after lockout is still `device-locked`. |
| UA24 | PASS (spot) | Officer and admin land on `/vendors` at 320 px with no overflow. |

Not exercised in the browser: Edit-roles dialog, search filter, the 409 email-conflict inline error, and expiry by backdating. These are covered by component and emulator tests per the plan.

## Bugs

### BUG-1: Activation token stays in the URL after the page loads (Major, UA22)
- **Steps:** sign out, open `http://localhost:8092/activate#token=<valid token>`, wait for the account to load, then run `location.href` in the console.
- **Expected:** `history.replaceState` removes the fragment. The URL becomes `/activate`, so the token is not left in history, the address bar or screenshots.
- **Actual:** after 4 s and after the account details render, `location.href` still ends with `#token=<token>`. `read-activation-hash.web.test.ts` passes, so the unit test with a mocked `window.history` does not match real behavior. Likely causes: Expo Router or the web history integration re-applies the URL after the strip, or the strip runs before the router commits the initial URL. The fix needs a test that reproduces it, for example with jsdom's real `history` / `location` and the hook mounted inside the router.

---

# Cycle 2: Amendment A (Super Admin / Admin tiers) and BUG-1 retest

- **Date:** 2026-11-30, same setup (http://localhost:8092, dev emulators, built-in browser, dark mode).
- **Users:**
  - `qa-admin` was given `--role superAdmin` through the CLI. Its claims expanded to `admin, officer, inspector, streetSweeper, ccto, superAdmin`.
  - `QA Vendor Admin` (`qa-vendoradmin@example.test`) was created in the portal by the Super Admin, with Admin, Inspector and Officer.
- **Not run:** `migrate-admin-tiers --apply` on the dev emulator. Its dry run lists a non-QA dev account as a legacy admin, so promoting it is for the user to decide. UA37 was covered by the developer on separate emulators.

| AC | Result | Evidence |
|---|---|---|
| UA36 (CLI) | PASS | `grant-officer --role superAdmin` → all six claims. |
| Super Admin dialog | PASS | Shows Administration → Super Admin and Admin, Vendor Management → Inspector and Officer, Street Sweepers, CCTO Personnel. Ticking Super Admin sets every other box to `aria-checked=true` with `aria-disabled=true`. Unticking restores them. |
| Scoped Admin creation | PASS | Admin, Inspector and Officer were saved; the activation panel appeared. |
| UA54 / BUG-1 | **PASS** | Opened `/activate#token=…` while signed out. After 4 s, `location.href` is `http://localhost:8092/activate`, and it is still without the fragment after typing in the password fields. The account card shows Officer, Inspector and Admin. Redeem signs in and lands on `/vendors`. |
| Scoped Admin list | PASS | `/accounts` shows only QA Inspector Two (inspector) and QA Officer (officer). Admin, Super Admin and legacy-admin rows are hidden. The scoped Admin's own row is hidden (AQ1). |
| Scoped Admin dialog | PASS | No Super Admin box. Admin is disabled, with "Only a Super Admin can grant Admin". Street Sweepers and CCTO are disabled, with "Not in your access". Vendor Management, Inspector and Officer are enabled. |
| Server enforcement (direct callable calls with the scoped Admin's ID token) | PASS | `createAccount` with streetSweeper, with admin+inspector, and with superAdmin; `setAccountActive` on the Super Admin; and `regenerateActivation` on the Super Admin each return `PERMISSION_DENIED` with `reason: out-of-scope`. No Auth user was created for any refused create. `listAccounts` returns only the two in-scope accounts. |
| Super Admin "all features" | PASS | The Super Admin signs in and lands on `/vendors`; the sidebar shows Vendor Workflows and User Accounts. |
| UA23 (320 px) | PASS | `/accounts` with the dialog open as the scoped Admin: `scrollWidth == innerWidth == 320`. |

**Open bugs:** none. BUG-1 is fixed in the browser.

## Cycle 2 addendum: UA23 at 375 px in light mode
- Super Admin session, 375x812, `prefers-color-scheme: light`. `/accounts`: `scrollWidth == innerWidth == 375`.
- Created `QA Light Check` (Inspector). The activation panel has no overflow at 375 px; the QR is at x 68–308, dark-on-white, and "Valid until" is shown. This closes acceptance-review minor defect 9 (the evidence gap).
