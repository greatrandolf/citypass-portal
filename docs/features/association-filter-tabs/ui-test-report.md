# UI test report: association-filter-tabs

Independent QA run, 2026-12-04. I wrote the scripts myself; the developer's `aft/check.cjs` was not re-run.

## Environment
- Platform: **web only**, as the orchestrator directed (web-first, no simulators). iOS and Android were NOT TESTED.
- Browser: Chrome through playwright-core (`/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core`), headless.
- App: Expo web portal at http://localhost:8091 (already running). Signed in as the emulator account `dolfsupreme@gmail.com`.
- Data: Firebase emulators (local). 136 vendors: BCTA 26, BUVPA 34, OSUVA 29, PLAZAVA 47. The plan's example numbers (PLAZAVA 52, hidden 84) assumed different data. All expectations here were computed from the live emulator data, read directly over the Firestore emulator REST API (read-only) and saved to `scratchpad/qa-tabs/truth.json`.
- Viewports: 360x800, 360x640, 768x800, 1024x900 and 1440x900, each in light and dark (`citypass.theme-preference` plus `colorScheme`).
- `window.print` was stubbed in every page before load. No real print dialog was opened. The stub records the `.id-value` vendor IDs inside `#citypass-print-root`.
- No vendor data was saved or changed. After the run the Firestore emulator still has 136 vendors with the same per-code counts, and the newest `updateTime` is 2026-12-03, from before this run. The AC13 edit was only typed into the editor and then cancelled.

## Commands and scripts
Scripts are in `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-tabs/`:
- `lib.cjs`: login, print stub, helpers. The password is read from `shots-pw.txt` and never printed.
- `run-func.cjs`: functional checks at 1440 light (AC1, AC4–AC13, AC16, sticky with an expanded row). Log: `func.log`.
- `run-layout.cjs`: 4 widths × 2 themes (layout, overflow, colours, sticky) plus the AC17 loading state. Log: `layout.log`.
- `run-extra.cjs`, `run-addv.cjs`: 360x640 checks and the source of a console error. Log: `extra.log`.
- Quality gates, run from `citypass-portal/`: `npx tsc --noEmit` (exit 0), `npx expo lint` (exit 0), `npx jest` (79 suites, 875 tests passed, exit 0), and the five feature suites with `--verbose` (144 passed). Logs: `tsc.txt`, `lint.txt`, `jest.txt`, `jest-feature.txt`.

