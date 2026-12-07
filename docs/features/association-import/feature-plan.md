# Feature plan: association-import

## Request (user, 2026-11-25)
1. Make "Import Google XLS" work with the real vendor list `BUVPA.xlsx` (kept outside the repo: `/Users/fullscale/Downloads/BUVPA.xlsx` — contains personal data; never copy it into the repo or test fixtures).
2. Remove all static / mock / demo data.

User decisions: imported IDs expire **1 year from the import date** (Asia/Manila); the form, data model and ID card **match the spreadsheet** (associations + type of business, extra personal columns stored); remove **all demo data** (4 sample vendors, demo officer, offline demo mode).

## Source file shape (verified)
- 4 sheets, one per vendor association. A1 holds the association title as `(CODE) FULL NAME` (e.g. `(BUVPA) BASILICA UNITED VENDORS and PHOTOGRAPHERS ASSOCIATION`, `(BCTA) BURGOS CANDLE TRADERS ASSOCIATION`, `(OSUVA) OSMENA SANCIANGKO UNITED VENDORS…`, `(PLAZAVA) PLAZA SUGBO VENDORS ASSOCIATION`). Row 2 blank. Row 3 headers. Data from row 4. ~135 vendors total; many trailing empty rows (sheet range to row 1000).
- Header row (merged NAME over A:B): `NAME` (col A = running number, col B = name), `AGE`, `SEX` / `GENDER`, `DATE OF BIRTH (month/date/year)`, `CIVIL STATUS`, `PLACE OF BIRTH`, `RESIDENTIAL ADDRESS`, `BUSINESS ADDRESS`, `TYPE OF BUSINESS`, `CONTACT #`, `RGSTD BRGY` / `REGISTERED BRGY`.
- Values: names either `LAST, FIRST MIDDLE` or `FIRST M. LAST` (keep as written, trim/collapse spaces); DOB `MM/DD/YYYY` or `M/D/YYYY` text (or Excel dates); contact like `0917-000-0001`, `0917 - 000 - 0000`, or `N/A`; sex `F`/`M`.

## Data model (backend is the source of truth; app types mirror it)
- `associations/{code}`: `{ code, name, createdAt }` — upserted by import from the sheet title. Registration form selects from this list.
- `vendors/{id}`: `{ id, fullName, fullNameKey, associationCode, associationName, businessType, businessAddress, contactNumber: string|null, sex: 'F'|'M'|null, birthDate: 'YYYY-MM-DD'|null, civilStatus: string|null, birthPlace: string|null, residentialAddress: string|null, registeredBarangay: string|null, expiryDate, photoPath, status, qrToken, issuedAt, issuedBy, source: 'manual'|'import', importName? }`. Remove `sector`, `stall`, `stallKey` and the fixed 4-market list everywhere. Age is computed from `birthDate` (not stored).
- Duplicate key: `fullNameKey + associationCode` (+ `birthDate` when both have one).
- `verifyPass` vendor summary for the scanner returns only `{ id, fullName, associationName, businessType, expiryDate, photoPath }` — never birth date, addresses or contact.

## Platform scope (user, 2026-11-25)
**Import is for the web portal only, not mobile.** Show "Import Google XLS" (top bar, empty states) only when `Platform.OS === 'web'`; on iOS/Android the action is absent (not just disabled). Keep the spreadsheet parsing/picking code web-only (`xls-import.web.ts` + a native stub that throws/never renders), so the native bundle doesn't need SheetJS or the native document-picker/file-system read path for import. Remove now-unused native-only import code and dependencies if nothing else uses them (check `expo-document-picker`, `expo-file-system` usages before removing; uninstall with npm only if unused).
- **AI8:** On web the Import button works; on native it does not render and the native bundle does not include `xlsx` (check `npx expo export --platform ios` output for the xlsx chunk).

