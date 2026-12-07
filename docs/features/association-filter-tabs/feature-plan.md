# Feature plan: association-filter-tabs

## Request
Add a row of association filter tabs (**ALL | BCTA | BUVPA | OSUVA | PLAZAVA …**) to the "Google XLS Batch Queue" card, between the header actions (Print Selected, Add vendor, Search) and the vendor table. The tabs are built from the association codes present in the loaded vendors (Excel/Google XLS imports and manual registration), not hard-coded. Selecting a tab shows only that association's vendors; ALL shows everyone. Styling uses the app theme (selected tab = `primary` / `onPrimary`), in light and dark mode. The red outline in the screenshot is only an annotation, not a colour to use.

## Decisions (made here, so the developer does not have to guess)
| Topic | Decision |
|---|---|
| Tab source | Derived from the **loaded vendor list** (`useVendorsQuery().data`, already passed to `BatchQueue` as `vendors`): the distinct `associationCode` values, trimmed and upper-cased, sorted A→Z (`localeCompare`). ALL comes first. We do **not** use the `associations` collection (`useAssociationsQuery`), because it can hold codes with no vendors and the tabs must only show codes that have vendors. The tabs update when the list changes (import, add, edit) because they are a `useMemo` over `vendors`. |
| Missing codes | The backend rejects an empty code (`citypass-backend/functions/src/lib/validation.ts` `ASSOCIATION_CODE`, `issue-vendor.ts` requires the `associations/{code}` doc), and imports upper-case codes (`src/utils/association-sheet.ts:125`). Older or hand-edited docs can still read as `''` (`vendorFromDoc` → `str(...)`). Those vendors are grouped under a final **"No association"** tab, which only appears when at least one such vendor exists. Internal value: sentinel `'__none__'`. |
| When the tab row shows | Only when the queue shows rows or the no-match state (`list.length > 0`, not loading, no error). It is hidden in the loading, error and empty-queue states. It shows even when only one association exists, so the layout is predictable. |
| Combining with search | AND: `filtered = list ∩ association(tab) ∩ search(words)`. List order (newest first) is kept. |
| Queue count badge (`queue-count`) | Shows the **filtered count / total** whenever a filter is active (search **or** a tab other than ALL), e.g. `52 / 136`. a11y label: `52 of 136 vendors match`. With no filters it shows `136` (unchanged). This extends the badge's current search behaviour. |
| Per-tab counts | **Yes.** Each tab shows its total, e.g. `PLAZAVA 52` and `ALL 136`. Counts are per association over the **whole list**, not narrowed by the search, so they stay stable while typing. The badge gives the combined result. The tab's accessible name is `PLAZAVA, 52 vendors`. |
| Selection / Print Selected | Same rule as queue-search Amendment A: selections hidden by the tab are **kept** (they come back on ALL) but are **not printed or exported**. Print Selected (n) and the top bar's Export Print Batch send `selected ∩ visible`, meaning the current tab plus the search. The note under the buttons covers both: `N selected vendor(s) hidden by the filters won't be printed.` When only the search hides them, the existing text `… hidden by the search …` is kept unchanged, so existing tests still pass. |
| Header select-all | Acts on the visible rows only (tab + search), as it does today. Label: `Select all matching rows` whenever any filter is active. |
| Pagination | "Show more" paging (`QUEUE_PAGE_SIZE = 50`) applies to the filtered list. Changing the tab resets to the first page, as a new search does. There is no virtualisation. |
| Empty result | The tab and search have no matches (only possible with a search, since tabs only exist for codes that have vendors). Reuse `queue-no-match`, with the text `No PLAZAVA vendors match "x".` and two buttons: **Clear search** plus **Show all associations** (sets the tab to ALL). If the selected code disappears from the data (e.g. its last vendor is moved to another association by an edit), the tab falls back to ALL automatically. |
| Row expand (Edit) | Not changed by the tab. If the row being edited is hidden by a tab change, its edit session stays (`editingId` and form values are kept, as with search today). The row reappears expanded when it is visible again. If a save moves the vendor to another association, it leaves the current tab, the same as editing a name so it no longer matches the search. |
| Persistence | Component state only, like the search. It is reported up to the workspace (`queueAssociation`) so Print/Export use it, and it resets to ALL when the queue unmounts. There is no URL param, because the route stays simple and selection is not in the URL either. |
| Overflow | One row of tabs inside a horizontal `ScrollView` (`showsHorizontalScrollIndicator={false}` on native, thin scrollbar on web) at **all** widths. It does not wrap, so the sticky header keeps a fixed height. At 1440 px the typical 4–8 codes fit without scrolling. |
| Placement | Inside the sticky header (`queue-sticky-header`), below `styles.header` and above the hidden-selected note and the column `headRow`. The tabs therefore stay pinned on web while the rows scroll. |
| Semantics | Container `role="tablist"` / `accessibilityRole="tablist"` with `accessibilityLabel="Filter by association"`. Each tab has `role="tab"`, `aria-selected`, and `accessibilityState={{ selected }}`. Tabs are `Pressable`s, so on web they are focusable with Tab and activated with Enter/Space, and show the global `:focus-visible` ring from `src/global.css`. Arrow-key roving focus is **not** required (see open questions). Min height `MinTouchTarget` (44). |
| Component | A new generic `@packages/ui/Tabs` (`FilterTabs`), patterned on `SegmentedControl` (same `a11y.ts` helpers, theme via `useTheme`), so other lists can reuse it. The association-specific logic lives in a pure util. |

## Open questions
- Arrow-key navigation between tabs (full WAI-ARIA tabs pattern). This plan only requires Tab/Enter/Space. Add arrow keys later if the user asks for it.
- Should the "No association" tab ever appear in production? With the current backend it should not. It exists only for legacy docs. Confirm the label wording if it does appear.
- Should the tabs show the association **name** (e.g. a tooltip or `accessibilityHint` with `associationName`)? This plan sets the most common `associationName` for the code as the tab's `accessibilityHint`. The visible label is the code only, matching the screenshot.

## Architecture notes
- Reuses: `BatchQueue` filtering pipeline (`searchIndex`, `tokenizeQuery`, `matchesWords`); `selectedForPrint` (`src/utils/vendor-search.ts`); `VendorWorkspace` (`src/hooks/use-vendor-workspace.tsx`, the pattern of `queueSearch`/`setQueueSearch`); `SegmentedControl` a11y helpers (`packages/ui/src/SegmentedControl/a11y.ts`); theme tokens `primary`, `onPrimary`, `surfaceContainer`, `surfaceContainerHigh`, `outlineVariant`, `onSurfaceVariant`, `Radius.full`, `Spacing`, `Typography.labelMd`, `MinTouchTarget`.
- New:
  - `src/utils/association-filter.ts`: pure helpers:
    - `ALL_ASSOCIATIONS = 'all'`, `NO_ASSOCIATION = '__none__'`
    - `normalizeAssociationCode(code)` (trim + upper-case)
    - `associationKey(vendor)` (normalized code or `NO_ASSOCIATION`)
    - `associationTabs(vendors): { value, label, count, name? }[]` (ALL first, then codes sorted A→Z, then "No association" last if any)
    - `matchesAssociation(vendor, value)`
  - `packages/ui/src/Tabs/` (`Tabs.tsx`, `styles.ts`, `index.ts`): generic `FilterTabs<T extends string>` with props `options: { value; label; count?; accessibilityHint? }[]`, `value`, `onChange`, `label`, `testID` (tab testIDs are `${testID}-${value}`).

## Affected areas
- Screens: `VendorRegistrationScreen` (passes `onAssociationChange`, and `printSelected` uses the association).
- Components: `BatchQueue` (tab row, filter, count, select-all label, hidden note, no-match state, page reset); new `@packages/ui/Tabs`.
- Hooks / services / types: `use-vendor-workspace.tsx` (add `queueAssociation` and `setQueueAssociation`); `vendor-search.ts` (`selectedForPrint` gets an optional `association` argument); new `association-filter.ts`. No service or type changes.
- Navigation: `TopBar` (Export Print Batch uses the association too, and its hint text mentions filters). No route changes.
- APIs: none. No Cloud Functions or Firestore changes; no backend work.

## Dependencies and risks
- Packages: none. Native / dev build needed: **no**. Only React Native core is used (`Pressable`, `ScrollView`, `role`/`aria-selected`/`accessibilityState`, which `BatchQueueRow` already uses). No Expo SDK API is involved. Expo SDK 58 (`expo ~58.0.26`, RN 0.88.1, RNW 0.21.4). The planner could not fetch the versioned docs from this environment. Per AGENTS.md, the developer must confirm `role="tablist"`/`"tab"` and `aria-selected` output on react-native-web 0.21 against the docs (https://docs.expo.dev/versions/v58.0.0/ and the RN accessibility docs) before implementing, and the QA engineer checks the DOM.
- Risks:
  - **Print/Export scope.** The top bar computes its own `selectedForPrint`. If it is not updated, Export would include vendors hidden by the tab. Covered by AC9.
  - **Sticky header height.** The tab row adds about 52 px to the pinned header on web. Expanded rows pin under the measured `headerHeight` (Amendment C), which is measured with `onLayout`, so it adapts. QA verifies.
  - **Horizontal scroll inside a sticky element on web.** It must not create a vertical scroll container. Use a `ScrollView horizontal` with no fixed height.
  - **Dark mode contrast.** Selected uses `primary` (#A2C9FF) with `onPrimary` (#00315B) text in dark mode, and #00274A with #FFFFFF in light mode. Both are well above 4.5:1. Unselected uses `onSurfaceVariant` on `surfaceContainer`.
  - **Performance.** There are 136 vendors (and up to a few thousand later). Tabs and counts come from one `useMemo` pass (O(n)), and the filter adds one comparison per row. No concern.
  - **Offline.** Tabs come from the cached query data, so they work offline when the list is cached.

## Implementation steps
1. **Pure helpers.** Add `src/utils/association-filter.ts` (see above), with unit tests `src/utils/__tests__/association-filter.test.ts`: sort order, ALL first, de-duplication across case and whitespace (`' plazava'` and `'PLAZAVA'` are one tab), counts, "No association" only when needed, and `matchesAssociation` for ALL, a code and none.
2. **Print scope helper.** Extend `selectedForPrint(vendors, selectedIds, query, association = ALL_ASSOCIATIONS)` in `src/utils/vendor-search.ts` to AND the association. Extend `vendor-search.test.ts` (existing calls keep passing).
3. **Shared tabs component.** Add `packages/ui/src/Tabs/{Tabs.tsx,styles.ts,index.ts}`: a horizontal `ScrollView` with `role="tablist"`, and pills with `role="tab"`, `aria-selected` (web), `accessibilityState.selected`, min height 44, and `Radius.full`. Selected: bg `primary`, label and count `onPrimary`. Unselected: bg `surfaceContainer`, border `outlineVariant`, label `onSurface`, count `onSurfaceVariant`. Pressed: `surfaceContainerHigh`. The count is rendered as `labelMd` text after the label (e.g. `PLAZAVA  52`). Accessible name is `${label}, ${count} vendors`. Add `packages/ui/src/__tests__/Tabs.test.tsx` (roles, selected state, onChange only on an unselected tab, testIDs).
4. **Workspace state.** In `use-vendor-workspace.tsx`, add `queueAssociation: string` (default `'all'`) and `setQueueAssociation`, and include them in the memo value. In `VendorRegistrationScreen.printSelected`, pass `ws.queueAssociation` to `selectedForPrint`. Pass `onAssociationChange={ws.setQueueAssociation}` to `BatchQueue`.
5. **BatchQueue filtering.**
   - Add an `association` state and an `onAssociationChange?` prop. Report it through a ref and reset to ALL on unmount, mirroring `onSearchChange`.
   - Compute `tabs = useMemo(associationTabs(list))`. If the selected value is no longer in `tabs`, fall back to ALL and report it.
   - Filter by association and then by search. `filtering = words.length > 0 || association !== 'all'`.
   - Changing the tab resets `visible` to `QUEUE_PAGE_SIZE`.
   - Update `countLabel`/`countA11y`, the select-all label, and `hiddenSelectedText(count, reason: 'search' | 'filters')`.
6. **BatchQueue UI.** Render `<FilterTabs testID="association-tabs" label="Filter by association" …/>` in the sticky header between `styles.header` and the hidden-selected note, only when `list.length > 0 && !isLoading && !error`. Update the no-match state: the text names the association when a tab is selected, and a **Show all associations** button (`testID="no-match-all-associations"`) appears when the tab is not ALL. Add style `tabs` (`marginHorizontal` 0, no fixed height) to `BatchQueue/styles.ts`.
7. **Top bar.** In `TopBar.tsx`, pass `queueAssociation` to `selectedForPrint`. Change the hint `'The selected vendors are hidden by the search'` to `'The selected vendors are hidden by the filters'` when a tab is active, and keep the search wording otherwise.
8. **Component tests.** Extend `__tests__/BatchQueue.test.tsx` with fixtures that have three codes plus one blank code (see AC list), and `VendorRegistrationScreen.test.tsx` with print scope under a tab. Run `npx tsc --noEmit`, `npx expo lint`, and `npx jest`.

## Acceptance criteria
Web portal at http://localhost:8091 with the emulators (136 vendors; codes include BCTA, BUVPA, OSUVA, PLAZAVA).

**Dynamic tabs**
- AC1: Given the queue has loaded, when the officer views the Batch Queue card, then a tab row labelled "Filter by association" appears between the header actions (Print Selected / Add vendor / Search) and the table. It shows **ALL** first, then exactly the distinct association codes in the data, sorted A→Z (on the emulator: BCTA, BUVPA, OSUVA, PLAZAVA, plus any others present). No code without vendors appears.
- AC2: Rule (code). No association code is hard-coded in `BatchQueue`, `Tabs` or `association-filter.ts`. Tabs come from `associationTabs(vendors)`. A unit test feeds codes `['ZZ', 'aa ', 'AA', 'MM']` and gets `ALL, AA, MM, ZZ` with AA counting 2.
- AC3: Given a vendor is imported or added with a new association code, when the list refreshes, then a tab for that code appears without a reload. Given the last vendor of a code is edited to another association while that tab is selected, then the code's tab disappears and ALL becomes selected.
- AC4: Given a vendor whose `associationCode` is blank, then a final tab **No association** appears and lists only such vendors. With no blank codes the tab is absent (unit + component test).

**Filtering, ALL, search**
- AC5: Given ALL is selected, when the officer selects **PLAZAVA**, then only rows whose subtitle starts with `PLAZAVA ·` are listed, the PLAZAVA tab is shown as selected, and ALL is not. Selecting ALL again lists every vendor.
- AC6: Given PLAZAVA is selected, when the officer types a search term, then only PLAZAVA vendors that match the term are listed (AND). Clearing the search keeps the PLAZAVA tab. Switching to ALL keeps the search text and applies it to everyone.
- AC7: Given more than 50 vendors in a tab, then 50 rows show with "Show more (n remaining)", where n counts only that tab's (and search's) matches. Changing the tab returns to the first page.

**Counts**
- AC8: Each tab shows its total vendor count (ALL = total list, e.g. `ALL 136`, `PLAZAVA 52`). These counts do not change while typing a search. The queue count badge shows `filtered / total` (e.g. `52 / 136`, a11y "52 of 136 vendors match") when a non-ALL tab or a search is active, and the plain total (`136`) when neither is.

**Selection and printing**
- AC9: Given every vendor is selected (ALL, select-all) and the officer switches to PLAZAVA, then Print Selected reads `Print Selected (52)`, and the note `84 selected vendors hidden by the filters won't be printed.` appears. Printing, and the top bar's **Export Print Batch**, send exactly the 52 PLAZAVA cards. Switching back to ALL restores `Print Selected (136)` and removes the note.
- AC10: Given PLAZAVA is selected, then the header select-all is labelled "Select all matching rows", toggles only the PLAZAVA rows (plus search), and shows checked / mixed / unchecked based on those rows only. Selections in other tabs are not changed.
- AC11: Given only a search hides selected vendors (tab = ALL), then the note text stays `N selected vendors hidden by the search won't be printed.` (existing Amendment A tests unchanged).

