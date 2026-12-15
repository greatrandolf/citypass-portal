# Release review: card-name-tail-truncated-read (2026-12-13)

**Verdict:** RELEASE READY, from the read-only release-reviewer agent; recorded by the orchestrator.

- **Gates, run this cycle:** vitest 657/657 passed. Lint and build are clean.
- **AC1–AC4:** MET.
- **AC5:** PENDING. Needs the user's re-scan after the deploy.
- **Post-review changes:** both sound. `nameTailAsAssociation` gets the card with the record's initials stripped.
- **Low finding:** the added test didn't exercise the stripping. It was replaced with `associationName: "JB BALDIVING"`, which fails without the stripping.
- **Commit hygiene:** the backend working tree holds other features' uncommitted changes. Commit only `printed-card.ts` and its test for this feature.
