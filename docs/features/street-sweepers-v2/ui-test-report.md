# UI test report: street-sweepers-v2

**Current overall verdict (cycle 2 re-test, after fix cycle 1): PASS.** Both cycle 1 defects are verified fixed, in code, by tests and in the browser. Every [web] criterion now has a passing result. Two sub-checks are still NOT TESTED or only partly tested (see "Still not covered"), and I judged neither to block PASS. The acceptance reviewer should confirm that judgment.

The cycle 1 report follows unchanged, for the record, and the cycle 2 section is at the end. Cycle 1 verdict: FAIL, because of coverage gaps and SSV2-UI-1.

---

# Cycle 1

## Environment and sources

| Item | Value |
| --- | --- |
| Date | 2026-12-06 (Sunday), about 21:15–21:45 Manila |
| Platform | Web only. The portal is tested web-first, and no mobile simulator was used. |
| [web] evidence | **Run by the orchestrator** in the Claude desktop built-in browser (Chromium). The QA agent has no browser tool. File: `/Users/fullscale/Library/Application Support/Claude/side-session-notes/local_a03573ff-2034-41dd-a070-7de5d93bb3a5/ssv2-browser-evidence-cycle1.md` |
| Dev server | `expo start --web` at http://localhost:8092, Expo SDK 58 (`expo ~58.0.26`) |
| Backend | Firebase emulators on 127.0.0.1: Auth 9099, Firestore 8080, Functions 5001, Storage 9199. Project namespace citypass-29c3b. Nothing touched production. |
| Data | `npm run seed:sweepers -- --force`: 1 district, 16 routes, 16 sample cleaners, 14 assignments |
| Account (web) | Emulator Super Admin `qa-adminonly`, dark theme |
| Screenshots | None. The QA agent had no browser, and the orchestrator's evidence is a text log. Nothing in this report is backed by a screenshot. |

### Commands run by the QA agent this cycle

| Command (run from `citypass-portal/` unless noted) | Result |
| --- | --- |
| `npx jest` on the 16 sweeper, routing and web-router suites: `src/screens/sweepers` (StreetSweepersScreen, route-views, map-style, route-map-web.router, CleanersScreen, DistrictsRoutesScreen, polygon-editor-web.router); `src/navigations/__tests__/street-sweepers-routing`, `role-routing`; `src/hooks/__tests__/use-now`; `src/services/__tests__/sweepers.firebase`; and `src/utils/__tests__/` polygon-draft, route-color, sweeper-forms, sweeper-schedule, sweeper-search | **16/16 suites, 194/194 tests pass** across both projects (native and web) |
| `CI=1 npx expo export -p web --output-dir /private/tmp/claude-502/s/384351347035/scratchpad/web-export` | Exit 0. Details below. |
| Headless Chromium probe (Playwright from the npx cache, script in the scratchpad) of `http://localhost:8092/` and `/street-sweepers` while signed out | No HTTP 4xx or 5xx responses, and no console errors. Both pages redirect to `/login`. |
| The same probe fetched OSM tiles at z13, z16 and z18 over Cebu, the dev server's `/favicon.ico`, `/favicon-32.png`, `/apple-touch-icon.png`, `/manifest.json`, `/logo192.png` and `/logo512.png` | All return 200 |

The QA agent did not run `npx tsc --noEmit`, `npx expo lint` or the full `npx jest` this cycle. The backend gates (AC-40) were also out of scope for the QA agent.

### Leaflet chunking (part of AC-17 and AC-39)

- `index.html` loads three scripts eagerly: `__expo-metro-runtime-*.js`, `__common-*.js` and `entry-*.js`. None of them contains Leaflet code. The checks looked for the `"1.9.4"` version string, `leaflet-pane` and `MapContainer`.
- Leaflet 1.9.4 and react-leaflet are only in `leaflet-chunk-61887a13….js` (194 KB). That chunk is loaded on demand by `loadLeafletMap` (the route `index-d681…js`) and `loadPolygonEditor` (`areas-…js`). **PASS.**
- Note: `leaflet.css` (10.5 KB) is linked eagerly from `index.html`. That is CSS, not Leaflet JS code, so it is acceptable under AC-39.

