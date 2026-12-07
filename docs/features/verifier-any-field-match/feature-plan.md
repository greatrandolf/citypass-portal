# Feature plan: verifier-any-field-match

## Request

When the CityPass Verifier (scanner app, `citypass/`) reads a printed ID card, OCR sometimes puts a
word in the wrong slot. For example, the vendor's name is read into the association slot, and the
officer sees "Does not match". Change the server comparison (`compareCard` in
`citypass-backend/functions/src/lib/printed-card.ts`) so that name, association and business type
form one pool of words. When all scanned words belong to the account and none is missing, the text
fields match, whatever slot the words were read into. Otherwise the existing comparison decides, as
before this feature (D5). `vendorId` and `expiryDate` stay strict.

The server is authoritative. The scanner app only sends the OCR text. This is a backend-only change:
it needs no scanner or portal code change and no new APK.

## Decisions

- **D1: Q1 is decided as "Strict + typo tolerance" (the user's decision).** The word pool itself is
  strict: every word must be accounted for. What happens when the pool fails is decided by D5. Word
  matching is widened in two ways, defined exactly under "The rule":
  1. **Typo tolerance.** Two words match if they are equal, or similarity ≥ 0.85, or both are 4 or
     more characters long and their Levenshtein distance is ≤ 1. So `CRUS` matches `CRUZ`. Words
     shorter than 4 characters still need an exact match or similarity ≥ 0.85.
  2. **Joined and split words.** One scanned word may match two adjacent record words joined
     (`DELACRUZ` for `DELA CRUZ`). Two adjacent scanned words may match one record word
     (`DELA CRUZ` read for the record `DELACRUZ`).

  Junk, missing and different words fail the pool check.
- **D2: Safety guard on joins and splits (added by the planner, within D1).** Joined or split text
  is compared with the same word rule as in D1. It must also satisfy one more condition: the edit
  distance between the two compared texts must be smaller than the length of the shortest part
  being joined.

  The aim is that the tolerance of a join never covers a whole missing or extra word in the pool
  check. A join with a one-letter part must therefore be exact: `FGALLARDO` is accepted for
  `F GALLARDO`, but `FGALLARD0` is not. Real joins and splits of longer words keep one typo, such as
  `DELACRUS` for `DELA CRUZ`.
- **D4: Joins and splits cover two or three adjacent words.** `DE LA CRUZ` is a common surname and
  `DELACRUZ` passes today. Wherever "The rule" describes an adjacent pair, an adjacent run of three
  words in the same field is allowed too, with the same D2 guard (the edit distance must be smaller
  than the shortest part). Try pairs before triples. Runs of four or more are not joined.
- **D3: Q2 is noted, out of scope.** In some cases the record has no association (or no business
  type), but the scanner read text into that slot, and all of that text is the owner's other words.
  The pool passes, so that field is `match`. `CardChecks` then shows the read text with a check
  mark, because the owner value is `""`. Example: "Association: ✓ SANTOS" for a record with name
  "MARIA SANTOS" and no association. The verdict is correct. This is a known display quirk and is
  not changed in this feature.

- **D5: When the pool fails, today's result is kept (the user's decision). This replaces the earlier
  part of D1 that said a failed pool never reports all-match.** If the pool check fails or is skipped,
  `compareCard` returns the existing `textStatuses` result unchanged. Nothing is forced to `mismatch`,
  so the pool can only turn a mismatch into a match. Reason: simulated OCR errors on the 136 local
  vendors. With the strict rule, a dropped middle initial rejected 100% of genuine cards (19% before
  this feature), and one misread letter rejected 2.8% (0.5% before).

## Open questions

- None. Q1 is decided (D1, D2 and D5). Q2 is accepted as a known quirk (D3).

## Architecture notes

- **Reuses (all in `printed-card.ts`):** `normalizeCardText`, `words`, `levenshtein`, `similarity`,
  `TEXT_MATCH_THRESHOLD`, `stripRecordInitials`, `textStatuses` (logic unchanged, used as the
  fallback; exported for the test of D5), `MAX_RESPLIT_WORDS` and `MAX_RESPLIT_CHARS`.
