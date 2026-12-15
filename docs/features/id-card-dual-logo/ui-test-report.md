# UI test report — id-card-dual-logo (2026-12-11, web + emulators, synthetic vendor)
| Check | Result | Evidence |
|---|---|---|
| AC1 seal left, CCFAVA name middle, CCFAVA logo right (screen + print) | PASS | dl-preview.png, dl-print-head.png |
| AC2 equal 12 mm rings, mirrored 2 mm into each side padding | PASS | print CSS `.seal` / `.seal-right`; IdCard test compares both rings |
| AC3 title three lines, centred, no overlap | PASS | first try (13 mm logos, 6.5 pt) wrapped "OF AMBULANT VENDORS" in print; fixed to 12 mm / 6 pt, three lines on screen and in print |
| AC4 header stays 15 mm; photo, details, footer unchanged; no overflow | PASS | print layout check `over: []`, long-name card slack 1.33 px (same as before) |
| AC5 same card on every build | PASS (code) | both logos are in the card code; staging deploy must NOT run the old seal swap |
| AC6 back face unchanged | PASS | dl-print.png back face |
Gates: native 1306/1306, web-router 24/24, tsc, lint. Acceptance/release reviews: paused (usage limit until 2026-12-13 11:00).

## Retest after user feedback (2026-12-11)
| Check | Result | Evidence |
|---|---|---|
| Title absolutely centred, three fixed lines, 7.25 pt | PASS | measured print widths: OF AMBULANT VENDORS 211.7 px vs 219 px between the logos |
| Logos 10.5 mm, raised 0.75 mm | PASS | dl-preview.png, dl-print-head.png |
| No overflow | PASS | print check `over: []` |
Gates: native 1306/1306, web-router 24/24, tsc, lint.
