# Test report: verifier-any-field-match

**Verdict: PASS.** 22 of the 23 acceptance criteria pass. AC23 passes except for "nothing is deployed", which QA cannot check in production. No defects were found.

This is a backend-only change, so no simulator, browser or screenshots were used. The test surface is the `verifyPass` callable.

## Environment

- Date: 2026-12-04
- Firebase emulators that were already running: Functions 127.0.0.1:5001, Firestore 127.0.0.1:8080, Auth 127.0.0.1:9099. Region `asia-southeast1`, project ID `citypass-29c3b`.
- Client: Firebase client SDK connected to the emulators, signed in as a temporary inspector.
- Safety: the scripts exit unless all three hosts are 127.0.0.1, and they block any other network connection. Production was not called.

## Checks run

| Check | Result |
|---|---|
| `npm run lint` | Pass |
| `npm run build` | Pass |
| `npm test` | Pass: 375 tests in 17 files |
| `verifyPass` calls on the emulator | 46 of 46 gave the expected result |
| Comparison sweep on the 136 local vendors | 40,800 random readings and 18,360 vendor pairs; no regression |

- **New build confirmed.** The emulator accepted a card with the name in the association slot (`valid`). The code from before this feature reports a name mismatch for the same card.
- **"Before"** below means a copy of `printed-card.ts` saved before this feature. Every emulator case was also run through it.
- **The sweep** calls the built `compareCard` directly, not the callable.

## Results

Text statuses are in name, association, business type order. M = match, X = mismatch, - = unread. Vendors A to D are existing emulator vendors.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | PASS | Emulator, vendor A: M M -, `valid`. Before: X M -. |
| AC2 | PASS | Emulator, vendor A: the last name word after the association, and a mixed order, both gave M M M. Before: mismatch. |
| AC3 | PASS | Emulator, vendor A: name and association swapped gave M M M. |
| AC4 | PASS | Emulator, vendor A: a typo in a long word matched in its own slot and in the wrong slot. |
| AC5 | PASS | Emulator, vendor A: another vendor's name gave `id-mismatch` with `ownerStatus`, in the name slot and in the association slot. See observation 1. |
| AC6 | PASS | Emulator, vendor A: a dropped middle initial matched. A missing surname gave X M M. A missing long association word gave M X M. |
| AC7 | PASS | Emulator, vendor A: an extra `X` after the association matched, and an extra word before the business type was a mismatch. `FISH BANANA CUE` was a mismatch in a direct call to `compareCard`. |
| AC8 | PASS | Emulator, vendor A: mismatch. Sweep: mismatch for all 136 vendors. |
| AC9 | PASS | Emulator, vendor A: one wrong letter in a short name word matched in both slots. The exact `CRUS` / `CRUZ` case is a passing unit test. |
| AC10 | PASS | Emulator, vendor B: one wrong letter in a 3-letter word matched in its own slot and was a mismatch when the name was in the association slot. |
| AC11 | PASS | Emulator, vendor C: a surname two edits away was a name mismatch. Vendor A: a different middle initial gave the same result as before. `REYNA` / `REYES` is a passing unit test. |
| AC12 | PASS | Emulator, vendors A and D: joined and split words matched, with and without a typo. The exact `DELACRUZ` cases are passing unit tests. |
| AC13 | PASS | Emulator, vendor A: a 4-word join, a join across two fields, and an initial joined with a typo in the wrong slot were all mismatches. Code read: joins cover two or three words of one field, with the D2 guard. |
| AC14 | PASS | Emulator, vendor A: M M - with the business type unread; - M - with only the association read plus business words; X M - with the surname missing. |
| AC15 | PASS | Emulator, vendor A: only the vendor ID sent gave a vendor ID match and four unread fields. |
| AC16 | PASS | Sweep: in 40,800 readings, no field that matched before became a mismatch. Unit test u passes. |
| AC17 | PASS | Sweep: every reading whose result changed is now fully accepted (6,519 readings); all the others are identical to before. The existing tests in `printed-card.test.ts` are unchanged and pass. |
| AC18 | PASS | Emulator, vendor A: the owner's initials were ignored in the name and business type slots. Another vendor's name with its own initials was a mismatch. |
| AC19 | PASS | Emulator, vendor A: with matching text in swapped slots, another vendor ID and an expiry one day off were each a mismatch. |
| AC20 | PASS | Direct calls with synthetic records: 40 words and 279 characters were accepted; 41 words and 319 characters kept the earlier result. The long-record and 40-word timing tests pass (under 100 ms). |
| AC21 | PASS | All 46 new `scans` documents were read back. `fieldChecks` held only `field` and `status`, and no document held printed text. |
| AC22 | PASS (code check) | `CardChecks.tsx` is unchanged (last modified 30 November), and `valueOf` uses `owner[field]` for matched text fields. Not viewed in the app; the criterion asks for a code check. |
| AC23 | PASS, deployment NOT TESTED | Lint, build and tests pass. No file in `citypass/src/` or `citypass-portal/src/` changed since the feature started. QA deployed nothing, but did not check production. |

## Defects

None.

## Observations

1. **Two pairs of similar names are accepted, as before this feature.** In 2 of 18,360 vendor pairs, another vendor's name on the owner's card (with the owner's ID, association and business type) is accepted. The earlier code accepts the same number. The cause is the existing 0.85 similarity tolerance, which D5 keeps. No vendor's whole card was accepted for another vendor.
2. **Generated files in `citypass/android/` changed during the test.** They are Gradle build output from another process, not from this feature or from QA.

## Not tested

- Production, and whether anything is deployed there.
- The scanner app with a real card and camera.
- Revoked or expired vendors, and vendors without an association (D3), on the emulator: the local data has none. Unit tests cover them.
- `npm run test:emulator`. It starts a second set of emulators, and the plan makes it optional.

## Clean-up

The temporary inspector and its 46 scan documents were deleted. Counts and checksums of vendors, officers, scans, counters, associations and Auth accounts were identical before and after.

## Scripts

Run with `tsx` and the three emulator host variables set. They are temporary and not in the repository:

- `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-anyfield/run.cjs` (emulator calls)
- `/private/tmp/claude-502/-Users-fullscale-Desktop-cp-agents/f85d73e4-34b7-4f71-bdc4-1ce93e3c1122/scratchpad/qa-anyfield/sweep.cjs` (comparison sweep)
