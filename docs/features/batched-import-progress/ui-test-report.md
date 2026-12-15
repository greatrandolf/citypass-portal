# UI test report — batched-import-progress (2026-12-11, web + emulators)
Workbook: 25 sheets, 1,200 synthetic rows, Sheet1 = 700 rows (fake codes BTA…BTY, letters-only unique names).
| Check | Result | Evidence |
|---|---|---|
| First import | PASS | 4 batches; progress seen 0% (Batch 1 of 4) → 41% (2/4) → 74% (3/4) → 91% (4/4) → done; "Imported 1200 vendors from 25 associations. Skipped 0 rows." (bi-summary-1.png); counter +1200 |
| Progress UI | PASS | TopBar button "Importing… 41%"; bar above the queue "Batch 2 of 4 · 41%" (bi-progress-2.png); `role=progressbar`, aria-valuenow tracked |
| Monotonic, 100% only at the end | PASS | values never decreased; summary replaces the bar at completion |
| 700-row sheet | PASS | all 700 Sheet1 rows created (1,200 total, 1,200 unique names, 1,200 unique IDs) |
| Re-import same file | PASS | 4 batches again with progress; "Imported 0 vendors … Skipped 1200 rows (1200 duplicates)"; counter +0 (bi-summary-2.png) |
Mid-import failure, the 10,000-row cap and the 300-row single call are covered by unit tests (not reproduced live). The first summary read in my script was stale for pass 2 (test timing, not an app bug); pass 2 was re-run waiting for the progress bar.