- **New, all private in `printed-card.ts`:**
  - `POOL_TYPO_MIN_LENGTH = 4` and `POOL_TYPO_MAX_DISTANCE = 1`. These may be exported for tests.
  - A word-match helper (working name `poolWordMatches`).
  - The pool check (working name `poolCheck`).
- **Unchanged:** the existing `wordMatches` and `takeWord` stay as they are, because the re-split in
  `textStatuses` must keep its current behaviour. No new files in `src/`.

### The rule (exact)

**Word match (D1.1).** `poolWordMatches(a, b)` is true when any of these holds:

- `a === b`;
- `similarity(a, b) ≥ TEXT_MATCH_THRESHOLD` (0.85);
- `a.length ≥ 4 && b.length ≥ 4 && levenshtein(a, b) ≤ 1`.

**Definitions.** Computed after `stripRecordInitials(printed, record)`; call the result `card`.

- `TEXT = [fullName, associationName, businessType]`.
- `read` = the TEXT fields where `card[f] !== undefined`. A field emptied by the initials strip is
  still read, with zero words.
- Scanned words `S`: for each read field `f`, `words(card[f])` in order. Each word is tagged with
  its printed field `f` and its index `i` within that field.
- Record pool `R`: for each of the three fields `g`, `words(record[g] ?? "")` in order. Each word is
  tagged with its record field `g` and its index `j`. It is **required** if `g` is in `read`, and
  **optional** otherwise.
- **Adjacent record pair:** `R[g][j]` and `R[g][j+1]`, which are consecutive words of the **same**
  record field.
- **Adjacent scanned pair:** `S[f][i]` and `S[f][i+1]`, which are consecutive words of the **same**
  printed field, in order.
- There is no adjacency across fields, and at most three words are joined (D4).

**Pair types.** A pair can only use words that are not yet used.

- **1:1:** scanned `s` with record `r`, when `poolWordMatches(s, r)`.
- **Join, 1 scanned to 2 record:** scanned `s` with an adjacent record pair `(r1, r2)`, when
  `poolWordMatches(s, r1 + r2)` and `levenshtein(s, r1 + r2) < min(r1.length, r2.length)`. The
  second condition is the D2 guard.
- **Split, 2 scanned to 1 record:** an adjacent scanned pair `(s1, s2)` with record `r`, when
  `poolWordMatches(s1 + s2, r)` and `levenshtein(s1 + s2, r) < min(s1.length, s2.length)`. The
  second condition is the D2 guard.

Here `+` is plain concatenation with no space.

**`poolCheck(card, record)`** returns true or false:

1. If `read` is empty, the check is skipped (false).
2. **Bounds:** if `S` has more than `MAX_RESPLIT_WORDS` words, or the scanned words joined with
   spaces are longer than `MAX_RESPLIT_CHARS`, the check is skipped (false). The bounds are the
   same as for the re-split. Record sizes are already bounded by vendor validation (business type
   80, association 120, and the name limit).
3. Run four greedy passes, in this order. Within each pass:
   - scanned words are visited in card order;
   - candidate record words are tried with required words before optional ones, then in pool order;
   - a pair is taken as soon as it is found;
   - only words that are still unused are considered.

   The passes are:
   - **A, exact 1:1:** `s === r`.
   - **B, exact join or split:** `s === r1 + r2`, or `s1 + s2 === r`.
   - **C, fuzzy 1:1:** `poolWordMatches`.
   - **D, fuzzy join or split:** `poolWordMatches` together with the D2 guard.

   Exact pairs are found before fuzzy pairs, so a typo tolerance cannot steal an exact partner.
4. The result is true when every scanned word was used, and every required record word was used.
   - Each record word is used at most once, so a duplicated word fails.
   - A scanned word not in the pool fails. This covers junk words and another vendor's words.
   - A required record word that was not read fails. This covers a missing word.
   - Optional record words (those of unread fields) may be used or left over.

