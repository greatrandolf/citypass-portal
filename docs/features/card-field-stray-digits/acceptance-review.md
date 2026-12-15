# Acceptance and release review: card-field-stray-digits (2026-12-13)

**Verdicts:** acceptance PASS, release RELEASE READY for staging. From the read-only reviewer agent; recorded by the orchestrator.

- **AC1:** MET. "BALDIVING PVO4" gives association match and no mismatch. `decidePass` returns valid.
- **AC2:** MET. "ABC4", "PVO123", "P4VO", another vendor ID and other edge cases still mismatch.
- **AC3:** MET. A registered word with digits is compared as before.
- **AC4:** MET. vitest 662/662 passed. Lint and build are clean.
- **AC5:** PENDING. Needs the device re-scan on staging.
- **Forgery and regex safety:** confirmed. No ReDoS; the matching is linear, with bounded digit runs.

## Low findings, fixed after the review (re-run: 662/662, lint and build clean)
1. Greedy pairing could let the new tolerance take a word an exact pairing needed. Now matched in two passes: exact pairs first, stray-digit removal only on what is left.
2. Up to 4 digits split over both ends were accepted. Now capped at 2 in total. Tests added: "12PVO34" mismatches, "4PVO4" matches, and the two-pass case.
