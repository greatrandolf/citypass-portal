# UI test report: vendor-dialog-preview (cycle 1)

- **Date:** 2026-11-30
- **Tester:** orchestrator session.
- **Setup:** built-in browser, http://localhost:8092 with the emulators, signed in as `qa-adminonly@example.test` (Super Admin, synthetic). Queries were scoped to `[data-testid="add-vendor-dialog"]`.

| Check | Result | Evidence |
|---|---|---|
| Dialog width 1440 | PASS | Dialog is 1200 px wide, at x 120. |
| Dialog width 1024 | PASS | Dialog is 976 px wide. |
| **Preview pane width (wide)** | **FAIL (BUG-1)** | At 1440 px, `add-vendor-dialog-body` (the form) is **399 px** and `add-vendor-dialog-aside` (the preview) is **799 px**. At 1024 px, body is 317 and aside is 657. The plan says the aside is 400 px at 1440 and 340 px at 1024, with the form taking the rest. The form is squeezed into a narrow column and the card preview is oversized. |
| Live preview | PASS | Typing "QA Preview Vendor" in Vendor Full Name updates the in-dialog card name and initials (QV) at once. |
| Auto-flip | PASS | Typing in Contact Person / Contact Person's Address flips the in-dialog card to the back ("MARIA TEST", "Cebu"). Typing in Vendor Full Name flips it to the front. |
| Date of Birth | PASS | `input type=date`, `max=2026-11-30` (today), `min=1900-01-01`, the same picker as Accreditation Expiry. |
| Civil Status dropdown | PASS | The button opens a list (`role=radiogroup`, label "Civil Status") with Not set ✓, Single, Married, Widowed, Separated, Annulled. |
| Escape on dropdown (VD25) | PASS | The first Escape closes only the list; the Add dialog stays open. |
| Focus on dropdown open | **MINOR (BUG-2)** | After opening the list, `document.activeElement` is "Close Civil Status options" (the backdrop/close control), not the checked option. Implementation-notes deviation 3 says focus moves to the checked option. |
| 375 px, dark | PASS | The dialog is full-screen (375), the preview is stacked above the form (343 px), `scrollWidth == 375`, and no element extends past 375. |

## Bugs
### BUG-1 (Major): side-by-side layout gives the preview the wide column and the form the narrow one
- **Steps:** at 1440×900, open /vendors → Add vendor, then measure `add-vendor-dialog-body` and `add-vendor-dialog-aside`.
- **Expected (plan):** the aside is 400 px at 1440 and 340 px at 1024; the body takes the rest (~800 / ~636).
- **Actual:** body 399 / aside 799 at 1440; body 317 / aside 657 at 1024.
- **Likely cause:** in `Dialog` the `asideWidth` is applied to the body (or flex grow is applied to the aside), or the screen passes the width props swapped. A jest test that checks the rendered style is the regression guard.

### BUG-2 (Minor): focus on opening a select goes to the close/backdrop control instead of the checked option
- Verify against SelectField deviation 3. Either fix it, or update the notes if this is intended.

---

# Cycle 2: retest after fix-report.md plus Amendment A (VD32 wider preview)
- **Date:** 2026-11-30, same setup.

| Check | Result | Evidence |
|---|---|---|
| BUG-1 / VD32 at 1440 | PASS | `add-vendor-dialog-body` 718 px, `-aside` 480 px. The rightmost card element reaches 1319, the aside's own right edge, so nothing is clipped. `scrollWidth == 1440`. |
| BUG-1 / VD32 at 1024 | PASS | Body 574, aside 400, card right edge 999 (the aside's right edge). `scrollWidth == 1024`. |
| BUG-2 focus on open | PASS | A real click on Civil Status inside the Add dialog moves focus to the checked option ("Not set", `role=radio`) about 2 s later. |
| VD25 Escape | PASS | Escape closes only the list. The Add dialog stays open and focus returns to the "Civil Status" trigger (screenshot). |

**Note:** the list opens and closes with a fade. Checks taken within about 1 s of a click or Escape can see the old state, which made one earlier run look ambiguous. The run above waited 2 s and used screenshots.

**Open bugs:** none.
- **Addendum (acceptance-review minor 2):** at 1440×900 light, the aside spans y 86–875 and its content ends at y 775. The whole card is visible with no vertical scroll in the pane. PASS.
