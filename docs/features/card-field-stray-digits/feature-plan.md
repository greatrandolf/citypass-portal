# Feature plan: card-field-stray-digits (2026-12-13)

## Request
Card CEB-VND-2026-0549. The record is name "JAKOSALEM, ISIDRA BALDIVING", association "PVO", business type empty, valid until Dec 13, 2027.

The scan read:

| Field | Result |
|---|---|
| Name | matches |
| Association | "BALDIVING PVO4" (mismatch) |
| Business type | matches |
| Valid until | matches |

The user asked: "since BALDIVING PVO4 includes (PVO) this should also be passed."

## Root cause
- **The name:** the boundary re-split moves "BALDIVING" back to the name, so the name matches.
- **The association:** OCR stuck a stray "4" onto "PVO". "PVO4" is only 0.75 similar to "PVO", below the 0.85 word tolerance. So:
  - the whole-field check fails;
  - the 50% association/business rule (`fieldMostlyMatches`) finds 0 of 1 words.

  Reproduced with `compareCard`: the association is `mismatch` and everything else matches.

## Change (backend `citypass-backend/functions/src/lib/printed-card.ts`)
In `fieldMostlyMatches`, used only for the association and business type, and only when the vendor ID matches, a read word also counts as a registered word when it is that word with 1–2 stray digits attached at its start or end ("PVO4", "4PVO", "PVO12"). This applies only when the registered word has no digits. The same OCR tolerance as today then applies to the letters left.

No Verifier change. Needs a backend deploy of `verifyPass`: staging first, then production on the user's approval.

## Acceptance criteria
- **AC1** The PVO4 read gives association `match`, with no mismatch on the card. `decidePass` returns valid.
- **AC2** Still a mismatch:
  - another word with digits ("ABC4" for "PVO");
  - three or more stray digits ("PVO123");
  - digits in the middle ("P4VO");
  - another vendor ID (the partial rule does not apply then).
- **AC3** A registered word that itself has digits ("ZONE 4") is compared as before.
- **AC4** No regression: all existing backend unit tests pass. Gates: `npx vitest run`, `npm run lint`, `npm run build`.
- **AC5** The user's re-scan on staging passes. This needs the user's device.

## Risks
- Low: association and business-type words become slightly more tolerant. This happens only with a matching, signed vendor ID, and only for digits, which never belong to a registered digit-free word.
