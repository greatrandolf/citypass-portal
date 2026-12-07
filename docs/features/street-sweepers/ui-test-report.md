# UI test report: street-sweepers

**Overall verdict: FAIL.** 1 Major and 4 Minor defects. AC-20 and AC-37 fail, and AC-33 is in conflict with the plan's own formula. Access gating, search, roster↔map↔card sync, the A2 street-following geometry, theming and regressions all pass.

## Environment and method
- **Platform:** web only (the portal is tested web-first). This was the Claude desktop built-in browser (Chromium) against the running dev server at `http://localhost:8092` (`expo start --web`, Metro dev bundle). No simulator was used.
- **Backend:** Firebase emulators (Auth 9099, Firestore 8080, Functions 5001, Storage 9199), project `citypass-29c3b`.
- **Accounts** (all synthetic, emulator only):
  - `qa-adminonly@example.test`: Super Admin, existing.
  - `qa-ss-sweeper@example.test`: `streetSweeper` only. Created this cycle through the Auth emulator REST API, with a custom claim and an `officers/{uid}` doc written to the Firestore emulator. The backend `grant-officer` script cannot grant `streetSweeper`.
  - `qa-ss-officer@example.test`: `officer` only. Created the same way.
  - The test password is in the session scratchpad. It is not recorded here.
- **Viewports:** 1440×900, 1024×768, 375×812 (mobile preset, touch emulation) and 320×700. Each was set with `resize_window`, and the viewport was reset to desktop at the end.
- **Themes:**
  - Settings → Appearance Light and Dark.
  - System, with `colorScheme` emulation light/dark, to test a live theme switch while on the page.
  - The Appearance setting was left on **System** (it was Light before testing).
- **Checks:** DOM and accessibility inspection through `javascript_exec` (accessible names, roles, sizes, stroke widths and opacities, tile zoom from tile URLs, tile coverage, `scrollWidth`), plus screenshots, console and network logs.
- **Build under test:** the source changed mid-session (04:07, Amendment A2: OSRM-generated street geometry, new caption).
  - Every map criterion (AC-20, AC-21, AC-44 to AC-52, the fit-to-selection part of AC-46, dark tiles, widths) was **re-run on the A2 build**.
  - Non-map criteria were run before 04:07. The files behind them (roster, search, gating, shell) were not changed by A2.
  - Screenshot prefixes:
    - `a2-*`: A2 build
    - `ss-*`: non-map evidence, plus map chrome and theme on the pre-A2 build
    - `screenshots/old-build/`: superseded pre-A2 geometry evidence, kept for history only

## Results per criterion ([browser] parts)

