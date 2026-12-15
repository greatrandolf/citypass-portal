# Verifier: business type right above "… Mayor" is dropped

## Request (2026-12-09)
"Please fix the scanning from mobile, Keychain is the business type. But it captured and shows, Business Type as "ASSOCIATION"" (card with a 2-line association ending in "ASSOCIATION" and business type "KEYCHAIN").

## Root cause
`parseCardText` (citypass/src/utils/card-ocr.ts) always dropped the line right above the "… Mayor" title as the issuer's name. When OCR read the issuer after "Cebu City Mayor", joined it to that line, or missed it, the dropped line was the business type. The last remaining line, the association's wrapped tail "ASSOCIATION", became the business type. Reproduced with parser probes for all three orderings.

## Changes
1. Verifier (`citypass`): the line above "… Mayor" is dropped only when it is the issuer: title case (mostly lower-case letters) or the issuer's name (`ISSUER` pattern: DIONSON / ARCHIVAL with I/1/l swaps). The issuer pattern is also fixed text, so an upper-case issuer read anywhere is ignored. Needs a new APK.
2. Backend (`verifyPass`), for APKs already in the field: when the business type read is exactly the last word(s) of the recorded association, the vendor ID matches and the association matches, the business type is "unread" (not checked) instead of a mismatch, so such a genuine card is not flagged.

## Acceptance criteria
- **AC1** The Verifier reads business type "KEYCHAIN" for the reported layout in every ordering: issuer above Mayor, after Mayor, not read, joined to the Mayor line, upper case with OCR slips, in the business type's block.
- **AC2** Existing card-ocr behaviour is unchanged (the title-case issuer above Mayor is still never a detail; all existing tests pass).
- **AC3** Backend: the association's tail read as the business type gives business type "unread" and a valid scan; another business type, words not at the association's end, another vendor ID, or an association mismatch stay a mismatch; a normal read still matches.
- **AC4** Gates: Verifier jest, tsc, lint; backend vitest, lint, build.

## Risks
- The backend fallback leaves the business type unchecked for that narrow reading. A card is still checked on vendor ID, name, association and expiry.
- The issuer pattern is tied to the current issuer's name; a new issuer in title case is still handled by the case rule.
- Synthetic test data only.

## Implementation notes
- Verifier tests: describe "the business type right above … Mayor is kept" in src/utils/__tests__/card-ocr.test.ts (7 cases). Gates: jest 914/914, tsc, lint.
- Backend: `associationTailAsBusinessType` in src/lib/printed-card.ts; describe "the association's tail sent as the business type by older Verifier APKs" (4 tests). Gates: vitest 552/552, lint, build.
- UI test: not applicable (parser and server logic; no screen changes). Real-device confirmation needs the new APK.
- Fix cycle 1 (acceptance defects 1–3): removed the global `ISSUER` pattern from `FIXED_TEXT` in src/utils/card-ocr.ts (it dropped any vendor name, association or business type containing DIONSON or ARCHIVAL). New `isIssuerLine(line)`: at least 2 of NESTOR / DIONSON / ARCHIVAL with OCR O/0 and I/1/l/| slips, case-insensitive; used only for the line right above "… Mayor" (dropped when mostly lower case or `isIssuerLine`). Tests added in the same describe: "NESTOR DI0NSON ARCHIVA1" above Mayor dropped; "MARIA L. DIONSON", "PEDRO S. ARCHIVAL", "DIONSON VENDORS ASSOCIATION" and "ARCHIVAL PRINTS" above Mayor read in full (all 5 failed before the fix). Gates: jest 919/919, tsc, lint.