## Results
| AC | Result | Evidence |
|---|---|---|
| AC1 Tab row, ALL then codes A→Z, placement | PASS | The DOM has `role="tablist"` with `aria-label="Filter by association"`. Tabs are `all, BCTA, BUVPA, OSUVA, PLAZAVA`, which equals the distinct codes in Firestore, sorted. The row is below the Print Selected / Add vendor / Search row and above `queue-head-row`, by both DOM order and geometry. `qa-ac1-light-1440.png` |
| AC2 No hard-coded codes; unit test | PASS | A grep of `association-filter.ts`, `Tabs/`, `BatchQueue.tsx` finds codes only in comments. `association-filter.test.ts` "puts ALL first, sorts codes A→Z, de-duplicates… (AC2)" passed in my run. |
| AC3 New code adds a tab; last vendor moved falls back to ALL | PASS (component test only); E2E NOT TESTED | E2E would need saving vendor data, which is not allowed. `BatchQueue.test.tsx` "new codes add a tab; a selected code that leaves the data falls back to ALL (AC3)" passed in my run. |
| AC4 "No association" tab | PASS for absence (E2E). Presence: PASS (unit/component only); E2E NOT TESTED | E2E: no "No association" tab with the current data. The blank-code path needs a data change, so it is covered by `association-filter.test.ts` (AC4) and `BatchQueue.test.tsx` (AC4 ×3), all of which passed. |
| AC5 Selecting a tab filters; ALL restores | PASS | PLAZAVA shows exactly the 47 PLAZAVA IDs from Firestore (after "Show more"), every subtitle starts with `PLAZAVA ·`, `aria-selected` is true on PLAZAVA and false on ALL, and newest-first order is kept. BCTA, BUVPA and OSUVA each match exactly 26, 34 and 29 rows. ALL goes back to 136. `qa-ac5-plazava.png` |
| AC6 Tab AND search | PASS | Search "SHEILA" gives 3 matches on ALL and 1 on PLAZAVA, which equals (ALL results ∩ PLAZAVA IDs). Clearing the search keeps PLAZAVA with 47 rows. Switching to ALL keeps "SHEILA" and shows the 3 matches. `qa-ac6-plazava-search.png` |
| AC7 Pagination | PASS | ALL shows 50 rows and "Show more (86 remaining)". After Show more: 100 rows, 36 remaining. PLAZAVA shows 47 rows and no button. Switching back to ALL resets to 50 / 86. No single association has more than 50 vendors, so the ">50 in a tab" case was exercised on ALL, with search. The tab-paging case is covered by the passing component test (AC7). `qa-ac7-pagination.png` |
| AC8 Per-tab counts and badge | PASS | Tabs read `ALL 136, BCTA 26, BUVPA 34, OSUVA 29, PLAZAVA 47` and stay the same while searching. Badge `136` / "136 vendors" with no filter. `47 / 136` / "47 of 136 vendors match" on PLAZAVA. `3 / 136` with search only, `1 / 136` with tab and search, `0 / 136` with no match. |
| AC9 Selection and printing under a tab | PASS | ALL + select-all gives "Print Selected (136)". On PLAZAVA it reads "Print Selected (47)" with the note "89 selected vendors hidden by the filters won't be printed." Print Selected sent exactly the 47 PLAZAVA IDs, and Export Print Batch sent the same 47 (stubbed print). Back on ALL it reads (136) and the note is gone. `qa-ac9-plazava-selected.png` |
| AC10 Select-all under a tab | PASS | Under a tab the label is "Select all matching rows". Select-all on PLAZAVA selects only its 47 rows (header checked). On ALL the header is `mixed` with label "Select all rows". BCTA is unchecked, and `mixed` after selecting one row. PLAZAVA stays checked. With PLAZAVA + search, select-all unchecked only the 1 matching row (46 left), and the BCTA selection was kept. |
| AC11 Search-only note wording | PASS | ALL + a search hiding 2 selected rows shows "2 selected vendors hidden by the search won't be printed." With a tab active the note switches to "…hidden by the filters…". `qa-ac11-hidden-by-search.png` |
| AC12 Empty result under a tab | PASS (wording note) | `queue-no-match` shows "No PLAZAVA vendors match “zzqxnomatch”." with **Clear search** and **Show all associations**, and the tab row stays visible. Show all associations selects ALL and keeps the search. The message then becomes "No vendors match …" without that button. Clear search restores the list. Note: the term is wrapped in curly quotes (“ ”), while the plan's text has straight quotes. This matches the existing search no-match message, so I did not raise it as a bug. `qa-ac12-no-match.png` |
| AC13 Editor survives a tab switch | PASS | Opened Edit on CEB-VND-2026-0136 (PLAZAVA) and typed "QA UNSAVED VALUE" in Type of Business. On BCTA the row is hidden. Back on PLAZAVA the row is still expanded (`aria-expanded="true"`) with the unsaved value. Cancelled, and Firestore still has "Dry Goods". Edit also opens normally on a row inside the OSUVA tab. `qa-ac13-editor-kept.png` |
| AC14 Theme colours | PASS | Light: selected is #00274A with #FFFFFF label and count. Unselected is #EEEDF2 with border #C3C6D0, label #1A1C1F and count #42474F. Dark: selected is #A2C9FF with #00315B. Unselected is #1E2023, #42474F, #E2E2E6 and #C3C6D0. Identical at all 4 widths. `Tabs/styles.ts` contains no hex colours; `Tabs.tsx` uses `useTheme()` only. `qa-ac15-dark-1440.png`, `qa-ac1-light-1440.png` |
| AC15 Layout, overflow, sticky | PASS (see BUG-1, a UX note) | At every width and theme the tab row is one line, 52 px tall, with no vertical clipping and no page-level horizontal scroll. At 360 the row overflows (513 px of content in 286 px) and scrolls horizontally to reveal PLAZAVA, which can then be selected. It fits without scrolling at 768, 1024 and 1440. On scroll, the tab row stays pinned inside `queue-sticky-header` at every width while the rows scroll under it. An expanded row pins exactly at the header's bottom edge (row top 325 = header bottom 325). `qa-ac15-light-360-tabs.png`, `qa-ac15-dark-360-plazava.png`, `qa-ac15-light-768.png`, `qa-ac15-light-1024.png`, `qa-ac15-light-1440-sticky.png`, `qa-ac15-sticky-scrolled.png` |
| AC16 ARIA and keyboard (with the arrow/Home/End decision) | PASS | Each tab has `role="tab"`, and exactly one has `aria-selected="true"`. Every tab is 44 px tall. Roving tabindex: `0` on the selected tab and `-1` on the rest, and it follows the selection. Tab from the search lands on the selected tab, and one more Tab leaves the list (to select-all). Shift+Tab returns to it. ArrowRight/ArrowLeft move and select, wrapping at both ends. Home/End work. Enter (OSUVA) and Space (BUVPA) activate a focused tab. The `:focus-visible` ring is a 2px solid outline. Accessible names include the full association name and count, e.g. "PLAZAVA, PLAZA SUGBO VENDORS ASSOCIATION, 47 vendors"; ALL is "ALL, 136 vendors". `qa-ac16-focus-ring.png` |
| AC17 Hidden in loading / error / empty | PASS for loading (E2E). Error and empty: PASS (component test only); E2E NOT TESTED | Loading: with Firestore requests held, the card shows "Loading vendors…" with no tab row and no rows. `qa-ac17-loading.png`. The error and empty-queue states need a backend failure or an empty collection, so they were not forced. Covered by `BatchQueue.test.tsx` "is not rendered while loading, on error, or for an empty queue (AC17)", which passed. |
| AC18 Tests | PASS | Full `npx jest`: 79 suites and 875 tests passed. The five feature suites: 144 passed. Jest printed "A worker process has failed to exit gracefully"; this is a teardown warning, not a failure. |
| AC19 tsc and lint | PASS | `npx tsc --noEmit` exit 0. `npx expo lint` exit 0 with no warnings in the output. |