| AC | Result | Evidence / notes |
|---|---|---|
| AC-2 Route guard (browser part) | PASS | Reloading `/street-sweepers` as Super Admin stays on the page. Signed out, it goes to `/login` and no roster text renders. Officer-only: a direct URL goes to `/home` and no sweeper names render (`ss-gating-officer-only-redirect-home.jpg`). Sweeper-only: `/vendors` goes to `/home`. |
| AC-1 Landing (browser spot check) | PASS | Sweeper-only sign-in lands on `/street-sweepers`, title "District 2 Route Map — CityPass Cebu" (`ss-gating-sweeper-only-landing.jpg`). Super Admin lands on `/vendors`. |
| AC-3 Sidebar with role | PASS | 1440: order Vendor Management → Street Sweepers ("Assignment & QR", `aria-current=page`) → CCTO (coming soon). Sweeper Workflows has "District 2 Route Map" (`aria-current=page`) and "QR Field Verification, coming soon" (`aria-disabled`, chip visible). 375: the nav sheet shows the same items, and choosing District 2 Route Map closes it (`ss-375-dark-navsheet-over-map.jpg`, `a2-320-light-navsheet.jpg`). |
| AC-4 Sidebar without role | PASS (browser) | Officer-only sees Vendor Management, CCTO (coming soon) and Vendor Workflows. There is no Street Sweepers entry and no Sweeper Workflows group. |
| AC-5 Top bar | PASS | Breadcrumb label "Department of Public Services / Street Sweeper Management". "Import Roster XLS, coming soon" and "Print District 2 IDs, coming soon" are both `aria-disabled`, 179×44. `/vendors` still shows "Office of the City Market Administrator / Vendor Management System" with Import Google XLS and Export Print Batch. The buttons wrap below the breadcrumb at 375/320. |
| AC-6 Title | PASS | "District 2 Route Map — CityPass Cebu" |
| AC-7 Header | PASS | h1 (role heading, level 1), subtitle, both chips and the caption match. |
| AC-8 Grid | PASS | At 1440 the roster is 463 px and the map card 649 px wide (0.713 vs 5/7 = 0.714), and both tops are at y=199. At 1024, 375 and 320 the page is one column in the order roster → map → card. |
| AC-10 Map card | PASS (per A2) | Title "District 2 Assigned Areas", subtitle per A1, radiogroup "Map type" with Map checked. The caption is now the A2 text "Route lines follow OpenStreetMap streets; assignments are indicative." |
| AC-13 Search UI | PASS | Checked queries: "anana" → [8], "CAPIÑA" → [14], "maricar garma" → [1], "1" → [1], "16" → [16], "#7" → [7], "colon" → [], "empalmado" (appended) → empty state. The live region reads "Showing N of 16 cleaners". The empty state shows "No cleaners match “…”." with a Clear search button. The Clear button, the × and Escape each restore 16 rows, and focus returns to the field (`ss-1440-search-empty-state.jpg`). The map keeps all 16 lines while filtering (D6). |
| AC-14 Selection survives filtering (D7, browser spot) | PASS | With route 5 selected, a query that hides row 5 keeps the card on CEB-SWP-2026-0005. |
| AC-16 Roster → card/map | PASS | Row 9: the card shows CEB-SWP-2026-0009, CONAHAP, MA. DULCE and "Route #9 • Sanciangko St. — GV Tower / ACT". The selected line has weight 8 / opacity 1 and the others 5 / 0.35. A "Route 9" label appears. Re-verified on A2. |
| AC-17 Map → roster/card | PASS (pre-A2 build) | 1440 mouse: clicking route 12's hit line selected row 12 and the card showed SURVILLA, GRACE. 375 tap (mobile emulation): tapping route 14 selected CAPIÑA, ROSEMARIE. Not re-run after A2 (LeafletRouteMap.web.tsx changed at 04:07). |
| AC-19 / AC-46 Zoom to selection | PASS, with defect BUG-2 | A2 build: from the district view (z15 at 1024/1440, z14 at 375), selecting a row fits the path at z16–17. Selecting another row re-fits. A line click re-fits (pre-A2). |
| AC-20 Base map and overlays | **FAIL** (BUG-1) | 16 polylines, the dashed outline, 5 landmark labels and the OSM tiles are all present. Fuente Circle and the downtown area are in view at 1440/375 (at 1024 the "Fuente Osmeña Circle" label is just outside the top edge). But at the initial district view the 15 unselected routes (5 px at 0.35 opacity) cannot be seen against the OSM tiles in light or dark mode. Only route 1 is visible (`a2-1024-light-initial.jpg`, `a2-1440-dark-initial.jpg`). |
| AC-21 Attribution | PASS | "© OpenStreetMap contributors", bottom left, linking to `https://www.openstreetmap.org/copyright`. It sits fully inside the map at 1440, 1024, 375 and 320, in light and dark, with dark surface and light text in dark mode. |
| AC-22 Map type toggle | PASS | "Satellite, coming soon" is `aria-disabled`. Pressing it leaves Map `aria-checked=true`. |
| AC-23 Zoom | PASS / partly NOT TESTED | Zoom in/out are 44×44. Zoom out is disabled at z13 and Zoom in at z18. Arrow keys pan when the container has focus. The mouse wheel over the map scrolls the page and does not zoom (zoom unchanged, page scroll container moved 259 px). `+`/`-` keys are NOT TESTED: the browser tool sends them with keyCode 0, which Leaflet ignores. |
| AC-26 / AC-44 No image markers / no pins | PASS | No requests for `marker-icon*.png` or `marker-shadow.png`. The only markers are 6 empty transparent label anchors (5 landmarks + the selected-route label). There are no numbered circles. |
| AC-27 Resize | PASS, with defect BUG-2 | 1440 → 375 → 1440: 0 of 180 tile sample points unpainted after 1 s, and the selected route stays highlighted (`ss-1440-light-after-resize-roundtrip.jpg`). But crossing 1200 px re-creates the Leaflet map, and the view resets to the district zoom. |
| AC-31 Theming | PASS (pre-existing contrast issue noted) | Dark mode: the tile pane gets `invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)`, and route colors and the outline (`#A2C9FF`) stay unfiltered. Tooltips, attribution and zoom buttons are dark (rgb 12,14,17) with light text. Live switch (System + colorScheme toggle while on the page): the filter is cleared, it is the same map container (DOM tag kept), and the zoom and selection are kept. |
| AC-32 No horizontal scroll | PASS | `scrollWidth == innerWidth` at 1440, 1024, 375 and 320 (light and dark). No elements outside the viewport. Names and streets wrap. At 320 the QR and buttons wrap below the identity block (QR top 1102 > name bottom 1039). |
| AC-33 Map height | **FAIL (spec conflict)**, BUG-5 | Measured 458 at 1440, 398–400 at 1024, 258 at 375 and 260 at 320. This matches the implemented formula, but AC-33 says `mapHeight(375) === 300`, while the plan's own formula (`< 400 → 260`) gives 260. |
| AC-34 Shell per width | PASS | Persistent sidebar at 1440/1024 with Street Sweepers current. App bar + nav sheet at 375/320. |
| AC-35 Roster rows (browser) | PASS | Rows are role=button and 44 px tall. Label example: "Route 9, CONAHAP, MA. DULCE, Sanciangko / ACT". The selected row has `aria-pressed=true` and a left accent bar. Tab order: search → row 1 → row 2…; focus ring `2px solid rgb(0,39,74)`. Space and Enter select. |
| AC-36 Map a11y and stacking | PASS, with defect BUG-3 | Region "District 2 route map". Each line is focusable (`tabindex=0`, role button, `aria-label` "Route N — NAME", `aria-pressed`) with a drop-shadow focus halo, and Enter selects it. The account menu (1440) and nav sheet (375) render above the map and its controls (`ss-1440-dark-account-menu-above-map.png`, `ss-375-dark-navsheet-over-map.jpg`). |
| AC-37 Touch targets and labels | **FAIL** (BUG-4) | "Print Sweeper ID" and "Verify QR" render 137×32 (< 44). Everything else is ≥ 44: rows 44, zoom 44×44, Map/Satellite 93×44, top-bar 179×44, sidebar items 44–72. All interactive elements have names. |
| AC-38 Non-color cue | PASS | Route numbers are shown in rows, the card shows "Route #N", and the selected line has a "Route N" map label. |
| AC-43 Regressions | PASS | As Super Admin, `/vendors` (registration, batch queue), `/vendors/CEB-VND-2026-0136` (pass view), `/accounts` (list loads), `/settings` (Light/Dark/System switch works) and sign-out all work (`ss-regression-*.jpg`). |
| AC-45 Path lines | PASS | 16 polylines in the route colors (#D946EF … #1D4ED8, matching the table). Each has distinct start/end points inside the outline. |
| AC-47 Non-color cue / tooltip | PASS (hover tooltip verified pre-A2) | Permanent "Route N" label on the selected line. Hovering route 15 showed "Route 15 — FORMENTERA, CARINA" (pre-A2). On A2, a hover tooltip "Route 4 — MANSUETO, MAE" was seen in a screenshot (`a2-route11-z17-dark.png`). Every line has `aria-label` "Route N — NAME". |
| AC-48 Light/dark + responsive | PASS except BUG-1 | AC-44 to AC-47 hold at all 4 widths in both themes. Dimmed-route visibility (BUG-1) applies in both themes. |
| **AC-51 On the road at every zoom (A2)** | PASS | Each route was selected (fit at z16–17). Routes 1, 6, 9, 13, 14 and 16 were also inspected at **z18**. In all 16 the line follows the road (carriageway) of a street with no cuts across blocks or buildings. Routes 1, 4 and 14 step between the dual carriageways of Osmeña Blvd at junctions, which is still on the road. Evidence: `a2-route01-z18.png`, `a2-route06-z18.png`, `a2-route09-z18.png`, `a2-route13-z18.png`, `a2-route14-z18.png`, `a2-route16-z18.png`, `a2-route02-z17.png`, `a2-route11-z17-dark.png`. Routes 3, 4, 5, 7, 8, 10, 12 and 15 were confirmed visually at z16–17 (not saved). The intended 5/11 overlap at Pelaez / P. del Rosario was not flagged. |
| **AC-52 Assigned area (A2)** | PASS | Visible street labels match the assignment: 1/2/4/14 Osmeña Boulevard, 3 and 13 P. del Rosario Street, 5 Pelaez (beside CNU), 6 and 7 Natalio Bacalso Avenue (CCMC → Elizabeth Mall), 8 Panganiban corridor, 9 and 10 Sanciangko Street (10 runs east toward Colon), 11 Pelaez → USC, 12 R. R. Landon Street, 15 Junquera Street, 16 F. Ramos. Street names under the line were partly hidden at z18 for 9/16, so those were judged by position and the cross streets. |
| AC-49/50 | n/a (code/unit) | The browser network log has no requests to OSRM, Overpass or Nominatim. |
| Console | PASS (warning noted) | No errors. One warning, before A2: "Blocked aria-hidden on an element because its descendant retained focus" on a route `<path>` (see BUG-3). On the A2 build, only React DevTools info messages appeared. |

## Bugs

### BUG-1 (Major): unselected routes are effectively invisible on the district map
- **Repro:** Open `/street-sweepers` at 1024 or 1440, in light or dark.
- **Expected:** All 16 color-coded routes are discernible, so the map works with the roster as a legend (AC-20, "16 colored route lines").
- **Actual:** Only the selected route (route 1, 8 px, opacity 1) is visible. The other 15 are 5 px at 0.35 opacity over the colored OSM tiles, and they disappear into the road casing, especially on Osmeña Blvd and N. Bacalso, whose tile colors are orange and yellow.
- **Evidence:** `a2-1024-light-initial.jpg`, `a2-1440-dark-initial.jpg`.
- **Hint:** `routeStyle` / `MapTokens.dimOpacity` in `RouteMap/map-style.ts` and `src/constants/theme.ts`. Consider a higher dim opacity (about 0.6) or a white casing under each line. AC-18 fixes 0.35, so this needs a planner/design decision.

### BUG-2 (Minor): the map is re-created when the layout crosses the 1200 px breakpoint
- **Repro:**
  1. At 1440, select route 13 (the map fits to it).
  2. Resize to 375.
- **Expected:** The same map instance keeps the fitted view of the selected route (AC-27 / AC-46).
- **Actual:** A new Leaflet container is created, and the view resets to the district zoom (z14). Route 13 stays highlighted, but it is no longer zoomed to. Resizing within one layout (1024 → 375) keeps the instance.
- **Hint:** `StreetSweepersScreen.tsx`. The two-column and one-column branches mount `RouteMapCard` at different tree positions. Either keep one tree, or re-run the fit for `selectedRoute` on mount.

### BUG-3 (Minor, a11y): focus is lost after selecting a route line with the keyboard
- **Repro:**
  1. Tab or focus a route line.
  2. Press Enter.
- **Expected:** The route is selected and focus stays on the line.
- **Actual:** The route is selected, but `document.activeElement` becomes `<body>`. The console also warned "Blocked aria-hidden on an element because its descendant retained focus" on a route `<path>`, because the hit lines carry `aria-hidden=true`.
- **Build:** Seen before A2. Not re-checked after A2.
- **Hint:** `LeafletRouteMap.web.tsx`. `bringToFront()` / re-render re-inserts the SVG path. Restore focus after selection, and make sure hit lines cannot take focus.

### BUG-4 (Minor, AC-37): selected-card buttons are below the 44 px touch target
- **Repro:** Inspect "Print Sweeper ID, coming soon" and "Verify QR, coming soon".
- **Expected:** ≥ 44×44, or a hit area that reaches 44.
- **Actual:** 137×32 at all widths.
- **Hint:** `SelectedSweeperCard.tsx` uses `size="sm"`. Use `md`, or add a min height or hit area. These are disabled today, so the impact is low.

### BUG-5 (Minor, spec conflict): AC-33 vs the `mapHeight` formula at 375 px
- AC-33 requires `mapHeight(375) === 300`.
- The plan's formula (`< 400 → 260`), the implementation and the unit test all give 260. The browser shows 258.
- This needs a planner decision. Either fix the AC text or change the breakpoint.

### BUG-6 (Cosmetic): crowded map at 320 px
- At 320 px (map 238×260), the selected "Route N" label can sit against or under the zoom buttons.
- The zoom controls and the attribution together cover about a third of the map (`ss-320-dark-map.jpg`).

### Pre-existing (not caused by this feature; for the backlog)
- **Dark-mode sidebar contrast.** In dark mode the active sidebar module subtitle has about 1.4:1 contrast: `#D3E4FF` on `#A2C9FF`, as in "Assignment & QR" and "IDs, QR & XLS Print". This is the same on `/vendors`, so it comes from SidebarNav `Module`.
- **Fixed mobile chrome.** At 375 the app bar, breadcrumb and top-bar actions take a fixed 250 of 812 px, so the map is partly covered while scrolling. `/vendors` is identical (250 px).
- **`/home` for streetSweeper-only users.** It shows "No modules available yet". This is known and accepted (plan Q3).

### Resolved by Amendment A2 (seen before 04:07, no longer reproducible)
- Pre-A2 straight-line routes did not follow their streets.
  - Measured against OSM street centerlines: routes 6 and 7 were about 500 m from N. Bacalso, 9 was about 250 m from Sanciangko, and 5, 8, 11, 12, 13 and 15 were 100–350 m off.
  - The landmarks CCMC, Elizabeth Mall and Cogon Ramos were 300–400 m off.
- This is fixed in the A2 build, where landmarks now come from OSM. Evidence is kept in `screenshots/old-build/`.

## Not tested
- `+`/`-` keyboard zoom: the tool cannot send these keyCodes.
- On the A2 build: mouse click and touch tap on a line, Enter on a focused line, and BUG-3 focus loss. These passed or failed on the pre-A2 build and were not repeated because `LeafletRouteMap.web.tsx` changed.
- Real touch events: the mobile emulation delivers clicks as mouse events.
- Native iOS/Android: out of scope (web-first).
- Amendment A3 (AC-53/54, sidebar shows only the current module's workflows group) arrived after this pass and is not covered. The AC-3 PASS above reflects the pre-A3 sidebar, where both workflow groups showed for Super Admin. The coordinator will have it re-checked.
