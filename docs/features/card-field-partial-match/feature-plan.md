# Feature plan: partial match for association and business type (backend)

## Request
"Please update the backend for Association, business type for atleast 50% passed not strictly same with name checking"

The Verifier reads the printed card and the backend (`verifyPass` → `compareCard` in `citypass-backend/functions/src/lib/printed-card.ts`) compares each field with the QR owner's record. The name already passes at 60% of its words (`nameMostlyMatches`). Association and business type still need the words to match strictly, so an OCR miss on one word ("PLAZA SUGBO VENDORS" for "PLAZA SUGBO VENDORS ASSOCIATION") flags the card.

## Approach
- New `fieldMostlyMatches(printed, recorded)`: true when at least 50% (`FIELD_PARTIAL_MATCH_RATIO = 0.5`) of the registered field's words of 3+ letters are found among the words read (each read word used once, same OCR word tolerance as the name check), and at least 1 such word is found. Extra read words are ignored.
- In `compareCard`, an association or business type that would be `mismatch` becomes `match` when the vendor ID matches and `fieldMostlyMatches` holds. Unread stays unread.
- The name's 60% rule then sees the relaxed association/business statuses (it requires the others to agree).
- Nothing else changes: the vendor ID and expiry date stay exact; a card with a different name still mismatches on the name, so a fake ID is still flagged.
- Deploy: `verifyPass` only, staging then prod, when the user asks.

## Files
- `citypass-backend/functions/src/lib/printed-card.ts`
- `citypass-backend/functions/test/unit/printed-card.test.ts`

## Acceptance criteria
- **AC1** Association matches when the vendor ID matches and at least 50% of the registered association's words (3+ letters) are read, e.g. "PLAZA SUGBO" for "PLAZA SUGBO VENDORS ASSOCIATION" (2 of 4).
- **AC2** Business type matches the same way, e.g. "DRY" for "DRY GOODS" (1 of 2); a one-word business type needs that word.
- **AC3** Below 50% still mismatches (e.g. 1 of 4 association words), and a field with no shared word still mismatches.
- **AC4** When the vendor ID does not match, association and business type are compared strictly as before.
- **AC5** The name's 60% rule and the strict vendor ID and expiry checks are unchanged; a card with another person's name still mismatches on the name.
- **AC6** Gates pass in `citypass-backend/functions`: unit tests, typecheck/build and lint.

## Risks
- Generic words ("VENDORS", "ASSOCIATION") are shared by many associations, so "CARBON VENDORS ASSOCIATION" vs "PLAZA SUGBO VENDORS ASSOCIATION" reaches 2 of 4 = 50% and matches. Accepted per the request: the vendor ID must match, and the name check still guards identity.
- Interplay with the name's 60% rule: once the association passes at 50%, the name rule can apply. A name read as "TESTVENDOR ALPHA B." with a different surname read on the association line ("OTHERSURNAME TEST VENDORS ASSOCIATION") now passes (2 of 3 long name words). This follows the user's earlier 60% rule ("DARODAO, ACMAD" for "DARODAO, ACMAD BUSARA" is a match); a different person's name ("RANDOLF OMALSA DINI-AY") still mismatches.
- Existing strict-behaviour tests that this request intentionally changes were updated: extra or junk words next to the record's own association/business words are now ignored, and an association with one word missing passes.

## Implementation notes
- `fieldMostlyMatches` and `FIELD_PARTIAL_MATCH_RATIO` in `printed-card.ts`; applied in `compareCard` before the name rule.
- Tests: new describe block "association and business type pass at 50% of their words" (AC1–AC5); 7 earlier tests updated to the new rule; the 40-word timing test now uses two-letter prefixes so the 1-typo OCR tolerance cannot pair unrelated synthetic words.
- Gates: `npx vitest run` 25 files / 540 tests, `npm run lint`, `npm run build`: all pass.

## Revision 2 (2026-12-09): empty business type prints as "TYPE OF BUSINESS"

### Request
"Update also the backend checking if the busintess type is empty yet. text display should also match TYPE OF BUSINESS. Although business type the client should put value before printing. just in case i'm going to do a demo empty business type from importing can still be scanned."

### Approach
- The portal prints "TYPE OF BUSINESS" (`ID_CARD_BUSINESS_PLACEHOLDER`, upper-cased) when a vendor has no business type, and the Verifier reads that line as the business type. `compareCard` now compares against the record as printed: an empty or blank business type becomes `BUSINESS_TYPE_PLACEHOLDER` = "TYPE OF BUSINESS" before any check.

### Acceptance criteria (Revision 2)
- **AC7** A vendor with an empty, blank or missing business type, scanned with a card that reads "TYPE OF BUSINESS" (including OCR misreads or a partial read at 50%), gets a business type match and, with the other fields right, a valid scan.
- **AC8** A real business type (e.g. "FISH") read for a vendor without one still mismatches, and "TYPE OF BUSINESS" read for a vendor that has a business type still mismatches.
- **AC9** Gates pass (vitest, lint, build).

Gates: vitest 25 files / 548 tests, lint, build: all pass.
