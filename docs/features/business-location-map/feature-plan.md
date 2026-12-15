# Feature plan: Business location map pin

## Request
> Please add button right side to open map selection using pin marker to get the coordinates and auto fill. Then when already selected, it can be viewed.

Decision (user, 2026-12-14): **Address + saved pin**. Dropping the pin fills Business Address with
the street / barangay looked up from the pin (OpenStreetMap), still editable, and saves the pin's
coordinates so the button can show it later.

## Design
- **Data.** New optional vendor detail `businessLocation`: the string `"lat,lng"` (6 decimals), or
  null/blank. It goes through the same paths as every other optional detail (form value, issue
  input, update patch, Firestore doc, DTO). It is **not** a duplicate-rule detail, is not printed on
  the card, and changing it does not re-sign the QR. Imports never set it.
- **Validation (portal and backend, same rule).** Blank is fine. Otherwise two numbers
  `lat,lng` inside the Philippines (lat 4.5 to 21.5, lng 116 to 127.
  Message: "Pick the business location on the map again".
- **UI.** A map button sits at the right end of the Business Address field (add dialog and row
  editor).
  - No pin yet: icon `add-location`, label "Pick location on map".
  - Pin saved: icon `location-on` (filled, accent colour), label "View location on map", plus a
    helper line under the field "📍 Pinned · 10.293400, 123.901200".
  - The button opens a dialog with an OpenStreetMap (Leaflet) map centred on the pin, or on Cebu
    City Hall when there is none. Click or tap the map (or drag the marker) to move the pin.
    Buttons: **Use this location** (sets the pin and fills Business Address with the looked-up
    address), **Remove pin** (only when one is saved), **Cancel**.
  - Address lookup: OpenStreetMap Nominatim reverse geocoding (`zoom=18`), short form
    "house no. road, barangay/suburb, city". If the lookup fails, the pin is still saved, the
    address is left as typed and a notice says "Address lookup failed — pin saved; type the
    address".
  - Leaflet stays out of the entry bundle: the map component is added to the existing single lazy
    Leaflet chunk (`leaflet-chunk.web.ts`) so Metro keeps one async chunk (sweepers AC-17/AC-39).
  - Native (not shipped): the button is hidden.

## Acceptance criteria
- AC1 The Business Address field in the add dialog and the row editor has a map button at its right.
- AC2 With no pin, the button reads "Pick location on map"; it opens the map dialog centred on Cebu City.
- AC3 Clicking the map places / moves the marker; the dialog shows the coordinates.
- AC4 "Use this location" saves the pin into the form and fills Business Address with the looked-up address (editable afterwards); Save changes / Generate becomes available.
- AC5 If the address lookup fails, the pin is still set, the address is unchanged, and a notice explains.
- AC6 With a pin, the button reads "View location on map", the field shows "Pinned · lat, lng", and the dialog opens centred on the saved pin.
- AC7 "Remove pin" clears the pin (address unchanged).
- AC8 Saving persists the pin (issueVendor and updateVendor); reopening the editor shows it. A location-only change does not re-sign the QR and skips the duplicate check.
- AC9 Server rejects a malformed or out-of-Philippines location with the field error; blank clears it.
- AC10 Leaflet is not in the entry or `__common` chunk.
- AC11 Existing tests, typecheck and lint pass in portal and backend.

## Files
Backend: `lib/validation.ts`, `lib/types.ts`, `vendors/update-vendor.ts`, `vendors/issue-vendor.ts` (type), tests.
Portal: `utils/validation.ts`, `utils/business-location.ts` (new), `hooks/use-vendor-form.ts`, `services` types + firebase mapping + fakes, `VendorFormFields`, new `vendors/VendorRegistration/LocationPicker/*`, `sweepers/.../leaflet-chunk.web.ts` (one export line), tests.

## Risks
- Nominatim usage policy (max 1 request/s, identify the app): one request per "Use this location" click only.
- Tiles and lookup need internet; the dialog shows the map error state when tiles fail.
