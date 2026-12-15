# Feature plan — duplicate only when all details match (2026-12-11)

## Request
"Please fix the duplicated. Duplicate: SARONA, CLOTHILDA TIENGA — Sheet7, row 4 · matches CEB-VND-2026-1740 … please make sure if duplicated, all details are the same. there might be the same name details but different business type and association. consider this."

## Today
`isDuplicateOf` (citypass-backend/functions/src/lib/validation.ts) = same `fullNameKey` + same `associationCode`, unless both have different birth dates. Every other detail is ignored, so the same name in the same association with a different business type, address or contact is rejected as a duplicate. Used by `issueVendors` (store.ts → issueVendor + importVendors, stored vendors and earlier rows in the same call) and `updateVendor` (update-vendor.ts:166).

## New rule
Two vendors are duplicates only when **every vendor detail is the same** after normalising (trim, collapse spaces, case-insensitive; blank / null / missing are equal to each other and to nothing else):
fullName (key), associationCode, businessType, businessAddress, contactNumber, sex, birthDate, civilStatus, birthPlace, residentialAddress, registeredBarangay, emergencyContactName, emergencyContactAddress, emergencyContactNumber.
Not compared: expiryDate (an issue-time default, not a personal detail), photo, ID, QR, status, audit fields.
Consequences: a different business type or association → new vendor; any detail that differs (including blank vs filled) → new vendor. Re-importing the same file still skips every row (all details equal).

## Steps
1. validation.ts: `DUPLICATE_FIELDS` list + `isDuplicateOf(a, b)` comparing all of them with `normalizeKey`-style normalisation (null/undefined/"" → "").
2. store.ts / update-vendor.ts: pass full vendor objects (old docs missing optional fields → treated as blank). The Firestore candidate query stays name + association (still a superset).
3. Update the doc comment and the duplicate messages ("A vendor with the same details is already registered in this association.").
4. Unit tests: identical → duplicate; differs only in business type / address / contact / birth date / blank-vs-filled → not duplicate; case/space differences → duplicate; earlier-row in the same import; updateVendor.

## Acceptance criteria
- AC1 Same name + association but different business type → both created (manual add and import).
- AC2 Any differing detail (address, contact, birth date, sex, civil status, barangay, emergency contact, blank vs filled) → not a duplicate.
- AC3 All details equal (ignoring case and extra spaces) → duplicate, as before; re-importing a file skips every row.
- AC4 Same name, different association → not a duplicate (unchanged).
- AC5 updateVendor uses the same rule.
- AC6 Unit tests on both paths; browser import with same-name rows that differ only in business type; gates pass (backend test/build/lint; portal jest/tsc/lint if touched).
Backend only; portal unchanged unless a message text is mirrored.
