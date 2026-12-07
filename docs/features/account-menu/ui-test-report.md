# UI test report: account-menu (cycle 1, including Amendment A)

- **Date:** 2026-11-30
- **Tester:** orchestrator session.
- **Setup:** built-in browser (Chromium), portal dev server http://localhost:8092 with the Firebase emulators. Signed in as `qa-adminonly@example.test` (Super Admin, synthetic).
- **Widths:** 1440 light, 375 dark, 320.

| AC | Result | Evidence |
|---|---|---|
| Top-right trigger (1440) | PASS | The button "Account menu for qa-adminonly" shows initials, name and "Super Admin". No "Display mode" button in the top bar. |
| Menu contents (AM19) | PASS | Profile header (initials, name, email, Super Admin), then User Accounts, Settings, Sign out. `aria-expanded=true` while open. Focus lands on User Accounts when it opens. |
| Keyboard | PASS | ArrowDown moves focus to Settings. Escape closes the menu (0 menu items left) and returns focus to the trigger. |
| Outside click | PASS | Clicking the page body at (300,350) closes the menu. |
| Navigation | PASS | User Accounts in the menu goes from `/vendors` to `/accounts` and closes the menu. On `/accounts` the item has `aria-current` (current). |
| Sidebar (AM21) | PASS | 1440 sidebar: Accreditation modules plus Vendor workflows only. No Administration, Settings, profile block or Sign out. The 375 nav sheet is the same (Vendor workflows present; no Administration or Sign out). |
| Narrow app bar (375 dark) | PASS | Menu button on the left, initials-only account button on the right (44×44). The panel spans x 79–367, inside the 375 viewport. Dark tokens look correct. |
| Overflow (AM16) | PASS | `scrollWidth == innerWidth` at 1440, 375 and 320 px. |

## Findings
- **QA-1 (minor, a11y):** at 375 px, a second "Account menu for …" button from the wide TopBar is still in the DOM with a 0×0 box and `display:flex`. It is invisible but may be found by assistive tech or keyboard, so a screen reader could hear two account buttons. Expected: the hidden layout's instance is not rendered, or is hidden from accessibility, at narrow widths.

Not checked here: the login-page display-mode menu, and sign-out from the menu (component-tested).

## Spot-checks after the acceptance review (same date)
- **AM1 at 1024 px, light, `/vendors`:** the full trigger (initials, name, Super Admin) sits at x 847–1000 in the top bar next to Import / Export. `scrollWidth == 1024`. PASS.
- **AM8, sign out from the menu:** lands on `/login`, with no console errors. PASS.
- **AM17, login Display mode menu (Popover refactor):** opens with System, Light and Dark radios, and focus moves to Close (focus ring visible). The second Escape closed it and returned focus to the trigger. **QA-2 (minor):** the first Escape, pressed about 1 s after the menu opened while `document.activeElement` was still the trigger, did not close it. Escape seems to work only once focus has moved into the modal. In the account-menu test with the same 1 s wait, Escape worked, so this looks timing-dependent.