## Per-AC results ([web] and UI parts)

Source key: **O** = the orchestrator's browser evidence. **J** = Jest run by the QA agent this cycle. **X** = export or code check by the QA agent this cycle.

| AC | Result | Source | Notes |
| --- | --- | --- | --- |
| AC-4 Portal guard [pc] | PASS | J | `street-sweepers-routing.test.tsx` passes |
| AC-5 Sidebar [pc + web] | PASS [pc]; **NOT TESTED** [web] | J | The evidence does not cover sidebar items, `aria-current` or the 375 px nav sheet |
| AC-6 Create [pc + web] | PASS | O, J | Empty save shows "Enter the cleaner's full name". "Sample, Romeo" added as CEB-SWP-2026-0017 with the banner, and the row appears. The server-side `fieldErrors` path was covered by Jest only. |
| AC-7 Edit | PASS | O, J | Renamed to "SAMPLE, ROMEO JR", and "…was saved." showed |
| AC-8 Deactivate (portal part) | PASS | O, J | The confirm dialog text includes the count ("Their 1 active assignment will end…"). The result banner reads "1 assignment ended". ALPHA left the Active list, and route 1 became "Unassigned". The evidence does not cover the Inactive and All filters, which Jest covers. |
| AC-10 Inactive excluded from picker | PASS | O, J | 0016 and 0001 (inactive) are not listed |
| AC-11 Cleaners list UI [web] | PASS [pc]; **NOT TESTED** [web] | J | The evidence does not cover search ("alpha"/"0001"), row text or the 44 px targets |
| AC-14 Draw a route [pc + web] | PARTIAL: PASS for what was run; **NOT TESTED** for the rest | O, J | Three map clicks added numbered markers 1–3, a polygon preview and "Points (3)". The route saved as 17, and the map showed it gray and "Unassigned". Not run in the browser: a 4-point draw, dragging point 2, Undo/Remove/Clear clicks, "Add point at map centre", the lat/lng field, and the bow-tie error. Jest covers those. |
| AC-15 Edit shapes [web] | **NOT TESTED** | none | Editing route 3 or the District 2 outline was not run in the browser |
| AC-17 Lazy editor [wr + code] | PASS | J, X | `polygon-editor-web.router.test.tsx` passes. Leaflet is only in the async chunk (see above). |
| AC-20 Create and end in the portal [pc + web] | PARTIAL: create PASS; **NOT TESTED** for End and conflicts [web] | O, J | Assigned to unassigned route 1 with Mon–Fri, 4:00–8:00 AM. The card shows "Mon–Fri · 4:00–8:00 AM", and the roster shows "SAMPLE, ROMEO JR, Off shift" in gray, without the route colour. End with confirm and the inline conflict messages were not run in the browser. |
| AC-24 Colour cues [web] | PASS for stroke, fill and row text; **NOT TESTED** for polygon accessible names and tooltips [web] | O, J | Checked-in route: #E70CE7 (= `SweeperRouteColors[0]`), solid stroke, 0.35 fill. Gray routes: #6B7280, dash `6 5`, weight 2, 0.15 fill. Rows show "Unassigned", "Off shift", "Awaiting check-in" and "Checked in 9:17 PM". |
| AC-25 Live recompute [pc] | PASS | J | |
| AC-30 Gray until check-in, then coloured [web] | Steps 1–4 **PASS** (dark theme). Step 5 **NOT TESTED**. | O | 1: route 1 "Awaiting check-in", routes 2–14 "Off shift" (correct for Sunday night), routes 15–16 "Unassigned", all gray, header "0 of 16". 2: outside returns `failed-precondition outside-route`. The extra cases low-accuracy and no-active-shift also failed as expected. 3: inside succeeded, and after Refresh route 1 read "Checked in 9:17 PM" (correct Manila time for 13:17:53Z), with a solid fill in its colour. 4: the other routes stayed gray, and the header read "1 of 16". Step 5 needs light theme, and both 1440 and 375 px for this flow, which the evidence does not cover. |
| AC-33 Real data and district selection [web] | PARTIAL | O, J | The "M of R routes checked in" chip works (0 → 1 of 16). Only one district exists in the seed, so the district-switch URL, reload and unknown-id fallback were not tested in the browser. The title and "N Active Cleaners" are not in the evidence. Jest passes. |
| AC-34 Selection sync [web] | PASS [pc]; **NOT TESTED** [web] | J | |
| AC-35 Empty and error states [pc] | PASS | J | |
| AC-37 Responsive and theme [web] | PARTIAL: PASS at 375 and 1440 (dark); **NOT TESTED** at 1024, 320, light theme, dialogs at 320, and menus above maps | O | `scrollWidth == clientWidth` (375) on all three pages, and the two-column layout works at 1440 |
| AC-38 Accessible controls [web] | PASS [pc]; **NOT TESTED** [web] | J | The evidence says keyboard focus on vertex markers was not checked. Tab order was not checked either. |
| AC-39 Portal gates [cmd] | PARTIAL | J, X | The sweeper suites pass and the export passes. tsc, lint and the full jest run were not run by the QA agent. |
| AC-42 No regressions [web] | **NOT TESTED** | none | /vendors, /accounts, /settings, sign-out, and the streetSweeper-only landing page were not checked |

