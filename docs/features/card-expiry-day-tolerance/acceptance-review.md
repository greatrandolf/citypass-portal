# Acceptance and release review: card-expiry-day-tolerance (2026-12-13)

**Verdicts:** acceptance PASS (AC1–AC4 met, AC5 pending the device re-scan) and RELEASE READY for staging. From the read-only reviewer agent; recorded by the orchestrator.

- **Safety, verified:** the pass status (`valid` / `expired` / `revoked`) comes only from the record's expiry and the signed token. A printed date can never make an expired pass valid.
- **The updated existing test "t":** legitimate. 11-25 for 11-24 is the requested tolerance. 11-23 (earlier day) and 11-14 (other tens digit) still mismatch.

## Minor findings, fixed after the review
1. The `compareCard` doc comment said the expiry must be equal. It now describes the tolerance.
2. `expiryMostlyMatches` now also requires real dates (`isIsoDate`). A test was added: 2027-11-31 is rejected.
3. Test "t" was renamed to match the new rule.
