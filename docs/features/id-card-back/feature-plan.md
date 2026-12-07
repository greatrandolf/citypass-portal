# Feature plan: back side of the vendor ID card

- **Date:** 2026-11-26
- **Request:** "Please implement the details for the back portion of the ID, same details as this sample back portion ID" (photo of the city's existing laminated ID back; screenshot of our current front + Full Pass View).
- **Scope:** web portal (preview, Full Pass View, print). Native renders the same component; native testing deferred.

## Sample back (what to reproduce)
Portrait card, same CR80 size as the front, deep blue background with a faint photo at the top, centred white text:
1. "In case of emergency, please contact:" (small)
2. **Emergency contact name** (large, bold, uppercase, white with a subtle dark text shadow)
3. Emergency contact address (small)
4. Emergency contact number (small)
5. **"ID Terms of Use"** heading in yellow/gold
6. Three bullets (white, left-aligned in a centred block):
   - "This ID is valid only for the current membership period and must be renewed as required by the {ASSOCIATION NAME} ({CODE})."
   - "This ID must be worn or displayed at all times while conducting vending activities within the designated {market/area} vending area."
   - "Lost, damaged, or stolen IDs must be reported immediately to the {CODE} officers for proper documentation and replacement."
   The sample is PLAZAVA's card; ours fills the vendor's own association name and code. The area in bullet 2 is the association name without "Vendors Association" when it ends that way (e.g. "Plaza Sugbo"), otherwise "the {association name}". Use the association name in title case for readability in the bullets.
7. Signatory at the bottom: **"Unique B. Enoc"** in gold, then "OCM", then "(Office of the City Market)" in italic, all centred.

## Data
- New optional vendor fields: `emergencyContactName`, `emergencyContactAddress`, `emergencyContactNumber` (PH mobile, same rule/normalisation as `contactNumber`; name ≤ 80, address ≤ 200, same text cleaning as other optional fields).
- Backend: add to `VENDOR_FIELDS`, validation, `prepareVendor`, `VendorDoc`/`VendorDto`, `fieldsOf`, issueVendor/updateVendor (editable), import (map optional sheet headers "EMERGENCY CONTACT" / "CONTACT PERSON" → name, "EMERGENCY ADDRESS" → address, "EMERGENCY CONTACT NO"/"EMERGENCY NUMBER" → number; missing columns are fine). verifyPass's scanner summary does NOT include them (privacy).
- Portal: types, DTO mapping, form values, `VendorFormFields` gets an "Emergency contact (optional)" section (name, address, number) in both the Add dialog and the row edit panel; jest fakes updated.
- When the fields are empty the back still prints, with blank write-in lines in place of name/address/number (so officers can hand-write them).

## Constants (src/utils/id-card-html.ts)
`ID_CARD_BACK_SIGNATORY = 'Unique B. Enoc'`, `ID_CARD_BACK_SIGNATORY_OFFICE = 'OCM'`, `ID_CARD_BACK_SIGNATORY_OFFICE_LONG = '(Office of the City Market)'`, `ID_CARD_TERMS_TITLE = 'ID Terms of Use'`, and a pure `cardTerms(card)` that returns the 3 bullet strings.

## UI
- New `src/components/IdCardBack/` (same size/radius/shadow as `IdCard`, background = the existing `card-background.jpg` under a strong blue overlay `IdCardColors` + a new back blue token, fixed colours in both themes). Compact styles for narrow widths like `IdCard`.
- `IdCardPreviewPanel`: a Front / Back `SegmentedControl` above the card (default Front); print still prints both sides.
- Full Pass View (`VendorPassScreen`): show the back below (narrow) or beside (wide) the front.
- Print HTML: each card prints as two pages, front then back (`page-break-after`), same 54 × 85.6 mm page size, so the Fargo printer (or duplex) gets front/back pairs. Batch print keeps the order front1, back1, front2, back2…

## Acceptance criteria
- **AC1** The preview has a Front/Back toggle; Back shows the sample's layout and text in the order above, with the vendor's association name/code in the terms and the emergency contact details.
- **AC2** Empty emergency contact shows write-in lines; no "undefined"/blank gaps.
- **AC3** Emergency contact fields can be entered in Add vendor and edited in the row editor; they persist (backend validation, PH number normalisation) and show on the back immediately (live preview while editing).
- **AC4** Print (single and Print Selected) outputs front + back pages per card in order; HTML escapes all values.
- **AC5** Full Pass View shows both sides.
- **AC6** No horizontal overflow at 320 / 375 / 1440 px; card colours fixed in light and dark.
- **AC7** verifyPass response unchanged (no emergency data); import accepts the optional columns.
- **AC8** Tests added/updated in both packages; jest/vitest, emulator tests, `tsc --noEmit`, lint pass; backend `npm run build` done.
