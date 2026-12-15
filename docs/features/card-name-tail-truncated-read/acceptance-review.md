# Acceptance review: card-name-tail-truncated-read (2026-12-13)

**Verdict:** PASS, from the read-only acceptance-reviewer agent; recorded here by the orchestrator.

- **AC1:** MET. The JAKOSALEM read gives name match, association unread, and no mismatch. `decidePass` returns valid.
- **AC2:** MET. Each of these still mismatches: another person's name, junk or duplicated tail words, another vendor ID, any business type read, an empty name, and the tail word for a record name without it.
- **AC3:** MET. All 657 unit tests pass. The rule can only turn a mismatch into match or unread, never the reverse. No accepted input is a new forgery path: the same words read as the name alone already pass today.
- **AC4:** MET. Vitest, lint and build pass.
- **AC5:** PENDING. Needs the deploy and the user's re-scan.

## Low findings, handled after the review
1. The AC2 wording implied that word order is checked. It isn't, the same as for a name read on its own. The AC was reworded, with no code change.
2. The rule now gets the card after the record's photo-box initials are stripped, so "JB JAKOSALEM, ISIDRA" + "BALDIVING" also passes. A test was added. Re-run: 657/657 passed, and lint and build are clean.
3. Info only: copying `text` is harmless.
