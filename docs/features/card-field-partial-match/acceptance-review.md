# Acceptance review: card-field-partial-match

## Cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC1 association at 50% | MET | `partly()` in `compareCard` + `fieldMostlyMatches`; test AC1 ("PLAZA SUGBO" → match) |
| AC2 business type at 50% | MET | test AC2 (DRY / GOODS match "DRY GOODS"; FISH vs MEAT) |
| AC3 under 50% / no shared word → mismatch | MET | test AC3; `found >= 1`; words under 3 letters excluded |
| AC4 other vendor ID → strict | MET | `vendorId === "match"` guard; test AC4 |
| AC5 name rule, ID, expiry unchanged | MET | test AC5 and the decidePass "stranger" case (different person → id-mismatch) |
| AC6 gates | MET | vitest 25 files / 540 tests, lint, build |

Security: partial matching only with a matching vendor ID; unread stays unread; updated older tests reflect the requested rule.

Low notes (accepted, reported to the user):
1. Generic words can carry 50% ("CARBON VENDORS ASSOCIATION" for "PLAZA SUGBO VENDORS ASSOCIATION"). Possible tightening: don't count VENDORS / ASSOCIATION / MARKET.
2. The existing 1-typo OCR tolerance on 4+ letter words also applies to one-word business types ("DISH" for "FISH"). Pre-existing.
3. Documented interplay with the 60% name rule (a different surname read on the association line can pass); a wholly different name still fails.

## Revision 2, cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC7 empty business type matches TYPE OF BUSINESS | MET | `BUSINESS_TYPE_PLACEHOLDER`, `withPrintedPlaceholders` first in `compareCard`; tests for undefined / "" / blank, OCR misreads, partial read; decidePass valid |
| AC8 real business type or placeholder in the wrong case still mismatches | MET | "FISH" for no business type, and "TYPE OF BUSINESS" for "DRY GOODS": mismatch |
| AC9 gates | MET | vitest 25 files / 548 tests, lint, build |

Cross-checks: the portal prints exactly "TYPE OF BUSINESS"; the Verifier OCR keeps that line as the business type.
