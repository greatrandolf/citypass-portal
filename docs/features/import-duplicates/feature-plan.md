# Feature plan: show import duplicates in red

- **Date:** 2026-11-26
- **Request:** "verify if the import xls will accumulate more only not replacing the entire data? then show red row if duplicated?"
- **User decision:** duplicates stay out of the database; after an import, list each skipped duplicate in red with the existing vendor it matches.

## Verified behaviour (no change)
- `importVendors` only creates new vendor docs (`tx.create` with the next IDs from the year counter). No function deletes or overwrites vendors; associations are upserted (name refreshed), never removed.
- Duplicate rule: same name (case/space-insensitive) and association, unless both have different dates of birth. Duplicates are skipped with reason "Already registered…". Emulator test "re-importing the same rows adds no vendors (AI3)" passes (175/175 on 2026-11-26). The current local data has 136 vendors and no duplicate groups.

## Design
- **Backend:** the duplicate outcome carries what it matched.
  - `store.ts` `IssueOutcome` duplicate → `{ kind: "duplicate"; matchId: string | null }`: the ID of the stored vendor it matched, or null when it matched an earlier row in the same file (then also return that row's ref: `matchRow?: { sheet, row }`).
  - `SkippedRow` gains optional `duplicateOf?: { id: string | null; fullName: string; sheet?: string; row?: number }` and `fullName` of the skipped row (the name from the sheet, for display). Only set for duplicate skips. `issueVendor` behaviour/error unchanged.
  - The portal DTO/types mirror the new optional fields; older responses without them still render.
- **Portal `ImportSummary`:**
  - When the result has duplicates, show a "Duplicates (N)" group that is **visible without expanding** details, styled as red rows: error-container background, error-coloured left border/text, one row per duplicate: name · "Sheet, row R" · "matches CEB-VND-… (Name)" or "matches row R in this file". Each row with a matched ID has a "View" link to `/vendors/<id>` (or selects it in the queue / preview — reuse `showVendor`).
  - The other skipped reasons stay in "Skipped rows" under Show details. Summary message adds "N duplicates" when > 0.
  - Accessible: group has a header; rows are text, not colour-only (the word "Duplicate" is shown).

## Acceptance criteria
- **AC1** Importing a file whose rows already exist adds no vendors; existing vendors are unchanged; the queue count stays the same (verified by emulator test and in the browser).
- **AC2** Importing a file with new rows adds only those rows; previously stored vendors remain (count = old + new).
- **AC3** After an import with duplicates, a red "Duplicates (N)" list shows immediately with name, sheet/row and the matched vendor ID (or "row R in this file").
- **AC4** "View" on a duplicate opens/previews the matched existing vendor.
- **AC5** Light and dark mode readable; no overflow at 320 px.
- **AC6** Backend unit + emulator tests for `duplicateOf` (stored match and in-file match); portal tests for the red list; all tests, typecheck, lint pass in both packages.
