# UI test report: business-location-map (2026-12-14)

Environment: local emulators + dev server (localhost:8091), Chromium 1440×1000, synthetic vendor
CEB-VND-2026-9946. Address lookup answered by a local stub (no request to Nominatim); OSM tiles loaded.

| AC | Result | Evidence |
|---|---|---|
| AC1 map button at the right of Business Address (row editor) | PASS | screenshots/lm-1-field.png |
| AC2 no pin → "Pick location on map", opens on Cebu City; Use disabled until a pin | PASS | lm-2-pinned.png; `use disabled before pin: true` |
| AC3 click drops the pin, coordinates shown | PASS | lm-2-pinned.png (10.293808, 123.905096) |
| AC4 Use this location fills the looked-up address and saves the pin | PASS | lm-3-filled.png; Firestore `businessLocation 10.293808,123.905096`, address "P. Burgos Street, San Roque, Cebu City" |
| AC5 lookup failure keeps pin + address with notice | PASS (unit) | BusinessLocationField.test.tsx |
| AC6 with a pin → "View location on map", opens on the pin | PASS | lm-4-view.png |
| AC7 Remove pin | PASS (unit; button present in browser) | BusinessLocationField.test.tsx |
| AC8 persisted via updateVendor; location-only change keeps the QR / skips duplicates | PASS | browser save + backend business-location.test.ts |
| AC9 server rejects bad pins | PASS (unit) | backend business-location.test.ts |
| AC10 Leaflet not in the entry bundle | PASS | only `entry.bundle` script on load; map in the shared lazy chunk |
| AC11 suites | PASS | backend 683/683, build, lint; portal 1363 (1 timing flake in import-orchestrator under full load, passes alone 9/9), tsc, lint |

Console errors: none.
Not covered: the Add vendor dialog in the browser (same component, covered by unit tests); mobile widths.
