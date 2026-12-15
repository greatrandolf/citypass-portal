# Test report — verifier-card-auto-zoom (2026-12-11)
No camera in the simulator or on web: verified with unit and screen tests; a real-phone check is pending (AC7).
| Check | Result | Evidence |
|---|---|---|
| AC1 zooms until the card fills the guide, then the photo | PASS (screen test) | ScannerScreen.test "card auto-zoom": the photo waits until the card is 80–100% of the guide width |
| AC2 cap at 3x, never below 0, card stays in view | PASS (unit) | card-zoom.test: far card stops at about 3x ('limit'); too-close card keeps zoom 0; off-centre card scale is capped |
| AC3 different phones | PASS (unit) | simulated gentle (e^3z) and steep (e^40z) zoom curves both fit within 6% |
| AC4 no hang without a QR position | PASS (screen test) | first photo within the 1.5 s limit at zoom 0 |
| AC5 zoom back to 0 after the card step | PASS (screen test) | Cancel / Scan again → camera zoom 0 |
| AC6 rest of the scanner unchanged | PASS | verifier suite 939/939, tsc, lint |
| AC7 real phone | PENDING | needs the user's device test (JS-only change: no new native module) |
Reviews: paused (usage limit until 2026-12-13 11:00).