**Empty state and row expand**
- AC12: Given PLAZAVA is selected and the search matches none of its vendors, then `queue-no-match` shows `No PLAZAVA vendors match "<term>".` with **Clear search** and **Show all associations**. Pressing **Show all associations** selects ALL and keeps the search.
- AC13: Given a row's editor is open and the officer switches to a tab that excludes it, when they return to a tab that includes it, then the row is still expanded with the unsaved values. Opening Edit on a row in a filtered tab works as it does in ALL.

**Theme, layout, accessibility**
- AC14: In light mode the selected tab has background `#00274A` (`primary`) and white text. In dark mode it has `#A2C9FF` with `#00315B` text. Unselected tabs use `surfaceContainer` / `outlineVariant` / `onSurface`. No red or hard-coded hex appears in `Tabs` styles (code check: colours only from `useTheme()`).
- AC15: At 360, 768, 1024 and 1440 px widths, the tab row is a single line. When it overflows (360 px, or many codes) it scrolls horizontally without page-level horizontal scroll, and nothing is clipped vertically. At 1440 px the emulator's codes fit without scrolling. On web the tab row stays pinned within the sticky queue header while rows scroll, and an expanded row still pins directly under the header.
- AC16: The DOM has `role="tablist"` with `aria-label="Filter by association"`, and each tab has `role="tab"` with `aria-selected="true"` on exactly one tab. Each tab is at least 44 px tall, reachable with Tab, activated with Enter and Space, and shows the visible focus ring.
- AC17: The tab row is not rendered in the loading, error, or empty-queue (`queue-empty`) states.

