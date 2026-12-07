FAIL

# Acceptance review: association-filter-tabs

Reviewer: acceptance-reviewer (read-only). Date: 2026-12-04. All checks below were run in this cycle.

Verdict: **FAIL**. One major defect is open (D1): `packages/ui/src/Tabs/styles.ts` was changed at 10:58:30, about 2.5 minutes after QA finished (`ui-test-report.md` 10:55:52, screenshots 10:55:05). The change removed the pill radius the plan requires and the alignment margin, left commented-out code, and added a new lint warning. The QA screenshots show the earlier pill-shaped tabs, so the visual evidence no longer matches the code. Every behavioural criterion is met.

## Orchestrator decisions applied
- Arrow, Home and End keys move between tabs, and only the selected tab is in the Tab order. This overrides the plan's "arrow keys not required".
- The "No association" tab collects vendors with no code.
- Each tab's accessible name includes the full association name and the vendor count. This replaces the plan's `accessibilityHint`.

## Criteria
| ID | Criterion | Status | Evidence |
|---|---|---|---|
| AC1 | Tab row placement; ALL first, then the codes A to Z | MET | `BatchQueue.tsx:413-422` (between `styles.header` and the note/headRow); `association-filter.ts:44-70`; `BatchQueue.test.tsx:485`; UI AC1, `qa-ac1-light-1440.png` |
| AC2 | No hard-coded codes; ZZ/aa /AA/MM gives ALL, AA, MM, ZZ with AA = 2 | MET | `association-filter.test.ts:23-28` (passes); grep finds codes only in comments |
| AC3 | New code adds a tab; when a selected code disappears, ALL is selected | MET (component test only) | `BatchQueue.tsx:177-185` (useMemo over `list`, render-time fallback, reported to the workspace); `BatchQueue.test.tsx:627`. Not tested end to end because it needs data writes. See D2 (the page count is not reset on fallback). |
| AC4 | "No association" tab, only when needed | MET (unit/component for presence; E2E for absence) | `association-filter.ts:67-68`; `association-filter.test.ts:30`; `BatchQueue.test.tsx:485,507,513` |
| AC5 | Selecting a tab filters; ALL restores | MET | `BatchQueue.tsx:199-207`; `BatchQueue.test.tsx:519`; UI AC5 (47/47 PLAZAVA IDs), `qa-ac5-plazava.png` |
| AC6 | Tab AND search; each keeps its value | MET | `BatchQueue.tsx:203`; `BatchQueue.test.tsx:531`; UI AC6 |
| AC7 | Paging within the tab; changing the tab resets to page 1 | MET | `BatchQueue.tsx:187-191,432-438`; `BatchQueue.test.tsx:615`; UI AC7 |
| AC8 | Per-tab counts over the whole list; badge shows filtered / total | MET | `association-filter.ts:49-50`, `BatchQueue.tsx:353-354`; `BatchQueue.test.tsx:545`; UI AC8 |
| AC9 | Print Selected and Export send only selected vendors in the current tab and search; "filters" note | MET | `vendor-search.ts:97-104`; `VendorRegistrationScreen.tsx:193`; `TopBar.tsx:47`; `vendor-search.test.ts:124`; `VendorRegistrationScreen.test.tsx:383`; UI AC9 (47 sent by both paths, note "89 … hidden by the filters"). The live data differs from the plan's example numbers. |
| AC10 | Select-all acts on the tab's rows only | MET | `BatchQueue.tsx:217-222,237`; `BatchQueue.test.tsx:577`; UI AC10 |
| AC11 | The search-only note keeps the "search" wording | MET | `BatchQueue.tsx:55-57,213`; `BatchQueue.test.tsx:560`; UI AC11 |
| AC12 | No match under a tab: "No PLAZAVA vendors match …" with Clear search and Show all associations | MET | `BatchQueue.tsx:44-49,280-299`; `BatchQueue.test.tsx:594`; UI AC12. Curly quotes match the existing search message. Accepted. |
| AC13 | An open editor survives a tab switch | MET | `editingId` lives in the parent and is untouched by the tab; `BatchQueue.test.tsx:654`; UI AC13 |
| AC14 | Theme colours; no hex in Tabs styles | MET | `Tabs.tsx:84-86,111-118` (useTheme only); `Tabs/styles.ts` has no colours; `Tabs.test.tsx:60`; UI AC14 measured light and dark. The colours are unaffected by D1. |
| AC15 | Single line, horizontal scroll, pinned in the sticky header | MET (behaviour); visual evidence predates D1 | `Tabs.tsx:91-96` (horizontal ScrollView, no fixed height); UI AC15 at 4 widths x 2 themes. The screenshots were taken before the 10:58 styles change (D1), so the current pill shape and alignment were not seen by QA. |
| AC16 | tablist/tab roles, aria-selected, 44 px, keyboard (arrow/Home/End, roving tabindex), focus ring, accessible name with full name and count | MET | `Tabs.tsx:63-80,99-123`; `association-filter.ts:90-97`; `BatchQueue.tsx:209`; `Tabs.test.tsx:29,74,80,97,109`; `association-filter.test.ts:52`; UI AC16, `qa-ac16-focus-ring.png` |
| AC17 | No tab row while loading, on error, or for an empty queue | MET (loading E2E; error and empty in component tests) | `BatchQueue.tsx:212`; `BatchQueue.test.tsx:663`; `qa-ac17-loading.png` |
| AC18 | Feature tests and the full jest suite pass | MET | `npx jest`: exit 0, 79 suites, 875 tests. The five feature suites: 144 passed. |
| AC19 | tsc and expo lint pass with no new warnings | MET as worded, with a caveat | `npx tsc --noEmit` exit 0; `npx expo lint` exit 0 with no warnings. But `npx eslint packages/ui/src/Tabs` reports a new warning (`'Radius' is defined but never used`, styles.ts:3). `expo lint` does not cover `packages/`, so the gate does not see it. See D1. |

