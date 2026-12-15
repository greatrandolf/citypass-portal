# Acceptance and release review: ccfava-card-logo

Verdict: PASS. Release: RELEASE READY.

_This file was saved by the orchestrating session from the reviewer's returned report, because the reviewer runs read-only._

**Criteria:** AC-1 to AC-6 are all MET.
- **AC-1:** the preview frame shows `ID_CARD_LOGO`. A new test checks it, and the centring test still measures the frame.
- **AC-2:** the print HTML embeds `CCFAVA_LOGO_DATA_URI` (a valid 160×160 PNG) and not the City seal URI. A test checks both.
- **AC-3:** `BrandMark` and its seven other uses are unchanged.
- **AC-4:** the frame, ring and print CSS are unchanged.
- **AC-5:** jest passed 1000 of 1000 tests, and tsc and lint exited 0. The reviewer ran these in this cycle.
- **AC-6:** the screenshots show the logo upright, round and inside the ring.

**Scope:** only two code paths render the card front, and both now show the CCFAVA logo:
- the `IdCard` component, used by the preview panel and the Vendor Pass;
- `buildIdCardsHtml`, used by print, the Vendor Pass print and batch export.

The diff covers only the planned files.

**Non-blocking items:**
1. **[minor]** The logo's inline style in `IdCard.tsx` should move to `styles.ts` / `frontSizes`.
2. **[nit]** `cebu-city-seal-data-uri.ts` is now used only by a test. It is kept on purpose, and it is not bundled.
3. **[nit]** `SEAL_IMG` and some comments still say "seal".
4. **[nit]** The data URI is kept in step with the PNG by hand.

**Not tested:**
- a physical Fargo print;
- a Verifier scan of a card with the new logo. Do one before printing in bulk.
