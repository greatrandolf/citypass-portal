# Feature plan: queue-search

## Request (user, 2026-11-26, annotated screenshot of /vendors)
1. Make the queue header sticky: the "Google XLS Batch Queue" title + count badge, subtitle, the "Print Selected (n)" and "Add vendor" buttons, a new **search box** ("Search here"), and the table column header row (Select all · Vendor · ID & QR · Expiry · Action) stay pinned at the top of the page's scroll area while the rows scroll (web, all widths where the queue is shown).
2. Search "includes any words": typing filters the queue by words found in any field.

Also settled: the per-row **Preview** and **Upload** buttons stay removed (the user commented them out). Rows preview on press / Edit; photos are added in the row editor. Update the 5 failing tests and remove the unused `Button` import in `BatchQueueRow.tsx` accordingly; keep the row's Edit button as the accessible way to preview + edit.

## Search behavior
- Search box in the sticky header, right of the buttons (wraps below them on narrow widths), placeholder "Search here", accessible label "Search vendors", clear (×) button when non-empty, Escape clears.
- Matching: split the query on whitespace; a vendor matches when **every** word appears (case-insensitive, accent-insensitive, ignoring punctuation like commas/dots/dashes) in **any** of: vendor ID, full name, association code and name, type of business, business address, contact number (digits only, so "0917" or "0917-482" match), registered barangay, residential address, place of birth, civil status, sex, expiry date (both `YYYY-MM-DD` and the displayed "Nov 25, 2027"). Word order doesn't matter ("pearl plazava" works).
- Filtering is instant (debounce ≤150 ms), client-side over the loaded list, keeps newest-first order.
- Count badge shows "matches / total" while filtering (e.g. "12 / 135"); empty result shows "No vendors match “<query>”." with a Clear search action.
- "Select all" and "Print Selected" act on the **visible (filtered)** rows; selections of hidden rows are kept but the label says so if any are hidden (e.g. "Print Selected (5)" counts all selected). Keep it simple: select-all toggles only visible rows.
- Pagination ("Show more" at 50) applies to the filtered list; a new query resets to the first page. The preview isn't changed by searching.
- Pure matcher in `src/utils/vendor-search.ts` with unit tests.

## Sticky header
- Web: the header block (title, subtitle, buttons + search, column header row) uses `position: sticky; top: 0; zIndex` inside the page scroll area with an opaque surface background and a bottom border/shadow when stuck, so rows scroll underneath. It must coexist with the sticky ID-card preview (right column) and not overlap the top bar. Below 640 px (card layout, no column header row) the title/buttons/search block is still sticky.
- An expanded row editor scrolls normally under the sticky header.
- No horizontal overflow at 320–1440 px.

## Acceptance criteria
- **QS1:** With 135 vendors, scrolling the page keeps the queue header (title, buttons, search, column header) visible at the top of the scroll area at 1440 and 1024 px; at 375 px the title/buttons/search stay visible.
- **QS2:** Typing words from any listed field filters rows; multi-word queries require all words in any order; matching ignores case, accents and punctuation; contact matches by digits.
- **QS3:** Badge shows "x / 135" while filtering; empty state with Clear; Escape and × clear the search.
- **QS4:** Select all and Print Selected work on the filtered rows as described; Show more works on the filtered list.
- **QS5:** Row Preview/Upload buttons are absent; tests updated; lint has no warnings.
- **QS6:** `npm test`, `npx tsc --noEmit`, `npx expo lint`, web export pass; synthetic test data only.

## Amendment A (2026-11-26): printing follows the search
- **Request:** "when searching, when select all is selected, make sure only the filtered/searched items are the total selection to be printed." Screenshot: search "ciria" shows 1 / 137, but Print Selected says (137) with "136 selected vendors are hidden by the search".
- **Change:** while a search is active, Print Selected counts and prints only the selected vendors that match the search (selected ∩ filtered). Select all still checks/unchecks only the visible rows. Selections hidden by the search are kept (they come back when the search is cleared) but are not printed; the note under the buttons becomes "N selected vendors hidden by the search won't be printed." Export Print Batch (top bar) follows the same rule. With no search, behaviour is unchanged.
- **AC-A1** Search "x" with every vendor selected → Print Selected (n) where n = matching rows; printing sends exactly those n cards.
- **AC-A2** Clearing the search restores the full selection count.
- **AC-A3** Select all while searching toggles only matching rows; the header checkbox reflects the visible rows (checked / mixed / unchecked).