The backend-only ACs (AC-1–3, 9, 12, 13, 16, 18, 19, 21–23, 26–29, 31, 32, 36, 40, 41) have no [web] or UI part. Their gates belong to the developer or reviewer runs and were not re-run here.

## Defects

### SSV2-UI-1: Gray routes are close to invisible on the dark-theme map at the default zoom (Medium, from observation O1)

- **Steps:** Sign in as Super Admin in dark theme. Open `/street-sweepers?district=district-2` with the seed data loaded and nothing checked in. Look at the map at its default fit-to-district zoom.
- **Expected:** All 16 routes are visible as gray dashed shapes. AC-24 and U4 say gray is a state shown on the map, and the caption tells users that "Gray routes are unassigned, off shift, or awaiting check-in".
- **Actual (orchestrator evidence):** The gray routes (#6B7280, dashed `6 5`, weight 2, fill 0.15) are very hard to see on the darkened tiles. They only become faintly visible after zooming in twice. Since nothing is checked in, almost every route is gray most of the time, so at first load the map effectively shows only the district outline.
- **Cause:** The implementation matches the plan's exact values (plan line 358, `MapTokens.idlePolygonWeight: 2`, `idleFillOpacity: 0.15`). AC-36 only checks the gray against the casing colour (`#0C0E11`), not against the actual dark tiles (`invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)`). The dark casing under a thin dashed gray line adds very little contrast against dark tiles. So no AC fails as written. This is a design and spec gap.
- **Suggested direction (for the planner or developer):** In dark theme, raise the idle stroke weight to 3 or more and the opacity or fill, or use a lighter idle gray. Then check it in the browser in both themes.
- **Light theme:** Not checked.

### SSV2-UI-2: An all-day shift reads "12:00 AM–12:00 AM", and the End-time picker labels 24:00 as "12:00 AM" (Low, from observation O2)

- **Steps:** Open `/street-sweepers/cleaners` with the seed loaded. Find the cleaner who has route 1's every-day assignment. Separately, open Assign cleaner and scroll to the end of the End time list.
- **Expected:** An all-day shift (0–1440) is clearly a 24-hour shift, for example "All day" or "12:00 AM–12:00 midnight". The last End option is clearly the end of the day.
- **Actual:** The text reads "Every day 12:00 AM–12:00 AM", which looks like a zero-length shift. In the code, `formatShift(0, 1440)` returns "12:00 AM–12:00 AM" (`src/utils/sweeper-schedule.ts`). The End picker uses `formatMinute` for `END_MINUTES`, so 1440 also shows as "12:00 AM" (`AssignmentDialog.tsx`, line 210).
- **AC impact:** None. The plan does not define the label for 1440, and the stored data and status logic are correct (the all-day route was "Awaiting check-in" at 21:15). This is a readability issue only.

## Observations judged acceptable or unresolved

- **O3, console "404 (Not Found)" errors: no defect is assigned; the source is not identified.** The following were checked and ruled out:
  - App shell assets (favicon.ico, favicon-32, apple-touch-icon, manifest and logos) all return 200 from the dev server.
  - OSM tiles at z13, z16 and z18 over Cebu return 200, and `MIN_ZOOM` is 13, so tile requests stay in range.
  - Leaflet's CSS image references (`images/marker-icon.png`, `layers.png`) are not shipped in the export. They are also not requested, because every marker is an `L.divIcon` and no layers control is rendered.
  - All eight sweeper callables exist in `functions/src/index.ts` and succeeded in the run.
  - The signed-out pages load with no 4xx responses.

  The remaining candidates need a signed-in session:
  - Storage emulator photo URLs on other pages (for example vendor photos, if the session visited `/vendors`)
  - dev-server source-map requests

  Next step: record the failing URLs from DevTools > Network (filter by status 404) on `/street-sweepers`, `/cleaners` and `/areas`. The AC list does not cover console errors.
- **O4, mouse-wheel zoom does nothing: acceptable, by design.** `scrollWheelZoom={false}` is set in both `LeafletRouteMap.web.tsx` and `LeafletPolygonEditor.web.tsx`. This carries over the v1 plan decision (`docs/features/street-sweepers/feature-plan.md`: the wheel scrolls the page, and the map zooms with the +/- buttons, which are 44 px, and with the keyboard). The +/- buttons were confirmed working.

## What is needed to reach PASS

1. Fix SSV2-UI-1, or get a planner or acceptance decision that the dark-mode gray visibility is acceptable. Then re-check it in the browser in both themes.
2. Run the missing [web] checks:
   - AC-30 step 5 (light theme, 1440 and 375 px)
   - AC-37 (1024 and 320 px, light theme, dialogs at 320 px, menus above maps)
   - AC-15
   - AC-14 (drag, Undo/Remove/Clear, keyboard add, bow-tie error)
   - AC-20 (End and conflict messages)
   - AC-5 and AC-34 [web]
   - AC-38 (vertex marker focus, tab order)
   - AC-42
3. Optional: identify the O3 404 URLs.

---

# Re-test (cycle 2)

## Environment and sources

| Item | Value |
| --- | --- |
| Date | 2026-12-06 (Sunday), about 21:20–21:50 Manila |
| [web] evidence | **Run by the orchestrator** in the Claude desktop built-in browser (Chromium). File: `/Users/fullscale/Library/Application Support/Claude/side-session-notes/local_a03573ff-2034-41dd-a070-7de5d93bb3a5/ssv2-browser-evidence-cycle2.md` |
| Setup | Same dev server (localhost:8092, hot-reloaded with the fix) and the same emulators on 127.0.0.1. Re-seeded with `--force` after the fix. |
| Accounts | Super Admin `qa-adminonly`, then the emulator-only streetSweeper `qa-ss-v2` for AC-42 |
| Fix under test | "Fix cycle 1" in `implementation-notes.md`: SSV2-UI-1 (per-theme `MapTokens.idleStroke`, weight 3) and SSV2-UI-2 ("All day" / "12:00 midnight") |
| Screenshots | None (the QA agent has no browser, and the evidence is a text log) |

## Commands run by the QA agent this cycle

| Command (from `citypass-portal/`) | Result |
| --- | --- |
| `npx jest` on the same 16 sweeper, routing and web-router suites as cycle 1 | **16/16 suites, 202/202 tests pass** (194 in cycle 1, plus the new regression tests) |
| `npx jest --verbose` on `route-color.test.ts`, `sweeper-schedule.test.ts`, `StreetSweepersScreen.test.tsx`, `CleanersScreen.test.tsx` | 72/72 pass. Regression tests present: "gray routes stay visible on the tiles (SSV2-UI-1)" (route-color), "an all-day shift reads \"All day\" and an end of 1440 reads \"12:00 midnight\"" (sweeper-schedule), "labels an end of 24:00 \"12:00 midnight\" and shows a 0–1440 shift as \"All day\"" (StreetSweepersScreen), and "summarizes a 0–1440 shift as all day" (CleanersScreen). |
| Code reading (grep and sed) of the fix | See "Fix verification" below |

I did not re-run `tsc`, lint or the full Jest suite this cycle. The fix specialist reports tsc 0, lint 0 and 91/91 suites with 999 tests. The web export was not re-run, because the fix only changed pure TS and `pathOptions` and no imports, so the chunk graph is unchanged.

## Fix verification

### SSV2-UI-1: VERIFIED FIXED

- **Code:**
  - `src/constants/theme.ts` defines `idleStroke: { light: '#6B7280', dark: '#9CA3AF' }` and `idlePolygonWeight: 3`.
  - `routeStatusStyle(kind, scheme, number, selected)` in `src/utils/route-color.ts` uses `MapTokens.idleStroke[scheme]` and the dash `idleDash` for every gray state. Its only map call site is `LeafletRouteMap.web.tsx:71`.
  - The polygon editor's context routes use `idleContextStyle(scheme)` (`LeafletPolygonEditor.web.tsx:155`).
  - The style takes no width input, so it is the same at every viewport size.
- **Tests:** The new "gray routes stay visible on the tiles" tests check, per theme:
  - ≥ 3:1 against a representative tile and against the casing
  - a dashed stroke of ≥ 3 px
  - the editor context contrast
  - ≥ 40 RGB distance from every route colour

  They pass.
- **Browser (orchestrator):**
  - Dark, 1440: gray routes are `#9CA3AF`, weight 3, dash `6 5`, fill 0.15, and "clearly visible on the dark tiles at the default zoom".
  - Light: gray routes are `#6B7280`, weight 3, dashed, and clearly visible.
  - The values in the DOM match the code exactly.
- **Deviation:** The plan (line 358) says `routeIdle` at weight 2, and the code now differs. The orchestrator directed this change and the implementation notes record it. AC-24's wording ("gray states use `MapTokens.routeIdle` with the dashed stroke") is still met in light theme. In dark theme the gray is a different token. I accept this as the intended fix, but the acceptance reviewer should note the plan amendment.

### SSV2-UI-2: VERIFIED FIXED

- **Code:**
  - In `src/utils/sweeper-schedule.ts`, `formatMinute(1440)` returns `END_OF_DAY_LABEL` ("12:00 midnight"), and `formatShift(0, 1440)` returns `ALL_DAY_LABEL` ("All day").
  - `cleaner-summary.ts` turns this into "<days>, all day".
  - The End picker (`AssignmentDialog.tsx`) uses `formatMinute`, so its 1440 option reads "12:00 midnight". Start option 0 still reads "12:00 AM".
- **Tests:**
  - `formatShift(0,1440)` gives "All day".
  - `formatShift(1200,1440)` gives "8:00 PM–12:00 midnight".
  - `formatShift(15,1440)` gives "12:15 AM–12:00 midnight".
  - End option 1440 shows "12:00 midnight", and the card shows "Every day · All day".
  - The Cleaners summary shows "Every day, all day".

  All pass.
- **Browser (orchestrator):** At 320 px, the Cleaners list shows "Route 1 · District 2 · Every day, all day".

## New observations this cycle

- **O5, first click after navigation did not select route 15 (orchestrator, not reproducible): no defect assigned.** The Assign dialog opened for route 1, which was still selected. A second click worked, and the issue could not be reproduced. The likely cause is a click during the initial data load. If it happens again, record it with the exact timing. It is not a blocker: AC-34 selection sync passed by both clicking and keyboard.
- **O3, 404 console errors: closed.** They did not come back on a fresh load. All 27 stored entries were tagged "from an earlier page load", and no same-origin resource returned ≥ 400. They were most likely dev-server or HMR reloads, not a feature defect.

## Final per-AC table ([web] and UI parts; cycles 1 and 2 combined)

Source key:
- **O1 / O2** = orchestrator browser evidence from cycle 1 / cycle 2
- **J** = Jest run by the QA agent (cycle 2: 16 suites, 202 tests)
- **X** = export or code check by the QA agent

| AC | Result | Source | Evidence |
| --- | --- | --- | --- |
| AC-4 Portal guard [pc] | PASS | J | Routing test passes. Also seen live in AC-42: streetSweeper going to /vendors is redirected to /home. |
| AC-5 Sidebar [pc + web] | PASS | J, O2 | `aria-current="page"` is only on "Street Sweepers" and "Cleaners" at /cleaners. At 320 px the nav sheet lists the items, including "QR Field Verification, coming soon", navigates to /areas and closes. |
| AC-6 Create [pc + web] | PASS | J, O1 | Inline blank-name error. Created as CEB-SWP-2026-0017, with the banner and the row. |
| AC-7 Edit | PASS | J, O1 | Rename saved |
| AC-8 Deactivate (portal) | PASS | J, O1, O2 | The confirm text includes the count, and the result says "1 assignment ended". The Inactive filter lists ALPHA and PAPA with Reactivate (O2). |
| AC-10 Picker excludes inactive | PASS | J, O1 | |
| AC-11 Cleaners list UI | PASS | J, O2 | "0003" leaves CHARLIE. The accented "RÓMEO" matches ROMEO JR. The status filter works. Edit is 88×44 and Deactivate is 133×44. The summary text format is shown. |
| AC-14 Draw a route | PASS | J, O1, O2 | Numbered markers and preview. The vertex list shows coordinates. Dragging point 2 updated its row. Remove, Undo and Clear work. The keyboard "Add point at map centre" and the typed lat,lng both add points. The bow-tie shows "The shape must not cross itself." and disables Save. Route 17 saved and showed gray and "Unassigned" on the map. |
| AC-15 Edit shapes | PASS | O2 | Route 3: dragged and saved, and the Firestore doc point changed. District 2 outline: dragged and saved. *Gap:* the evidence confirms the change in Firestore, not by looking at the reloaded map screen. That is acceptable, because the map reads the same doc. |
| AC-17 Lazy editor | PASS | J, X (cycle 1) | Leaflet is only in the async chunk |
| AC-20 Create and end | PASS | J, O1, O2 | Create (cycle 1). The cleaner-conflict message appears inline and the dialog stays open. End with confirm leaves the card with "No cleaner is assigned…" and the row with "Unassigned". |
| AC-24 Colour and text cues | PASS | J, O1, O2 | Solid colour fill when checked in, dashed theme gray otherwise. Row status texts are shown. The polygon names read "Route 1 — Fuente Circle — Unassigned", and the tooltips read "Route 1 · Checked in 9:29 PM". |
| AC-25 Live recompute [pc] | PASS | J | |
| AC-30 Gray until check-in, then coloured | PASS | O1, O2, code | Steps 1–4 pass (cycle 1, dark). Step 5: after the fix and re-seed, the inside check-in coloured route 1 in both **dark and light at 1440**, and the other routes stayed dashed gray. *375 px:* the colour was not re-observed at 375 after the check-in. The cycle 1 375 px dark check covered layout only. I accept it, because `routeStatusStyle` has no width input (verified in code), so the polygon style is the same at every width. |
| AC-33 District selection | PASS | J, O2 | Choosing "QA District" updates the URL `?district=`, the title, the heading and the outline, and shows the empty roster message with the map still rendered. Reload keeps the district. `?district=nope` falls back to District 2. The "N of R routes checked in" chip works. *Gap:* the evidence doesn't quote the "N Active Cleaners" chip. Jest covers it, so it is non-blocking. |
| AC-34 Selection sync | PASS | J, O2 | Search "7" and "charlie" filter the roster, and the selection survives. Tab to a polygon and press Enter to select route 5. |
| AC-35 Empty and error states [pc] | PASS | J (plus O2 empty-routes message) | |
| AC-37 Responsive and theme | PASS (one sub-check partial) | O1, O2 | No horizontal overflow at 1440 and 375 (dark), 1024 (light) and 320 (light) on all three pages. The Add cleaner dialog fits at 320. The District select and pickers open above the map at 1440. *Partial:* "the account menu and nav sheet render above the maps" was not explicitly shown over a map. See "Still not covered". |
| AC-38 Accessible controls | PASS (one sub-check partial) | J, O2 | Vertex markers have aria-label "Point N", tabIndex 0, and can be focused. Polygons are focusable. Day checkboxes, names and alerts are covered by Jest. *Partial:* tab order across all three screens was only spot-checked. See "Still not covered". |
| AC-39 Portal gates | PASS (partly this cycle) | J, X | The sweeper suites pass this cycle, and the export passed in cycle 1. tsc, lint and the full jest run come from the fix specialist's run this cycle, not mine. |
| AC-42 No regressions | PASS | O2 | /vendors, /accounts and /settings render with no alerts. Sign-out goes to /login. A streetSweeper-only user lands on /street-sweepers, /vendors redirects to /home, and the sidebar has no Vendor Management. |

The backend-only ACs (AC-1–3, 9, 12, 13, 16, 18, 19, 21–23, 26–29, 31, 32, 36, 40, 41) have no [web] or UI part, and the QA agent did not re-run them.

## Defects (final status)

| ID | Severity | Status |
| --- | --- | --- |
| SSV2-UI-1: gray routes nearly invisible on the dark map | Medium | **VERIFIED FIXED** (code, regression tests, browser in both themes) |
| SSV2-UI-2: all-day shift reads "12:00 AM–12:00 AM" | Low | **VERIFIED FIXED** (code, regression tests, browser at 320 px) |

There are no open defects.

## Still not covered (NOT TESTED or partial), and whether each blocks PASS

1. **AC-38 tab order across all three screens: only spot-checked** (search → filter → rows, and polygons are focusable). The orchestrator did not do a full Tab walk. **Non-blocking:** every control is a standard focusable element in DOM order, and no `tabIndex > 0` was reported. A full walk is recommended for the release review.
2. **AC-37 account menu and nav sheet drawn above a map: not explicitly shown over a map.** The nav sheet was opened at 320 px, and the District select and pickers were shown above the map at 1440. **Non-blocking:** no clipping was reported in any check. Recommend opening the account menu on `/street-sweepers` once.
3. **AC-30 colour at 375 px after the check-in: not re-observed.** Accepted, because the code is width-independent (above).
4. **tsc, lint and the full Jest run this cycle** come from the fix specialist, not the QA agent. The acceptance reviewer should rely on its own gate run.

## Overall verdict (cycle 2): PASS

Both defects are verified fixed, and every [web] AC has passing evidence. The remaining gaps are the partial sub-checks in items 1 and 2, which I judged non-blocking. If the acceptance reviewer requires those sub-checks to be fully run, the verdict becomes FAIL until they are, because they are not covered here.
