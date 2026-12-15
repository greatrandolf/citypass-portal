# Feature plan: Off-site vending report (300 m)

## Request
> Please include Log for inspection reports if the vendors are not vending at the designated location within 300 meters.

Builds on `business-location-map` (the vendor's pinned business location).

## Design
- **When.** An inspector scans a vendor ID (QR) with the Android app. The app sends its current
  location with the check (best effort: last fix up to 2 min old, else one fix, at most 4 s; the
  check is never blocked or delayed past that, and is sent without a location when none is available).
- **Rule (server, `verifyPass`).** Only for a genuine card of a registered vendor (result
  `valid` or `expired`) whose record has a pin, and only when a location came with the check:
  `distance = haversine(scan, pin)`. The vendor is **off-site** when `distance − accuracy > 300 m`
  (the phone is certainly more than 300 m away; a poor GPS fix never causes a false report).
- **Log.** An off-site check is written as an Inspection Report on the same `scans/{id}` doc:
  `action: "reported"` (by the inspector who scanned), `reportLocation` = the scan location,
  `offSite: { distanceM, limitM: 300, designated: { lat, lng } }`, investigation `new`. Checks that
  are not off-site do not store the inspector's location.
- **Inspector app.** The result keeps its status (e.g. Valid & Registered ID) and adds a warning:
  "Outside designated area · 450 m from the vendor's pinned location. Logged to Inspection Reports."
  The follow-up for that scan is already recorded, so no follow-up button is shown for it.
- **Portal.** Reports gain the result **Off-site** ("Outside designated area", location icon,
  warning badge): in the list, the result filter and the detail. The detail shows the distance,
  the 300 m limit, where the check was made and the vendor's pinned location.

## Acceptance criteria
- AC1 verifyPass accepts an optional `scanLocation` `{ lat, lng, accuracyM }`; a malformed one is ignored (the check still runs).
- AC2 valid/expired + pin + location with `distance − accuracy > 300` → the scan is a report (`action reported`, `offSite`, `reportLocation`, investigation new) and the response has `offSite: { distanceM, limitM }`.
- AC3 Within 300 m, no pin, no location, or any other result → no report, no stored location, no `offSite`.
- AC4 The inspector app sends its location with each QR check without delaying it by more than 4 s, and shows the off-site warning; no follow-up button on an off-site result.
- AC5 Portal Inspection Reports list off-site reports as "Off-site", filterable, and the detail shows distance, limit, scan location and the pinned location.
- AC6 Existing tests, typecheck and lint pass in backend, portal and app.

## Out of scope / notes
- Typed-ID (manual) checks are not location-checked.
- The Android app needs a new build to send locations (no OTA updates are set up).