**Work bound.** Each pass looks at no more than (scanned words + scanned adjacent pairs) ×
(record words + record adjacent pairs) candidates. With the cap of 40 scanned words and records of
at most about 300 characters, that is a few thousand short Levenshtein comparisons: far below the
existing re-split, and within the existing timing test (under 100 ms).

**Soundness.** Greedy matching only ever takes valid pairings. So when the result is true, the property
really holds. In rare collisions, greedy can miss a valid pairing. The existing comparison then
decides, so the card is treated as it was before this feature.

**`compareCard(printed, record)`:**

1. `card = stripRecordInitials(printed, record)`. This is unchanged.
2. If `poolCheck(card, record)` is true, every read text field is `match`, and unread fields stay
   `unread`.
3. Otherwise (failed or skipped), the text statuses are `textStatuses(card, record)`, unchanged (D5).
4. `vendorId` is `printed.vendorId === record.id`, and `expiryDate` is strict equality or `unread`.
   Both are unchanged.

**What the rule keeps true:**

- A text field that `textStatuses` matches is never reported as a mismatch.
- A card that carries another vendor's name fails.
- A missing, extra or different word fails the pool check. The existing comparison then decides: it
  tolerates small differences (whole-field similarity ≥ 0.85), such as a dropped middle initial in a
  long name, and rejects larger ones.
- The accepted trade-off: any arrangement of the owner's own words across the three slots passes,
  including swapped name and association. The QR fixes which account is checked, and `vendorId`
  and `expiryDate` remain strict.

## Affected areas