**Tests and quality gates**
- AC18: New/extended tests pass: `association-filter.test.ts`, `vendor-search.test.ts` (association arg), `packages/ui/src/__tests__/Tabs.test.tsx`, `BatchQueue.test.tsx` (AC1, AC4–AC12, AC17 at component level), and `VendorRegistrationScreen.test.tsx` (print scope under a tab). The full `npx jest` suite passes.
- AC19: `npx tsc --noEmit` and `npx expo lint` pass with no new warnings, run from `citypass-portal/`.

## Expected changed files
- `src/utils/association-filter.ts` (new)
- `src/utils/__tests__/association-filter.test.ts` (new)
- `src/utils/vendor-search.ts`
- `src/utils/__tests__/vendor-search.test.ts`
- `packages/ui/src/Tabs/Tabs.tsx` (new)
- `packages/ui/src/Tabs/styles.ts` (new)
- `packages/ui/src/Tabs/index.ts` (new)
- `packages/ui/src/__tests__/Tabs.test.tsx` (new)
- `src/hooks/use-vendor-workspace.tsx`
- `src/screens/vendors/VendorRegistration/BatchQueue/BatchQueue.tsx`
- `src/screens/vendors/VendorRegistration/BatchQueue/styles.ts`
- `src/screens/vendors/VendorRegistration/__tests__/BatchQueue.test.tsx`
- `src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`
- `src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx`
- `src/navigations/PortalNavigator/TopBar/TopBar.tsx`