## Console errors
All runs, all widths and themes: no JS errors, no page errors and no React warnings. The only console entry is `Failed to load resource: 404`, from the Storage emulator: `vendor-photos/CEB-VND-2026-0136/1795969253950.png` (the preview card's photo object is missing from local Storage). This is a data problem, not something this feature caused.

## Bugs
### BUG-1: On a 360x640 phone, the pinned queue header leaves about 96 px for rows
- Severity: minor (UX; does not break an AC)
- Steps: open `/vendors` at 360x640, select PLAZAVA, then scroll down the list.
- Expected: the pinned header leaves enough room to browse rows on a small phone.
- Actual: the portal top bar (0–250 px) and the pinned queue header (250–544 px) cover 544 of 640 px, so only about 96 px of rows is visible. The tab row adds about 64 px (52 px plus the gap) to the pinned header, which already held the title, buttons, search and column head. The pinning itself works as the plan asks.
- Suggestion for the planner/dev: for compact widths, consider not pinning the header, or pinning only the tab and search rows.
- Screenshot: `screenshots/qa-ac15-light-360x640-pinned.png`

No other defects found.

## Not tested
- iOS and Android (native). Testing was web-only, as instructed.
- AC3 and the AC4 blank-code path end to end, because they need vendor data changes (covered by passing component and unit tests).
- AC17 error and empty-queue states end to end (covered by a passing component test).
- The Export Print Batch accessibility hint ("…hidden by the filters"). When every selected vendor is hidden, the button was disabled (`aria-disabled="true"`), but react-native-web did not expose `accessibilityHint` in the DOM, so the text could not be checked in the browser.

## Verdict
**PASS.** All 19 ACs pass. Parts of AC3, AC4 and AC17 could only be verified by the automated component and unit tests, because testing them end to end needs data changes or forced backend failures. One minor UX bug (BUG-1) is open for small phones; it does not block release.

---

# Revisions 2 and 3: association filter dropdown (QA run, 2026-12-04)

**Verdict: the dropdown works. R3-AC1 is not met at window widths 1200 to 1261 px, and there is one minor accessibility defect.**

## Environment
- Headless Chrome on the portal at localhost:8091 with the local emulators. Web only. All requests to other hosts were blocked.
- 136 vendors: BCTA 26, BUVPA 34, OSUVA 29, PLAZAVA 47, read from Firestore.
- Names, IDs and QR codes were replaced with made-up ones in the browser's memory. The cases with 21 extra codes, blank codes, a disappearing code and an empty list were made the same way. No vendor record was written.
- Scripts: `t1.mjs`, `t2.mjs`, `t3.mjs` and `t8.mjs` in `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-final/`.

## Results
| Criterion | Result | Evidence |
|---|---|---|
| R2-AC1 Options, counts, 20+ associations | PASS | Options and counts match Firestore. With 24 options the list scrolls inside the menu, and the page and header heights do not change. `r3qa-open-light-1440.png`, `r3qa-many-1440.png` |
| R2-AC2 Filters as the tabs did | PASS, AC11 by Jest only | Each association lists exactly its vendors. Search combines with the filter. Print Selected and Export Print Batch each sent the 47 PLAZAVA cards, with 89 hidden selections kept. Unsaved edits survive a filter change. When the selected code disappears, the filter returns to All on page 1. Not run in the browser: the search-only note (AC11) and the "mixed" select-all state (part of AC10). |
| R2-AC3 Theme, fit, touch target, keyboard, names | **PARTIAL** | Light and dark follow the theme, the field is 44 px tall, and there is no sideways scroll. Enter, arrows, End and Escape work, and focus returns to the field. The accessible name omits the current choice (BUG-2). |
| R2-AC4 No tabs left, checks pass | PASS | No Tabs component or `tablist`. Jest 916 of 916, `tsc` and `expo lint` pass. `eslint packages/ui/src` gives 3 warnings, all in the Checkbox and DateField tests. |
| R3-AC1 Right of the title at 768 px and wider | **PARTIAL** | Correct at 768, 1024, 1280, 1440 and 1920 px. From 1200 to 1261 px it drops to its own line (BUG-3). |
| R3-AC2 Full width at 360 px | PASS | Between the subtitle and the buttons. `r3qa-light-360-scrolled.png` |
| R3-AC3 No overlap or sideways scroll, stays pinned | PASS | 360, 768, 1024 and 1440 px, light and dark. `r3qa-light-*.png`, `r3qa-dark-*.png` |
| R3-AC4 Jest, typecheck, lint | PASS | As R2-AC4. |

## Bugs
### BUG-2: Screen readers are not told which association is selected
- Severity: minor
- Steps: choose PLAZAVA, then inspect the closed dropdown in Chrome's accessibility tree.
- Expected: the name or value includes "PLAZAVA".
- Actual: only "Filter by association, button". The label replaces the visible text. This comes from the shared `SelectField`, so other dropdowns are probably affected.

### BUG-3: The dropdown drops below the title between 1200 and 1261 px
- Severity: minor
- Steps: open `/vendors` in a window 1200 px wide.
- Expected (R3-AC1): the dropdown is right of the title.
- Actual: it takes its own full-width line. The preview sits beside the queue from 1200 px, which leaves the card under 560 px, and the plan's own compact rule then applies. The plan needs to say which rule wins.
- Screenshot: `r3qa-light-1200-own-line.png`

## Not tested
- iOS, Android, Safari, Firefox and real screen readers.
- The loading and error states in the browser (Jest covers them).
- BUG-1 above still applies: at 360x800 the pinned headers cover 532 of 800 px.