- **Screens:** none. Confirmed `citypass/src/screens/scanner/ScanResult/CardChecks/CardChecks.tsx`
  needs no change. For a `match` on name, association or business type, it shows `owner[field]`
  (the QR owner's recorded value), not the read text (see `valueOf`). When words were moved,
  joined or split between slots, each matched slot still shows its own recorded value, so the
  display is correct. A `mismatch` shows "read as <text read>", and `unread` shows "Not read", as
  today. See D3 for the one cosmetic edge.
- **Components:** none.
- **Hooks, services and types:** none in the apps. The `FieldCheck` and `FieldCheckStatus` shapes
  are unchanged.
- **Scanner app local comparison:** none exists. A grep of `citypass/src` finds no
  compare/similarity/match logic. `scan-status.ts` (`isDetailMismatch`) and `scans.firebase.ts`
  only read the server's `fieldChecks`. `card-ocr.ts` only reads and normalizes. There is no
  offline or cached verification path: `verifyQr` always calls the callable. Comments in
  `citypass/src/utils/card-ocr.ts:144`, `card-read-display.ts:35` and `card-read-progress.ts:12`
  mention the server re-split. They stay accurate because the re-split remains as the fallback, so
  no edit is needed.
- **Navigation:** none.
- **APIs:**
  - Only the `verifyPass` callable (`citypass-backend/functions/src/vendors/verify-pass.ts`, through
    `decidePass`) uses `compareCard`. `hasMismatch` is unchanged, and `decidePass` ordering is
    unchanged.
  - Stored scan records: `scans/{id}.fieldChecks` stores field and status only, never text.
    Existing documents are not rewritten, and no migration is needed. New scans of the affected
    cards record `match` and `valid` where they used to record `id-mismatch`. No
    card that was accepted before records `id-mismatch` now.
    Nothing in `citypass-portal/` reads `fieldChecks` (grep confirmed).
- **Docs:** `citypass-backend/README.md` lines 226–233 describe the text comparison and must be
  updated.

## Dependencies and risks

- **Packages:** none.
- **Native or development build needed:** no. No Expo or React Native API is involved, so no Expo
  docs lookup applies.
- **APK:** no new APK. The scanner already sends the raw OCR text.
- **Deployment:** the change takes effect only after a production Cloud Functions deploy
  (`npm run deploy` from `citypass-backend/functions/`). That **requires the user's explicit
  approval and is NOT part of this pipeline.** No agent may deploy or touch production.
- **Risks:**
  1. **Small differences in a long text still pass, as before this feature.** A missing or different
     middle initial, or a short junk word, can stay within the whole-field 0.85 tolerance. This is the
     user's choice (D5). The same difference on a card whose words were also read into the wrong slot
     is still a mismatch, because only the pool can accept moved words. The tests pin both.
  2. **Distance ≤ 1 on words of 4 or more characters is looser for short words than 0.85.** For
     example, `JUAN` matches `JEAN`, and `CRUZ` matches `CRUS`. In the pool every record word must be
     covered and each word is used only once, and the vendor ID and expiry stay strict, so a
     different person's card still needs every other word to line up.
  3. **More permissive on order.** Any arrangement of the owner's own words passes. The user
     accepted this.
  4. **Greedy misses** in rare collisions fall back to the existing result. They are never false
     passes.
  5. **Performance.** Bounded by the same caps (see Work bound). The existing timing test applies.
  6. **Emulator QA runs under the real project ID `citypass-29c3b`.** A QA script that forgets to
     connect to the emulators would hit production. The script must refuse to run unless the
     emulator host variables are set and `connect*Emulator` was called. See the QA plan.
- **Platform differences, offline behaviour, permissions:** not applicable (server-only).

## Implementation steps

1. **Add the word-match helper and its constants** in `printed-card.ts`: `POOL_TYPO_MIN_LENGTH`,
   `POOL_TYPO_MAX_DISTANCE` and `poolWordMatches`. Do not change `wordMatches` or `takeWord`, which
   the re-split uses.
2. **Add `poolCheck`** in `printed-card.ts`.
   - Implement passes A to D, adjacency, the D2 guard and the bounds, exactly as specified.
   - It returns a boolean.
   - Do not change the logic of `textStatuses`, `movedWordsBelong` or `stripRecordInitials`.
   - Write a doc comment that states the rule and its properties: each word used once, and joins
     limited to three words in the same field with the guard.
3. **Rewire `compareCard`.** Use `match` when the pool check passes and the `textStatuses` result
   otherwise (D5). Update the file header comment and the
   `compareCard` doc comment.
4. **Add unit tests** in `citypass-backend/functions/test/unit/printed-card.test.ts` (new
   `describe` blocks, with synthetic data only). Use the `WRAPPED` record,
   `MARIA VICTORIA F. GALLARDO` / `OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION` / `BANANA CUE`,
   unless noted. All existing tests must stay unchanged and pass. Expected text statuses are listed
   in name, association, business-type order. "Tolerated" means that the pool fails and the
   `textStatuses` result is all `match` (D5). "Wrong slot" means the same reading with the name in the
   association slot and the business type in the name slot: only the pool could accept it, so it is a
   mismatch, which pins the pool's limits.
   - **a. Name fully in the association slot.** Name `BANANA CUE`, association
     `MARIA VICTORIA F. GALLARDO OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION`, business unread →
     match, match, unread. Also the swap: name `OSMENA … ASSOCIATION`, association
     `MARIA VICTORIA F. GALLARDO`, business `BANANA CUE` → all match (the accepted trade-off).
   - **b. Mixed order.** Name `MARIA VICTORIA F.`, association
     `OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION GALLARDO`, business `BANANA CUE` → all match.
   - **c. Wrapped name.** The existing `read({})` case still matches. Also a name wrapped over three
     reads.
   - **d. Business words in the name slot.** Name `BANANA CUE MARIA VICTORIA F. GALLARDO`, business
     unread → match. The same with business read as `BANANA CUE` → mismatch (duplicated words).
   - **e. OCR typos** in words of 7 or more characters, in the wrong slot. Example: association
     `MARIA VICT0RIA F. GALLARDO OSMENA SANCIANGK0 UNITED VENDORS ASSOClATION` → match.
   - **f. Short-word typo passes (D1.1).** Record name `JUAN DELA CRUZ`, read `JUAN DELA CRUS` →
     match. `JAUN DELA CRUZ` (distance 2) → tolerated; wrong slot → mismatch.
   - **g. A 3-letter word needs an exact match or 0.85 in the pool.** Record business `BANANA CUE`,
     read `BANANA CUF` → tolerated; wrong slot → mismatch.
   - **h. Joined word passes (D1.2).** Record `JUAN DELA CRUZ`, read `JUAN DELACRUZ` → match. With a
     typo, `JUAN DELACRUS` → match.
   - **i. Split word passes (D1.2).** Record `JUAN DELACRUZ`, read `JUAN DELA CRUZ` → match. With a
     typo, `JUAN DELA CRUS` → match.
   - **j. Missing and junk short words, and the D2 guard.**
     - Read `MARIA VICTORIA GALLARDO` (the `F` is missing) → tolerated; wrong slot → mismatch.
     - Read `MARIA VICTORIA X GALLARDO` → tolerated. Wrong slot, `MARIA VICTORIA F. X GALLARDO` →
       mismatch.
     - Read `MARIA VICTORIA FGALLARDO` → match: an exact legitimate join. Wrong slot,
       `MARIA VICTORIA FGALLARD0` → mismatch (the D2 guard).
     - Record `JUAN DE GUZMANVILLAREAL`, read `JUAN GUZMANVILLAREAL` → tolerated; wrong slot →
       mismatch.
   - **k. Joins stay inside one field.** Read name `MARIA VICTORIA F.`, association
     `GALLARDOOSMENA SANCIANGKO UNITED VENDORS ASSOCIATION` → mismatch. That is a join across the
     name and association fields. A 3-way join passes (D4): `DELACRUZ` for `DE LA CRUZ`, and the
     reverse split, → match. A 4-way join → mismatch.
   - **l. A different word of the same length, 2 or more edits away, fails.** Record `JUAN REYES`,
     read `JUAN REYNA` → name mismatch.
   - **m. A different middle initial.** `MARIA VICTORIA G. GALLARDO` → tolerated; wrong slot →
     mismatch.
   - **n. A different vendor's name** (`SAMPLEVENDOR, BRAVO C.`) with the right association and
     business → name mismatch, `hasMismatch` true. Also another vendor's name in the association
     slot with the owner's name missing → mismatch.
   - **o. A missing long record word.** A missing `UNITED` → association mismatch.
   - **p. An extra junk word.** Association with an extra `X` or `QZQZ` → tolerated. Wrong slot with an
     extra `QZQZ` → mismatch.
   - **q. Unread fields:**
     - Business unread with no business words read → match, match, unread.
     - Only the association read, containing the association words plus `BANANA CUE` → unread,
       match, unread.
     - Name read without `GALLARDO`, association clean, business unread → name mismatch.
     - Only the association read, with an extra `QZQZ` → tolerated.
     - Nothing read (only the vendor ID) → all three unread.
   - **r. Record without an association.** Name `MARIA VICTORIA F.`, association `GALLARDO` → both
     match (D3). Association `UVA` → mismatch (the existing test is kept).
   - **s. Initials stripping still works.** All existing `JOEL` / `JR` / `II` tests pass unchanged.
     New: `JJ` read alone as the business type with the name in the association slot → all match.
     Another vendor's name with its own initials → mismatch.
   - **t. ID and date stay strict.** Text that passes the pool with `vendorId` `OTHER_ID` → vendorId
     mismatch. With `expiryDate` one day off → expiry mismatch. Text statuses are still match.
   - **u. Property: a card that passed before still passes (D5).** For every reading above, and for
     clean cards with a word dropped, doubled or moved or a character misread, `compareCard` never
     reports a mismatch on a text field that `textStatuses` matches.
   - **v. Bounds.** The existing "long record" (under 100 ms) and "over-long read" tests pass
     unchanged. An over-cap read keeps the `textStatuses` result. Add a timing case at the 40-word cap with
     many 4-character words, which exercises passes C and D, and expect it to finish under 100 ms.
5. **Optional emulator regression test** in `citypass-backend/functions/test/emulator/callables.test.ts`,
   inside the "verifyPass with card details read by OCR" block. A card with the name in the
   association slot gives `valid` with all `match`, and the scan document stores field and status
   only. A card with another vendor's name gives `id-mismatch`. Run it with `npm run test:emulator` only
   if its ports (`firebase.test.json`, demo project `demo-citypass`) do not clash with the already
   running emulators. Otherwise rely on the QA plan.
6. **Update `citypass-backend/README.md`** (the text-comparison paragraph near line 226). Describe
   the word pool, the word-match rule (0.85, or distance ≤ 1 for words of 4 or more characters),
   joins and splits with the guard, the unread rule, the fallback (D5), and the
   strict ID and date checks.
7. **Verify** from `citypass-backend/functions/`: run `npm run lint`, `npm run build` and
   `npm test` (`vitest run`, which includes `test/unit/printed-card.test.ts`). All must pass.

## QA plan (no production, no simulator)

1. Run the unit tests from `citypass-backend/functions/`: `npm test`. Every new and existing test
   passes.
2. Run `npm run build` so the running Functions emulator (port 5001) loads the new `lib/`.
3. Call the real `verifyPass` callable against the **already running local emulators**:
   Functions `127.0.0.1:5001`, Firestore `127.0.0.1:8080`, Auth `127.0.0.1:9099`, project
   `citypass-29c3b`, region `asia-southeast1`.
   - Write the throwaway script in the session scratchpad, not in the repo.
   - Use the Firebase client SDK with `connectAuthEmulator` and `connectFunctionsEmulator`, and
     (for reads) the admin SDK with `FIRESTORE_EMULATOR_HOST` and `FIREBASE_AUTH_EMULATOR_HOST`.
   - The script must abort if any emulator host is unset.
   - Sign in as an existing emulator officer or inspector account. If none exists, create one only
     in the Auth emulator.
4. Pick an existing vendor document in the Firestore emulator. Read its `qrToken`, `fullName`,
   `associationName`, `businessType` and `expiryDate`. Send crafted `printed` payloads:
   - clean;
   - name in the association slot;
   - mixed order;
   - business words in the name slot;
   - long-word typo;
   - short-word typo (distance 1);
   - 3-letter typo;
   - a joined word and a split word (where the record has a suitable name);
   - a word 2 or more edits away;
   - another vendor's name (taken from a second emulator vendor);
   - a missing word;
   - a missing middle initial;
   - an extra junk word;
   - unread fields;
   - `JJ`-style initials;
   - a wrong vendor ID or expiry.

   Record `status` and `fieldChecks` for each payload, and check them against the ACs. Confirm that
   the new `scans` documents contain no printed text.
5. Never deploy and never call production. Production deploy is a separate step that needs the
   user's approval.

## Acceptance criteria

The status lists below are the text-field statuses in name, association, business-type order,
unless five values are given.

- **AC1:** Given the owner's name read entirely in the association slot and the business type read
  in the name slot, with all other fields correct, when `verifyPass` is called, then the result is
  `valid` and every read text field is `match`.
- **AC2:** Given the owner's name split so that its last word is read after the association text
  (out of card order), when compared, then all read text fields are `match`.
- **AC3:** Given the owner's name and association swapped between slots, when compared, then all
  read text fields are `match`. This is the accepted trade-off.
- **AC4:** Given OCR typos in words of 7 or more characters (similarity ≥ 0.85) in any slot, when
  compared, then the fields still `match`.
- **AC5:** Given a card that carries a different vendor's name (words not in the owner's pool) with
  the owner's vendor ID, when compared, then at least one read text field is `mismatch`,
  `hasMismatch` is true, and `verifyPass` returns `id-mismatch` with `ownerStatus`.
