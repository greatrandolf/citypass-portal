# Acceptance review: verifier-business-type-before-mayor

## Cycle 1 (2026-12-09): FAIL

Gates all pass (Verifier jest 914/914, tsc, lint; backend vitest 552/552, lint, build). Root cause confirmed by the reviewer's own probe (old parser gives "ASSOCIATION" when the issuer is read after Mayor, missed, or joined; new parser gives "KEYCHAIN").

| AC | Status |
|---|---|
| AC1 | MET |
| AC2 | NOT MET (defect 1) |
| AC3 | MET (fallback only "unread" for the association's exact tail with matching vendor ID and association) |
| AC4 | MET |

Defects:
1. [major] card-ocr.ts: `ISSUER` (DIONSON or ARCHIVAL, either word) is global fixed text, so a vendor name or association containing either surname is dropped anywhere ("MARIA L. DIONSON" → name read as the association). Fix: remove from FIXED_TEXT; treat a line as the issuer only in the footer position and only when it has at least 2 of NESTOR / DIONSON / ARCHIVAL with OCR slips; add tests for a name and an association containing DIONSON.
2. [minor] The pattern only allows I slips; "NESTOR DI0NSON ARCHIVA1" above Mayor is no longer dropped. Fix: allow O/0, L/1/I swaps (covered by the 2-word rule).
3. [minor] A business type containing ARCHIVAL or DIONSON right above Mayor is dropped (covered by fix 1).

## Cycle 2 (2026-12-09): PASS

Gates: Verifier jest 919/919, tsc, lint; backend vitest 552/552, lint, build.

| AC | Status |
|---|---|
| AC1 | MET (6 orderings plus probe variants: "SR.", "DIONSON ARCHIVAL", OCR slips) |
| AC2 | MET (title-case issuer still dropped; no issuer pattern in FIXED_TEXT) |
| AC3 | MET |
| AC4 | MET |

Cycle 1 defects D1–D3 fixed. Remaining minor, non-blocking: a business type with 2 of the issuer's 3 words right above Mayor is dropped; an upper-case issuer read away from the Mayor line is still read as a detail (pre-existing); a title-case business type above Mayor is dropped (cards print upper case).
