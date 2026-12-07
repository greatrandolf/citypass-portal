# Fix report: official-id-card-backgrounds

## Fix cycle 3 (Verifier parser)

Scope: `citypass/src/utils/card-ocr.ts` (CityPass Verifier OCR parser). No changes in `citypass-portal/` source or `citypass-backend/`. Nothing committed or deployed.

### Defect: a 2-line name plus a mixed-case association is mis-split (release-review regression)

**Status: FIXED** for a 2-line name read as one ML Kit block. **Known limit (not fixed)** for a 2-line name read as two separate blocks; see below.

**Reproduction:** I added the new tests before changing the code. 21 failed. Example: `[ID, 'MARIA VICTORIA F.\nGALLARDO', 'Plaza Sugbo Vendors Association', 'BANANA CUE', footer]` gave `["MARIA VICTORIA F.", "GALLARDO", "BANANA CUE"]`. The same happened with a wrapped association, with photo initials before or after the name block, and with or without the "dolfsupreme" / "Super Admin" lines after the ID. I confirmed the expected values against a temporary copy of the parser with the lower-case filter removed (the pre-filter oracle). That copy was deleted afterwards.

**Root cause:** The mixed-case association is itself mostly lower case, so it is dropped together with the screen text. After that, only the name block (2 lines) and the business type are left. `nameLineCount` falls back to a 1-line name when fewer than 2 lines follow the first block. `restoreMixedCaseAssociation` then saw 2 lines after the name instead of 1, so it returned early and never put the association back. `splitDetails` then made "GALLARDO" the association.

**Change:** In `restoreMixedCaseAssociation` (`citypass/src/utils/card-ocr.ts`), the name is now the whole first ML Kit block when that leaves exactly one line (the business type). Otherwise it uses `nameLineCount` as before. The dropped mostly lower-case lines between the last name line and the business type are then put back, and `splitDetails` sees the same lines as before the filter. The doc comment now states both known limits. No other logic changed. I did not add a separate "nothing was dropped, so use the unfiltered lines" path: when no line is dropped, the current path already returns the unfiltered lines unchanged.

**Files changed:**
- `citypass/src/utils/card-ocr.ts` (`restoreMixedCaseAssociation` and its doc comment)
- `citypass/src/utils/__tests__/card-ocr.test.ts` (new describe "a 2-line name with a mixed-case association (fix cycle 3 regression)", 29 tests)

**Regression tests added.** Each one runs three ways: card text only, menu lines after the ID, and menu lines as one block after the ID. All pass after the fix, and all match the pre-filter oracle.

| Case | Before fix | After fix |
|---|---|---|
| 2-line name in one block + mixed-case association | FAIL x3 | PASS x3 |
| 2-line name in one block + association wrapped in one block | FAIL x3 | PASS x3 |
| 2-line name in one block + association wrapped over two blocks | FAIL x3 | PASS x3 |
| initials "MG", then the 2-line name block, then the association | FAIL x3 | PASS x3 |
| 2-line name block, then initials "MG", then the association | FAIL x3 | PASS x3 |
| "RANDOLF OMALSA\nDINI-AY" + mixed-case association | FAIL x3 | PASS x3 |
| "AMORA, CONSOLACION\nABADIANO" + mixed-case association | FAIL x3 | PASS x3 |
| 2-line name block + upper-case association (unchanged) | PASS x3 | PASS x3 |
| Known limit: 2-line name as two separate blocks + mixed-case association | PASS x3 (pins the current reading) | PASS x3 |
| 2-line name as two separate blocks + upper-case association, with menu (unchanged) | PASS | PASS |
| Known limit: upper-case association in the name block + menu before the business type | (added after the fix) | PASS |

**Known limit 1: 2-line name as two separate blocks plus a mixed-case association (not fixed, and not a safe failure).**
- Before the filter, this read name "MARIA VICTORIA F." and association "GALLARDO Plaza Sugbo Vendors Association". The client could not tell where the name ended, but the server's `compareCard` re-split moved "GALLARDO" into the name, so all three fields matched.
- Since cycle 2 it reads `["MARIA VICTORIA F.", "GALLARDO", "BANANA CUE"]`. The server cannot repair this, because the association needs at least one word. The result is a false mismatch on name and association.
- It cannot be fixed on the client without breaking the existing pinned test "between the association and the business type" (`[NAME, ASSOC, menu, TYPE]`). After the lower-case filter, the two inputs have the same line shape: one upper-case line after the name's first line, mostly lower-case lines, then the business type. Each line is in its own block in both cases.
- It is still a regression compared with before the filter. It only happens when ML Kit splits a wrapped name into two blocks and the association is stored in mixed case.
- Fixing it needs a decision outside this cycle. Options: accept the limit; or drop or relax the `[NAME, ASSOC, menu, TYPE]` requirement (the menu sits at the top of the monitor and is unlikely to be read in that slot); or change the request to send the dropped lines to the server (a plan change).

**Known limit 2: an upper-case association read in the name's block, then screen text, then the business type.** This now reads name "NAME ASSOC" and association "dolfsupreme Super Admin", which is the same as before the filter. Cycle 2 happened to read it correctly. Its shape matches the fixed regression (2-line name block, mixed-case association, business type), and the fix favours the real card reading. The same block without screen text is unchanged.

### Checks (citypass/, this cycle)

- `npx jest`: 46/46 suites, 631/631 tests passed. Before this cycle: 602 tests, plus 29 new ones.
- `npx jest src/utils/__tests__/card-ocr.test.ts`: 125/125 passed. The "screen text that is not card text" describe: 48 passed (19 existing plus 29 new).
- `npx tsc --noEmit`: exit 0, no errors.
- `npx expo lint`: exit 0, 0 warnings, 0 errors.