- **AC6:** Given a dropped middle initial that the existing comparison tolerates (`MARIA VICTORIA
  GALLARDO` for `MARIA VICTORIA F. GALLARDO`), when compared, then the name is `match`, as before this
  feature. Given a missing long word (the surname, or `UNITED`), its field is `mismatch`.
- **AC7:** Given one extra word that is not in the owner's pool, when compared, then the result equals
  the `textStatuses` result: a short extra word in a long text is tolerated (`X` after the
  association), and an extra word in a short text is a `mismatch` (`FISH BANANA CUE`).
- **AC8:** Given the business type read twice, in the name slot and in its own slot, when compared,
  then the result has a `mismatch`.
- **AC9:** Given `JUAN DELA CRUS` read for the record `JUAN DELA CRUZ` (one edit in a word of 4 or
  more characters), when compared, then all read text fields are `match`.
- **AC10:** Given a word shorter than 4 characters read with one wrong letter (`CUF` for `CUE`), when
  compared, then the pool check fails and the result equals the `textStatuses` result: `match` in its
  own slot, `mismatch` when the name was also read in the association slot.
- **AC11:** Given `JUAN REYNA` read for `JUAN REYES`, when compared, then the name is `mismatch`. Given
  a different middle initial (`G.` for `F.`), the result equals the `textStatuses` result.
