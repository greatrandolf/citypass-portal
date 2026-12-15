# UI test report — association-title-formats (2026-12-11, web + emulators)
Workbook: four sheets titled `(SAVE-A) SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION`, `(CCSACTA-VA) CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION`, `NAMASAJO`, `(FFVA)`; 5 synthetic vendors. Before import, `associations/FFVA` existed as "FRUIT FRESH VENDORS ASSOC"; the other three did not exist.
| Check | Result | Evidence |
|---|---|---|
| Import via "Import Google XLS" | PASS | "Imported 5 vendors from 4 associations. Skipped 0 rows. 0 warnings." (at-summary.png) |
| SAVE-A | PASS | association created with the full name incl. " - ASSOCIATION"; 2 vendors |
| CCSACTA-VA | PASS | created with full name; 1 vendor |
| NAMASAJO (one word) | PASS | code = name = NAMASAJO; 1 vendor |
| FFVA (code only, existing) | PASS | name kept "FRUIT FRESH VENDORS ASSOC"; the vendor's associationName is the stored name, not "FFVA" |
| Association filter | PASS | lists SAVE-A (2), CCSACTA-VA (1), NAMASAJO (1), FFVA (1) with names (at-filter.png) |