## Checks (this cycle, from citypass-portal/)
- `npx tsc --noEmit`: exit 0
- `npx expo lint`: exit 0, no warnings
- `npx jest`: exit 0. Test Suites 79 passed / 79; Tests 875 passed / 875
- `npx eslint` on the feature's files: 0 errors, 1 warning (`packages/ui/src/Tabs/styles.ts:3`, introduced by this feature)

## Defects
1. **[major] `packages/ui/src/Tabs/styles.ts:3,15,23`. The styles were changed after QA and now differ from the plan and from the screenshots.**
   - The file's mtime is 10:58:30. The QA report and screenshots are from 10:55.
   - `borderRadius: Radius.full` is commented out (line 23). The plan (step 3) requires `Radius.full` pills, and every QA screenshot shows pills, so the tabs now render as square-cornered boxes that nobody has tested.
   - `scroll: { flexGrow: 0,  }` (line 15) has lost the negative margin its own doc comment (lines 9-13) describes, so the pills are now inset by `Spacing.xs` from the card content.
   - The change also leaves commented-out code and an unused `Radius` import (an eslint warning that `expo lint` does not catch, because it does not lint `packages/`).
   - Expected fix: restore `borderRadius: Radius.full` and the compensating negative margin (e.g. `marginHorizontal: -Spacing.xs`), or update the comment to match. Remove the commented-out line. Then QA re-captures the AC14, AC15 and AC16 screenshots from the current build.
   - If the user made this change on purpose, the planner should record the decision. Remove the dead comment and the unused import, and still re-run the visual QA.
2. **[minor] `src/screens/vendors/VendorRegistration/BatchQueue/BatchQueue.tsx:180`. Paging is not reset on fallback.** When the selected code disappears and the tab falls back to ALL, `visible` is not reset to `QUEUE_PAGE_SIZE`. The plan says "changing the tab resets to the first page", and the fallback is a tab change. Expected fix: also call `setVisible(QUEUE_PAGE_SIZE)` in the fallback branch.
3. **[minor] `docs/features/association-filter-tabs/ui-test-report.md`, BUG-1. On a 360x640 phone, the pinned header leaves about 96 px for rows.** Judged **non-blocking**:
   - The plan explicitly requires the tabs inside the sticky header at all widths, and QA confirms the pinning works.
   - Most of the lost height comes from pre-existing chrome: about 250 px of portal top bar, plus the title, buttons, search and column head. The tab row adds about 64 px.
   - No acceptance criterion is broken, and the rows are still reachable.
   - Expected follow-up (a separate ticket for the planner): below the `formTwoCol` breakpoint, either stop pinning the queue header or pin only the search and tab rows.

## Code review notes (no defect raised)
- `BatchQueue.tsx:180` calls setState during render, guarded by a condition. This is an accepted React pattern for derived-state fallback and does not loop.
- Architecture: `packages/ui/src/Tabs` imports only `@/constants/theme` and `@/hooks/use-theme`, which is allowed. The folder has `index.ts`, `styles.ts` and `Tabs.tsx`. The pure logic lives in `src/utils`. There is no backend change.
- Security: no secrets, no user input rendered as HTML, and no new network calls.
- Error handling: the existing printing try/catch is unchanged. The tab row is hidden in the loading, error and empty states.
- No `.only`, `.skip` or `console.log` in the feature files.

## Scope
Files changed after the plan was written (10:34:49) all match the plan's expected list, except:
- `src/screens/vendors/VendorRegistration/BatchQueue/index.ts`: re-exports `ASSOCIATION_TABS_LABEL`, `noMatchText` and `hiddenSelectedText` for the tests. This is a benign and necessary addition.
- `citypass-backend/functions/*-debug.log`: emulator runtime logs, not source.

Note: the whole repo is untracked (one initial commit), so scope was judged from file modification times rather than from `git diff`.