- **AC12:** Given `DELACRUZ` (or `DELACRUS`) read for the record words `DELA CRUZ`, or `DELA CRUZ`
  (or `DELA CRUS`) read for the record word `DELACRUZ`, when compared, then all read text fields
  are `match`.
- **AC13:** In the pool check, joins and splits only combine two or three adjacent words of the same
  field and must satisfy the D2 guard. Checked in code and by tests: a 4-way join, a cross-field join
  and a misplaced `FGALLARD0` all mismatch.
- **AC14:** Given a text field that is not sent, when compared, then that field is `unread`. Its
  record words are not required, but its words are allowed in other slots. The pool still requires a
  read field's own record words: with the name read without the surname and the business type
  unread, the name is `mismatch`.
- **AC15:** Given only the vendor ID sent, when compared, then the three text fields and the expiry
  are `unread` and the vendor ID is checked as today.
- **AC16:** For every input, a text field that `textStatuses` matches is never a `mismatch` in
  `compareCard` (D5). This is checked by test u and in the code.
- **AC17:** Given a reading for which the pool check fails, when compared, then the text statuses are
  exactly the existing `textStatuses` result. Every test in `printed-card.test.ts` that existed before
  this feature passes unchanged.
- **AC18:** Given the photo-box initials of the owner (for example `JJ`) read in any text slot,
  when compared, then they are ignored as today. Another vendor's name with that vendor's initials
  still mismatches.
