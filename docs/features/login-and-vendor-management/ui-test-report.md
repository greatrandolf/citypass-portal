# UI test report: login-and-vendor-management (web portal)

- **Date:** 2026-11-25
- **Scope:** web only, per the user ("focus on portal testing, do not test with mobile yet"). The earlier iOS simulator run was stopped part-way; its screenshots in `screenshots/` are kept but are not part of this verdict.
- **Build tested:** `expo start --web` on http://localhost:8091, mock auth and mock vendor data (pre-Firebase; Amendments A–C are not implemented yet).
- **Browser:** Claude built-in browser (Chromium), widths 320, 375, 1024, 1440; light and dark.
- **Tester:** orchestrator session (the ui-qa-engineer agent has no browser tools).

## Results by acceptance criterion

| AC | Result | Evidence |
|---|---|---|
| AC1 | PASS | Signed out, opened `/vendors/CEB-VND-2026-0418` → landed on `/login`. |
| AC2 | PASS (pre-Amendment A) | Brand, gold rule, "Email or username", "Password", "Sign in". Label changes to "Email" with Firebase (AC2′). |
| AC4 | PASS | Empty submit shows "Enter your email or username" / "Enter your password". |
| AC6 | PASS | Wrong password → alert "Incorrect email/username or password.", identifier kept, password cleared. |
| AC7 | PASS (mock) | Demo officer signs in and lands on `/vendors`. |
| AC8 | PASS (web) | Reload on `/vendors` keeps the session; no login flash seen. |
| AC10 | PASS | Sign out → `/login`; portal URLs then redirect to login. |
| AC12 | PASS | 1440 px and 1024 px: sidebar with modules, "Coming soon" tags, Vendor Workflows, officer footer, Sign out. |
| AC13 | PASS (visual) | 375 px shows app bar with menu button. Sheet open/close not exercised. |
| AC14 | PASS | Breadcrumb, Import/Export buttons, heading, description, "Printer Ready: Fargo DTC1250e". |
| AC15 | PASS | ID chip CEB-VND-2026-0422; photo row; all fields; 4 sector options. |
| AC17 | PASS (partial) | Empty submit shows an inline error for each field. Format rules not exercised in the browser (unit-tested). |
| AC18 | PASS | Issued "Lorna Dela Cruz": banner "ID CEB-VND-2026-0422 issued to Lorna Dela Cruz.", queue badge 4→5, form reset, chip → 0423, preview shows the new vendor, Full Pass View enabled. |
| AC21 | PASS | Preview updated live for name, sector, stall ("Stall Unassigned" when empty), expiry ("Jun 30, 2027"); QR placeholder until expiry valid. |
| AC23 | PASS | Marisol "Active"; Elena "Expiring Soon". |
| AC25 | PASS | 4 seed rows, "No photo" + Upload, badge 4. |
| AC26 | PASS (count) / **FAIL (a11y)** | Select all → "Print Selected (5)"; unchecking one → "(4)". Export enabled when n ≥ 1. **Checkboxes expose no `aria-checked` on web** (see BUG-2). |
| AC27 | PASS | Elena's row shows "Expiring soon" text label. |
| AC28 | PASS | "Preview Elena Magbanua" loads her into the card. |
| AC30 | **FAIL** | Horizontal overflow at 375 px (scrollWidth 390) and 320 px (scrollWidth 390). See BUG-1. |
| AC32 | PASS | 1440: two columns. 1024: stacked form → preview → queue. |
| AC37 | PASS | `/vendors/CEB-VND-2026-0420` shows card, large QR, status, contact, issued date, Print; `/vendors/CEB-VND-2026-9999` shows "Vendor not found" + back link. |
| AC39 | PASS (spot check) | Login and vendors screen legible in dark mode; ID card stays light. |
| AC3, AC5, AC9, AC20, AC22, AC24, AC29, AC31, AC33–AC36, AC38 (keyboard focus), AC40 | NOT TESTED in this pass | Print dialogs, file pickers, QR scanning, and keyboard focus need manual or follow-up checks. |

## Bugs

### BUG-1 — Horizontal page scroll on phone widths (Major, AC30)
- **Steps:** sign in, open `/vendors`, set width to 375 or 320.
- **Expected:** no horizontal scroll.
- **Actual:** `document.documentElement.scrollWidth` is 390 at both widths. The overflowing element is the top-bar action row ("Import Google XLS" + "Export Print Batch"), which does not wrap.
- **Suggested fix area:** `src/navigations/PortalNavigator/TopBar/` styles — allow the action row to wrap or stack below 640 px.

### BUG-2 — Checkbox state not exposed to assistive tech on web (Major, AC26/AC38)
- **Steps:** on `/vendors`, inspect any `role="checkbox"` element (select-all or row) before and after toggling.
- **Expected:** `aria-checked="true" | "false" | "mixed"`.
- **Actual:** no `aria-checked` attribute in any state; screen readers cannot tell whether a row is selected, or that "Select all" is mixed.
- **Suggested fix area:** `packages/ui/src/Checkbox/` — pass `aria-checked` (RN-web) in addition to `accessibilityState`.

### BUG-3 — Empty document title (Minor, AC38)
- `document.title` is empty on `/login` and `/vendors`, so browser tabs and history show the URL. Set a title per screen (e.g. "Sign in — CityPass Cebu", "Vendor Registration — CityPass Cebu").

### Observation (no AC) — mono font on dates
- "Valid Until" and the printer badge render in Red Hat Mono; the reference uses the body font (Radio Canada Big) for "Valid Until" and the badge label. Cosmetic.

## Verdict
**FAIL** for this pass — BUG-1 and BUG-2 must be fixed. Untested items above still need coverage before release.
