# UI test report: ccfava-card-logo

Verdict: PASS

**Setup:**
- Local portal dev server at localhost:8091, using the emulators.
- Signed in as the emulator QA admin.
- Vendors page in Chromium at 1440×900, 2× scale.

| Check | Result | Evidence |
|---|---|---|
| Card preview upper-left frame | The CCFAVA logo shows in the round gold-ringed frame. It is upright and not stretched, and the frame is still 58.5 px square at this width. | `screenshots/card-preview.png` |
| Print page (Print ID Card, print media) | The `.seal img` src is a 16,878-character PNG data URI, the CCFAVA logo. It shows on the front face, and the back is unchanged. | `screenshots/print-page.png`, `screenshots/print-logo-zoom.png` |
| Rest of the app | The sidebar, app bar, login, activation and public pass page still use `BrandMark`, the City seal. Their code is unchanged. | Code check |

**Gates:**
- `npx jest --ci`: 91 suites, 1000 tests, exit 0.
- `npx tsc --noEmit`: exit 0.
- `npx expo lint`: exit 0.

**Not tested:** a physical print on the Fargo printer, and a Verifier scan of a card printed with the new logo.

## Revision 1 (2026-12-07): centre the logo
At the user's request, the logo was recropped to a square centred on its blue circle. Before, the crop was centred on the whole image including the lightning tips, which placed the circle slightly high.
- **Asset:** the circle's margins are 15/15 px horizontally and 27/27 px vertically (512 px asset). The logo itself is slightly wider than it is tall.
- **Rendered preview** (4× capture): the circle's margins inside the frame are 34/34 vertically and 26/30 horizontally. The 4 px difference is the capture's rounding at the frame edge. See `screenshots/logo-centred.png`.
- **Print data URI:** regenerated from the same crop (160 px, 12.4 KB).
- **Tests:** the ID card suites pass and tsc exits 0.