- **AC19:** Given text that passes the pool but a different `vendorId`, or an `expiryDate` that
  differs by any amount, when compared, then that field is `mismatch` (strict, unchanged).
- **AC20:** Given more than `MAX_RESPLIT_WORDS` scanned words or more than `MAX_RESPLIT_CHARS`
  normalized characters, when compared, then the pool is not run and the result equals the
  existing `textStatuses` result. The long-record fixture and the 40-word fixture each compare in
  under 100 ms.
- **AC21:** The `scans/{id}` document written by `verifyPass` stores only `field` and `status` in
  `fieldChecks`. No printed text is stored. This is checked in the emulator.
- **AC22:** In the scanner's `CardChecks`, a `match` on name, association or business type shows
  the owner's recorded value for that field, even when words were read in another slot or joined
  or split. This is checked in code: there is no change to `CardChecks.tsx`, and `valueOf` uses
  `owner[field]` for matched text fields.
- **AC23:** `npm run lint`, `npm run build` and `npm test` pass in `citypass-backend/functions/`.
  No files in `citypass/` or `citypass-portal/src/` change. Nothing is deployed.

## Expected changed files

- `citypass-backend/functions/src/lib/printed-card.ts`
- `citypass-backend/functions/test/unit/printed-card.test.ts`
- `citypass-backend/functions/test/emulator/callables.test.ts` (optional, step 5)
- `citypass-backend/README.md`
- `citypass-portal/docs/features/verifier-any-field-match/` (the pipeline reports only)
