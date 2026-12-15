# UI test report — duplicate-all-details (2026-12-11, web + emulators)
Workbook (synthetic): Sheet1 `(DUPA)` rows 4–6 = the same name; row 5 differs only in business type (FISH), row 6 is identical to row 4. Sheet2 `(DUPB)` = same name and details as row 4, other association.
| Check | Result | Evidence |
|---|---|---|
| AC1 same name + association, different business type | PASS | row 5 created (CEB-VND-2026-3303 DUPA FISH) |
| AC3 identical row in the same file | PASS | row 6 skipped: "matches row 4 in this file" |
| AC4 same details, other association | PASS | created (CEB-VND-2026-3304 DUPB) |
| First import | PASS | "Imported 3 vendors from 2 associations. Skipped 1 row (1 duplicate)." (dr-summary-1.png) |
| AC3 re-import | PASS | "Imported 0 … Skipped 4 rows (4 duplicates)"; row 5 matches 3303 (FISH), rows 4/6 match 3302 (dr-summary-2.png) |
Gates (run by the developer this cycle): backend test 653/653, build, lint; portal native 1306/1306, web-router 24/24, tsc, lint.
Reviews: acceptance and release reviewers could not run (weekly usage limit; resets 2026-12-13 11:00 Asia/Manila) — feature NOT complete until they pass.
