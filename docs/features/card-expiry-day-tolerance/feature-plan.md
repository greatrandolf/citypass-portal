# Feature plan: card-expiry-day-tolerance (2026-12-13)

## Request
Database Valid Until: Dec 13, 2027. The scan read "Dec 19, 2027", which should be considered passed.

The user's acceptance rule:
- **Month:** must match (Dec).
- **Year:** must match (2027).
- **Day:** the scanned day (19) is at least the database day (13), and both share the same tens digit (1x). OCR misread the last digit.

## Today
`compareCard` requires the printed expiry to equal the record exactly, so the expiry is a `mismatch`.

## Change (backend `citypass-backend/functions/src/lib/printed-card.ts`, `compareCard`)
`expiryMostlyMatches(printed, recorded)` passes the expiry when all of these hold:
- the vendor ID matches, as for the other partial rules;
- the year and the month are equal;
- the day has the same tens digit (`floor(day / 10)`);
- the scanned day ≥ the database day.

Otherwise the expiry is judged as today.

**Safety:** the pass status (valid, expired, expiring) is always computed from the database expiry, never the printed one. So this tolerance never changes whether a pass is valid. It only stops an OCR digit slip from flagging the card as tampered.

No Verifier change. Needs a `verifyPass` deploy: staging, then production on the user's approval.

## Acceptance criteria
- **AC1** Record 2027-12-13 and scan 2027-12-19 give expiry `match`, the card has no mismatch, and `decidePass` returns valid. Also 2027-12-13 itself, and 2027-12-10 against record 2027-12-10.
- **AC2** Still a mismatch:
  - a day below the database day (2027-12-11);
  - another tens digit (2027-12-23, 2027-12-03);
  - another month (2027-11-19);
  - another year (2028-12-19);
  - another vendor ID.
- **AC3** An unread expiry stays `unread`. The pass status is still decided from the database expiry, for an expired record as well.
- **AC4** No regression: all backend unit tests pass. Gates: `npx vitest run`, `npm run lint`, `npm run build`.
- **AC5** The user's re-scan on staging passes. This needs the user's device.