No backend (`citypass-backend/`), route, `app.json`, or package changes.

## Revision 2 (user direction, 2026-12-04)
The user said: "Please remove the scrollview change it to filter dropdown, since it could be more association like 20 association."

**What changes**
- The horizontally scrolling tab row is replaced with a single **association filter dropdown**. It uses the existing `@packages/ui/SelectField` (or `Popover`, if SelectField can't serve as a compact filter) and sits in the queue's action row next to Search.
- The options are the same as the tabs had: "All associations (136)" first, then one option per code, sorted A→Z, each with its total (for example "PLAZAVA (47)"), then "No association (n)" only when such vendors exist. Each option shows the full association name when it is known.
- Everything else is unchanged:
  - the filtering logic (`association-filter.ts`) and combining with search;
  - the `filtered / total` badge;
  - "selections hidden by the filters are kept but not printed", and the visible-only select-all;
  - pagination (it resets to page 1 when the filter changes, including the automatic fallback to All when the selected code disappears; this fixes the acceptance review's minor defect 2);
  - the empty state with "Show all associations".
- `packages/ui/src/Tabs` is deleted if nothing else uses it, along with its tests. This also removes the commented-out `borderRadius` and unused import flagged by both reviews.

**Acceptance criteria**
These replace the tab-specific parts of AC1, AC14, AC15 and AC16.
- **R2-AC1:** A dropdown labelled "Filter by association" shows the current choice (e.g. "All associations" or "PLAZAVA"). Its options and counts match the data. It works with 20+ associations: the list scrolls inside the menu, and the page and action row don't grow.
- **R2-AC2:** Choosing an option filters exactly as the tabs did, so AC5–AC13 still hold. The filter resets to All when the selected code disappears, and the list goes back to page 1.
- **R2-AC3:**
  - The dropdown follows the theme tokens in light and dark.
  - It fits the action row at 360–1440 px, wrapping below the buttons on narrow screens, with no horizontal scroll.
  - Its touch target is at least 44 px.
  - It works from the keyboard (open, arrow through the options, Enter to choose, Escape to close).
  - It has proper accessible names.
- **R2-AC4:**
  - No Tabs component or tab row remains.
  - Full jest, tsc and `expo lint` pass, and `npx eslint packages/ui/src` has no new warnings.

## Revision 3 (dropdown placement, user direction, 2026-12-04)
The user said: "Follow this screenshot where the dropdown is placed."

**What changes (layout only, in `BatchQueue.tsx` / `styles.ts`)**
- The header becomes two rows. Top row (`queue-header-top`): the title, badge and subtitle on the left, and the "Filter by association" dropdown on the right, aligned to the card's right edge at the title's height (up to 360 px wide, shrinking to a 200 px minimum when the card is narrower). Second row (`queue-header-actions`): Print Selected, Add vendor, then Search filling the rest of the width.
- In compact layout (the existing rule: window < 640 px or card < 560 px), the top row stacks: the dropdown takes its own full-width line under the title/subtitle, above the buttons. Search keeps its own full-width line.
- Behaviour, options, test IDs, accessible names and the sticky header are unchanged; the dropdown stays inside `queue-sticky-header`.

**Acceptance criteria**
- **R3-AC1:** At 768 px and wider, the dropdown is in the header's top row, right of the title block, its right edge aligned with the card content's right edge, and it is not in the buttons/Search row.
- **R3-AC2:** At 360 px, the dropdown is full width, between the subtitle and the buttons.
- **R3-AC3:** No overlaps, clipping or page-level horizontal scroll at 360, 768, 1024 and 1440 px in light and dark; the filter still filters; the header (with the dropdown) stays pinned on scroll.
- **R3-AC4:** Full jest, `npx tsc --noEmit` and `npx expo lint` pass.