## Import (web portal + `importVendors` callable)
- Parse **every sheet**. Per sheet: read association from the first non-empty cell matching `^\((\w+)\)\s*(.+)$`; find the header row (first row containing a cell equal to `NAME`, case-insensitive); map headers case-insensitively with synonyms (SEX|GENDER, RGSTD BRGY|REGISTERED BRGY, CONTACT #|CONTACT NO|CONTACT NUMBER, DATE OF BIRTH*). Name column = the header's column, or the next column when the header column holds only row numbers (merged A:B case). Skip rows with no name. Sheets without a title/header are reported as skipped with a reason.
- Normalization: contact → strip spaces/dashes; `N/A`, blank → `null`; an invalid number → stored `null` + a per-row warning (row is still imported). DOB → `YYYY-MM-DD` from `M/D/YYYY` text or Excel date; invalid → `null` + warning. Sex → `F`/`M`/`null`. Upper-case text kept as written (trimmed, spaces collapsed).
- Expiry = import date + 1 year (Asia/Manila), computed server-side.
- Row identity in results: `{ sheet, row }` (1-based sheet row). Summary banner: "Imported X vendors from N associations. Skipped Y rows. Z warnings." with an expandable list.
- Limits: 5 MB file, 500 data rows total (file has ~135). Re-importing the same file creates no duplicates (all skipped as duplicates).

## Registration form / UI
- Fields: Full Name*, Association* (select from `associations`), Type of Business*, Business Address*, Contact Number (optional, PH mobile if present), Sex (F/M, optional), Date of Birth (YYYY-MM-DD, optional), Civil Status (optional), Place of Birth (optional), Residential Address (optional), Registered Barangay (optional), Accreditation Expiry Date* (defaults to today + 1 year). Server-side validation matches.
- Batch queue: show name, association code, business type, ID+QR, expiry; filter chip / select by association is nice-to-have.
- ID card (screen + print): sector line → association name; gold line → TYPE OF BUSINESS (uppercase). Everything else unchanged (QR = qrToken).
- Pass view: add association, business type, business address, contact; personal fields (birth date/age, sex, civil status, birthplace, residential address, barangay) in a "Vendor details" section visible to officers only.
- Empty states: with no vendors/associations, the queue shows "No vendors yet — import the association list or register a vendor." and the form's association select shows "Import an association list first".

## Remove demo data
- Delete `src/services/auth.mock.ts`, `vendors.mock.ts`, `src/services/fixtures/**`, `EXPO_PUBLIC_AUTH_MODE` handling and README mentions. Test-only fakes may live under `jest/` or `__tests__/` (no passwords that look real; generated values only).
- Backend: delete the sample-vendor seed (`seed-emulator.ts` and its npm script) or replace it with a no-vendor script; remove the 4 reference vendors from tests' shared fixtures where they're used as app data (tests may define their own synthetic data).
- `.firebaserc`, `.env` unchanged.

## Acceptance criteria
- **AI1:** Importing `BUVPA.xlsx` creates one vendor per named row across all 4 sheets (count equals the number of non-empty name rows), creates the 4 associations from the sheet titles, and reports skipped rows/warnings with sheet + row.
- **AI2:** Imported vendors have expiry = import date + 1 year, a signed `qrToken`, and the extra columns stored as normalized above; contacts like `0917 - 000 - 0000` become `09170000000`, `N/A` becomes empty.
- **AI3:** Re-importing the same file adds 0 vendors (duplicates skipped).
- **AI4:** Registration form and server validation use the new fields; association select lists imported associations; issuing works end-to-end on emulators.
- **AI5:** ID card and print show association name and type of business; QR still verifies `valid` via `verifyPass`; `verifyPass` response contains no personal fields beyond the summary.
- **AI6:** No sample vendors, demo officer, demo password or mock mode remain in app/backend source (`grep` for the old sample names, `mreyes`, `CityPass2026`, `AUTH_MODE`, `MARKET_SECTORS` returns nothing outside git history). The real spreadsheet is not in the repo.
- **AI7:** Portal: `npm test`, `npx tsc --noEmit`, `npx expo lint`, web export pass. Backend: `npm run build`, `npm run lint`, `npm test`, `npm run test:emulator` pass. Tests use synthetic data only.
