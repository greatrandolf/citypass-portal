# Feature plan: card-name-tail-truncated-read (2026-12-13)

## Request
The user's scan of card CEB-VND-2026-0549. The record is name "JAKOSALEM, ISIDRA BALDIVING", association "PVO", business type empty (printed "TYPE OF BUSINESS"), valid until Dec 13, 2027. The scan result was name "JAKOSALEM, ISIDRA", association "BALDIVING", business type not read, valid until not read. The user asked: "is it possible to consider full name is read even if the other field name belong to association? this is passed supposedly".

## Root cause
The phone's text reader saw only the top of the card: the name's two lines, and nothing from "PVO" down, including the Valid Until line. OCR gives no font size, so the Verifier takes the first line as the name and the next line as the association.

The server's boundary re-split (`textStatuses`) and word check (`poolCheck`) cannot fix this:
- The re-split keeps every read field non-empty, so "BALDIVING" cannot move wholly into the name.
- The word check requires every record word of a read field ("PVO") to be read.

So the name mismatches, and the association "BALDIVING" mismatches "PVO". A full read of this card is already handled: the re-split covers it, and the empty business type is printed as the placeholder. This was checked with `compareCard` on the full-card readings.

## Change (backend `citypass-backend/functions/src/lib/printed-card.ts`, `compareCard`)
A new rule, `nameTailAsAssociation`. It applies when all of these hold:
- the vendor ID matches;
- the name and the association were read and the business type was not, meaning the read stopped after the association;
- the association's words are the record name's own words missing from the name read (`movedWordsBelong`);
- the name read plus the association's words match the record's name (`textMatches`).

Then the name is `match` and the association is `unread`: it was never actually read. The expiry and the vendor ID are judged as before.

No Verifier change, so no new APK is needed. It needs a backend deploy, of `verifyPass` only, to staging and then production, after the user approves.

## Acceptance criteria
- **AC1** The JAKOSALEM read (vendor ID matching, name "JAKOSALEM, ISIDRA", association "BALDIVING", business type and expiry not sent) gives name `match`, association `unread`, business type `unread`, and no mismatch. `decidePass` returns valid for an unexpired card.
- **AC2** Still a mismatch:
  - association words that are not the record name's missing words ("BALDIVING" for a name without it, or a word not in the record's name). "PVO" read as the association while the name is cut short is judged by the existing rules, not this one (it passes on the 60% name rule);
  - another vendor ID;
  - a business type also read (the read did not stop there);
  - another person's name (words not in the record's name). Word order within the name is not checked, as for a name read on its own.
- **AC3** No regression: all existing `printed-card` unit tests pass unchanged, including the wrapped-name, any-slot, partial-match and placeholder cases.
- **AC4** Gates: backend `npm test` (vitest unit), `npm run lint` (tsc), `npm run build`.
- **AC5** After the user-approved deploy, the user's re-scan of CEB-VND-2026-0549 passes. This needs the user's device.

## Risks
- **Weaker check:** the association is not checked on such a scan, because it was not read. This is the same "unread" treatment as other unread fields. The vendor ID must match, and the name words must be the record's own.
