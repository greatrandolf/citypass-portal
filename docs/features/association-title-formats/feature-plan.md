# Feature plan: association-title-formats

## Request
Vendor-list import skips sheets whose association title is `(SAVE-A) … - ASSOCIATION`, `(CCSACTA-VA) … - VENDORS ASSOCIATION`, `NAMASAJO` or `(FFVA)` ("no code detected"). Accept dashed codes, code-only titles and one-word titles end to end (portal parser, backend validation, display, verifier).

## Open questions
- Parenthesised codes with spaces, e.g. `(SAVE A)`: out of scope. They stay skipped with the new `noCode` reason (decided).
- A code-only title for an association that does not exist yet stores name = code. An officer can rename it later. Is that acceptable? (Assumed yes.)

## Architecture notes
- Code rule (portal and backend, same pattern): `^[A-Z0-9](?:[A-Z0-9-]{0,18}[A-Z0-9])?$` and no `--`. Max 20 characters, no leading or trailing dash. Input is upper-cased first.
- Title forms in `findLayout`. Pass 1 scans every cell above the header and takes the first `(CODE) NAME` or `(CODE)`. Pass 2 runs only when pass 1 finds nothing. It uses the first non-blank cell above the header only if that cell is a single token that is a valid code, contains at least one letter and is not an `EMPTY_MARKERS` value. Then code = name = that token, upper-cased.
- Name: `cleanText` of the text after `)`, with one leading `-`, `–` or `:` separator stripped. Internal ` - ` is kept as written. An empty name means a code-only title, so name = code.
- Code-only rule (backend, no API change). An association entry whose `name === code` is a placeholder. `upsertAssociations` creates the doc with that name if it is missing, but never overwrites an existing name with it. It returns the effective name per code. Imported vendors' `associationName` and the response `associations` use those effective names, not the placeholder.
- Firestore doc IDs allow `-`. No security-rules change, because rules do not pattern-check codes. Vendor IDs (`CEB-VND-…`) do not contain the code.
- Verifier (`citypass/`) compares the printed association NAME through `normalizeCardText`, which turns non-alphanumerics into spaces on both sides. Dashes are therefore neutral, and no change is expected in `citypass/`.
- No Expo or React Native API is involved, so no versioned-docs dependency.

## Affected areas
- Screens: none structurally. The import result, add-vendor form, association filter tabs, queue subtitle and ID card preview only render codes.
- Hooks / services / types: `src/utils/association-sheet.ts` (TITLE, `parseAssociationTitle`, `findLayout`, `SHEET_SKIP_REASONS`); `src/utils/id-card-html.ts` (`titleCase` keepUpper must compare bare forms, so `SAVE-A` → `SAVEA`, otherwise the code is shown as "Save-A").
- APIs: `lib/validation.ts` `ASSOCIATION_CODE` (issueVendor, updateVendor, importVendors); `vendors/import-vendors.ts` (`readAssociations` error text, `upsertAssociations`, vendor `associationName`).

## Dependencies and risks
- Packages: none. Native / dev build needed: no.
- Risk: pass 2 takes a stray cell as a title. Mitigation: only the first non-blank cell, single token, must contain a letter, and `(CODE)` titles take priority.
- Risk: the portal and backend regexes drift apart. Mitigation: identical test vectors on both sides.
- Risk: `titleCase` keepUpper regression for plain codes. Existing tests must still pass.

## Implementation steps
1. Backend: widen `ASSOCIATION_CODE` and add the no-`--` check (export an `isAssociationCode` helper). Update the `readAssociations` message to "letters/digits/inner dashes, max 20". Add unit tests in `test/unit/validation.test.ts`.
2. Backend: `upsertAssociations` uses the placeholder rule above and returns `Map<code, name>`. `importVendors` uses it for vendor `associationName` and the returned `associations`. Add unit tests with a fake Firestore or the emulator.
3. Portal: new TITLE `^\(([A-Za-z0-9-]+)\)\s*(.*)$`, the code rule, separator strip and the code-only form in `parseAssociationTitle`. Add `parseOneWordTitle` and the two-pass `findLayout`.
4. Portal: `SHEET_SKIP_REASONS.noTitle` → 'No association title above the header row. Use "(CODE) NAME", "(CODE)" or a one-word code such as "NAMASAJO"'. Add `noCode`: 'Title has no association code. Write it as "(CODE) NAME"', used when the first cell above the header is multi-word text and no `(CODE)` exists. Update the file header comment.
5. Portal: `titleCase` normalises keepUpper entries to bare alphanumerics before comparing.
6. Tests: `association-sheet.test.ts`, `id-card-html.test.ts`, `association-filter.test.ts` (dashed key) and `printed-card.test.ts` (dashed name and code still match).
7. Browser check (web): import a workbook with the four example sheets in the portal and verify the results.

## Acceptance criteria
- AC1: `parseAssociationTitle` returns `{SAVE-A, "SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION"}`, `{CCSACTA-VA, "CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION"}` and `{FFVA, "FFVA"}`. A sheet whose only title cell is `NAMASAJO` parses to `{NAMASAJO, "NAMASAJO"}`.
- AC2: Rejected: `(-AB)`, `(AB-)`, `(A--B)`, `(SAVE A)`, a 21-character code, and pass-2 cells `2024`, `N/A`, a date, `LIST OF MEMBERS`. A sheet whose first cell above the header is `LIST OF MEMBERS` and has no `(CODE)` is skipped with `noCode`. A sheet with nothing above the header is skipped with the new `noTitle` text.
- AC3: When a sheet has a `(CODE) NAME` cell below a one-word cell, the `(CODE)` title wins.
- AC4: Given a workbook with the four example sheets, when it is imported in the browser (web), then vendors are created under SAVE-A, CCSACTA-VA, NAMASAJO and FFVA, `associations/{code}` docs exist for all four, and no sheet is reported as skipped.
- AC5: Given `associations/FFVA` with name "FRUIT FRESH VENDORS ASSOC", when a sheet titled `(FFVA)` is imported, then the doc name is unchanged and the new vendors' `associationName` is "FRUIT FRESH VENDORS ASSOC". A real name (`(FFVA) NEW NAME`) still refreshes the stored name.
- AC6: issueVendor and updateVendor accept `associationCode: "save-a"` (stored as `SAVE-A`) and reject `SAVE--A` and `-SAVE`.
- AC7: The add-vendor association select, the association filter tab (`SAVE-A`, count correct), the queue subtitle (`SAVE-A · <business>`) and the ID card show `SAVE-A` in upper case. The card terms read "(SAVE-A)" and "the SAVE-A officers".
- AC8: Verifier: `printed-card` matching passes for a vendor whose association is `SAVE-A` / "SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION" when OCR reads the card text with or without the dash.
- AC9: Gates pass. Portal: native and web-router jest, `npx tsc --noEmit`, `npx expo lint`. Backend: `npm test`, `npm run build`, `npm run lint`. `citypass/`: jest, only if touched.

## Expected changed files
- citypass-portal/src/utils/association-sheet.ts
- citypass-portal/src/utils/id-card-html.ts
- citypass-portal/src/utils/__tests__/association-sheet.test.ts
- citypass-portal/src/utils/__tests__/id-card-html.test.ts
- citypass-portal/src/utils/__tests__/association-filter.test.ts
- citypass-backend/functions/src/lib/validation.ts
- citypass-backend/functions/src/vendors/import-vendors.ts
- citypass-backend/functions/test/unit/validation.test.ts
- citypass-backend/functions/test/unit/printed-card.test.ts
- citypass-backend/functions/test/unit/import-vendors.test.ts (new, or the existing import test file)
