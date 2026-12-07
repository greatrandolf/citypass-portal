# Implementation notes: street-sweepers

Implements `feature-plan.md` (D1–D9, Q1–Q4 defaults, AC-1…AC-43), **Amendment A1** (route lines instead of pins, AC-44…AC-48) **Amendment A2** (routes follow real streets, AC-49…AC-52) and **Amendment A3** (one workflows group at a time, AC-53, AC-54).

## Dependencies
Installed with `npx expo install` (from `citypass-portal/`):

| Package | Version | Notes |
|---|---|---|
| `leaflet` | 1.9.4 | `^1.9.4` (not 2.x) |
| `react-leaflet` | 5.0.0 | peers `leaflet ^1.9.0`, `react ^19.0.0`, `react-dom ^19.0.0`: satisfied (React 19.3.0) |
| `@types/leaflet` (dev) | 1.9.23 | |

All three are pure JS/CSS. No native module, no development build, no `app.json` change. `npx expo-doctor` raised no React Native Directory warning for leaflet, so no `expo.doctor` exclude was added.

## Doc check
This session had no web-fetch tool, so the versioned Expo docs listed in the plan could not be read. Instead, behavior was verified locally:
- **CSS imports.** `npx expo export -p web` emits `leaflet.css` and `route-map.css` as eager stylesheets in `index.html`.
- **Platform files.** `.web.tsx` resolution next to a `.tsx` default works: the native Jest project renders `RouteMap.tsx`, and the web-router project and the web export use `RouteMap.web.tsx`.
- **Nested guard.** The nested `Stack.Protected` with `redirectTo` works, as the routing tests show.
- **Code splitting.** The `import()` chunk works with `web.output: "single"`: `LeafletRouteMap-*.js` is a separate async chunk.

## Files
New:
- `src/app/(sweepers)/_layout.tsx`, `src/app/(sweepers)/street-sweepers.tsx`
- `src/screens/sweepers/StreetSweepers/`:
  - `StreetSweepersScreen.tsx`, `styles.ts`, `index.ts`
  - `SweeperRoster/`, `RouteMapCard/`, `SelectedSweeperCard/` (each with `index.ts`, `styles.ts` and the component)
  - `RouteMap/`: `RouteMap.tsx` (native fallback), `RouteMap.web.tsx` (lazy shell), `LeafletRouteMap.web.tsx` (the only leaflet importer), `load-leaflet-map.ts`, `map-style.ts`, `route-map.css`, `types.ts`, `styles.ts`, `index.ts`
  - `__tests__/StreetSweepersScreen.test.tsx`, `__tests__/map-style.test.ts`, `__tests__/route-map-web.router.test.tsx`
- `src/services/sweepers.ts`, `src/services/sweepers.seed.ts`, `src/services/seed/district-2.ts`, `src/services/__tests__/sweepers-seed.test.ts`
- `src/hooks/use-sweepers.ts`
- `src/utils/sweeper-search.ts`, `src/utils/geo.ts`, plus tests `sweeper-search.test.ts` and `geo.test.ts`
- `src/navigations/__tests__/street-sweepers-routing.test.tsx`
- `jest/fakes/sweepers.ts`

Modified:
- `package.json`, `package-lock.json`
- `src/constants/theme.ts`: `SweeperRouteColors`, `MapTokens`
- `packages/ui/src/Icon/icons.ts`: `map`, `qr-code-scanner`, `add`
- `packages/ui/src/SegmentedControl/SegmentedControl.tsx` and its test: per-option `disabled` / `accessibilityLabel`
- `src/services/instances.ts`, `src/services/index.ts`
- `src/utils/roles.ts`: `landingPath`
- `src/navigations/RootNavigators/RootNavigator.tsx`: the `(sweepers)` guard
- `src/navigations/PortalNavigator/PortalNavigator.tsx`: `chromeFor`, with `sectionFor` kept as a wrapper
- `src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx` and `styles.ts`
- `src/navigations/PortalNavigator/TopBar/TopBar.tsx` and `index.ts`
- `jest/app-routes.tsx`, `jest/fakes/index.ts`
- Tests updated to assert the new behavior:
  - `roles.test.ts`
  - `role-routing.test.tsx`: the UA15 streetSweeper row; admin-only now has no Street Sweepers link, and CCTO is still "coming soon"
  - `portal-wide.test.tsx`: an officer has no Street Sweepers link; one "Coming soon"
  - `account-menu.test.tsx`: waits on "CCTO Personnel, coming soon"
  - `ActivateScreen.test.tsx`: see deviations

Nothing under `citypass-backend/` or `citypass/` was touched. No Firestore reads or callables were added.

## Amendment A1 (route lines instead of pins)
- **Data.** `Sweeper.pin` is removed from the type, the seed, `cloneRoster` and the tests. The seed has only the data-model fields.
- **Map.** Each sweeper is one colored polyline from start to end, with a transparent 18 px hit line underneath that handles hover and click. There are no route-number divIcons and no image markers. The only `divIcon`s are empty, transparent anchors for the permanent text labels: 5 landmarks plus the selected-route label.
- **Selection.** A roster row or a line click fits the map to that path (`flyToBounds`, or `fitBounds` under reduced motion; padding 32, maxZoom 17). This now happens on **every** selection change, not only when the route is off-screen (AC-46 supersedes that part of AC-19). The selected line is thicker and opaque, and the others are dimmed to 0.35. The initial route-1 selection keeps the district view.
- **Non-color cues** (AC-47):
  - The selected route gets a permanent "Route N" text label at its path midpoint (`pathMidpoint`).
  - Every line has a hover tooltip "Route N — NAME".
  - The visible line is `role="button"`, `tabindex="0"`, has `aria-label="Route N — NAME"` and `aria-pressed`, and Enter or Space selects it. A focus halo comes from CSS variables.
- **Subtitle:** "Cebu City, Philippines • Tap a route or select a sweeper to view their assigned street".
- **Removed as pin-only:** `pinHtml`, `pinSize`, `pinTextColor`, `src/utils/color-contrast.ts` and its test (AC-26 and AC-29 are superseded), and `MapTokens.pinRing`.
- **AC-46 unit check:** `fitZoom()` in `geo.ts` uses the same Web Mercator rule as Leaflet's `fitBounds`. The seed test asserts that every route fits a 640×460 map above the district zoom (15).

## Amendment A2 (routes follow real streets)
- **Generator.** `scripts/build-sweeper-routes.mjs` (committed; run `node scripts/build-sweeper-routes.mjs`, or add `--dry-run` to check without writing).
  - Per sweeper it holds hand-picked waypoints placed on the assigned street, the expected OSM street name(s), and a profile.
  - It calls OSRM once per route (`overview=full`, `geometries=geojson`, `steps=true`), sequentially with a 1.2 s delay. It sends only public street coordinates and a generic User-Agent.
  - It keeps every geometry vertex, deduplicating only consecutive repeats.
  - It computes `matchedShare` as the step distance on the expected street name(s) divided by the total distance.
  - It **fails and writes nothing** if any route has `matchedShare < 0.8`, fewer than 10 points, start equal to end, or a point outside the Cebu bbox (lat 10.285–10.315, lng 123.885–123.905) or the District 2 outline.
- **Output.** `src/services/seed/district-2-routes.generated.ts` holds `DISTRICT_2_GENERATED_ROUTES` (route, streets, profile, matchedShare, distanceMeters, path) and `DISTRICT_2_OUTLINE`.
  - Its header records the source (OSRM over OSM, both instance URLs), the generation date (UTC) and the ODbL attribution.
  - `seed/district-2.ts` takes every `path`, and the outline, **only** from this file. All hand-traced coordinates were deleted.
- **No runtime routing.** No OSRM, Overpass or Nominatim URL appears in runtime source (`src/`, apart from the generated file's header comment) or in the exported web bundle. At runtime only the OSM tile layer is used.
- **Rendering.** Both polylines per route set `smoothFactor={1}`, so the stored geometry is drawn with at most 1 px of simplification at any zoom.
- **Caption:** "Route lines follow OpenStreetMap streets; assignments are indicative."
- **Landmarks** now use OpenStreetMap positions:
  - Fuente Osmeña fountain: 10.30985, 123.89315
  - Cebu City Medical Center: 10.29743, 123.89153
  - Cogon Ramos: 10.30494, 123.89839
  - USC Downtown Campus: 10.29948, 123.8989
  - Elizabeth Mall is not named in OSM, so it sits at the N. Bacalso / Leon Kilat corner (10.2982, 123.8951).
- **Map center** moved to 10.3016, 123.8944, the middle of the real route bounds.
- **Test:** `src/services/__tests__/district-2-routes.test.ts` (AC-49, AC-50).
  - Every generated route has `matchedShare ≥ 0.8`, ≥ 10 points, start ≠ end (more than 50 m apart), and every point inside the bbox and the outline.
  - The seed's paths and outline are the generated objects themselves.

### Per-route result (generated 2026-11-30 UTC; this is also the script's console output)

| Route | Sweeper | Expected OSM street | Profile | matchedShare | Points | Distance |
|---|---|---|---|---|---|---|
| 1 | GARMA, MARICAR | Osmeña Boulevard | foot | 0.959 | 14 | 347 m |
| 2 | ABELLANOSA, NILA | Osmeña Boulevard | foot | 1.000 | 14 | 283 m |
| 3 | PAQUIBOT, LORILAI | P. del Rosario Street | car | 1.000 | 15 | 246 m |
| 4 | MANSUETO, MAE | Osmeña Boulevard | foot | 0.961 | 14 | 295 m |
| 5 | BALAGOT, MAY ANN | Pelaez Street | foot | 0.993 | 10 | 323 m |
| 6 | EMPALMADO, ANDRELYN | Natalio Bacalso Avenue | foot | 0.978 | 25 | 558 m |
| 7 | EMPALMADO, RICARDO | Natalio Bacalso Avenue | car | 1.000 | 26 | 454 m |
| 8 | AÑANA, JUDITH | Panganiban Street | foot | 0.969 | 19 | 685 m |
| 9 | CONAHAP, MA. DULCE | Sanciangko Street | foot | 1.000 | 11 | 516 m |
| 10 | BAGTONG, EMMAVIL | Sanciangko Street | foot | 1.000 | 20 | 494 m |
| 11 | CASTILLO, ARSENIA | Pelaez Street | foot | 1.000 | 11 | 386 m |
| 12 | SURVILLA, GRACE | R. R. Landon Street | foot | 0.987 | 21 | 575 m |
| 13 | LOPEZ, DANDY | P. del Rosario Street | car | 1.000 | 23 | 421 m |
| 14 | CAPIÑA, ROSEMARIE | Osmeña Boulevard | foot | 0.950 | 10 | 306 m |
| 15 | FORMENTERA, CARINA | Junquera Street (Gen. Junquera) | foot | 0.989 | 20 | 531 m |
| 16 | SUMAMPONG, JUNIL | F. Ramos Street | foot | 1.000 | 28 | 702 m |

The unmatched remainder of each route is a few meters of the cross street at the start or end junction, or an unnamed connector at the Fuente circle and Osmeña junctions.

### A2 deviations
1. **Router instance.** The plan names the OSRM demo server (`router.project-osrm.org`). I checked it: it **ignores the profile in the URL and always routes by car**. Route 2, for example, came back as 1392 m around four other streets instead of 283 m straight down Osmeña Blvd. The script therefore uses the FOSSGIS public OSRM instances (`routing.openstreetmap.de`; same OSRM API, OpenStreetMap data):
   - **foot** by default, because sweepers walk and one-way rules must not apply;
   - **car**, in the legal one-way direction, for routes 3, 7 and 13. On those carriageways the separately mapped sidewalks pull the foot router off the road centerline.
2. **Pelaez Street** is a straight street with only about 17 OSM vertices. To give routes 5 (CNU, north half) and 11 (USC, south half) at least 10 real road vertices each, they share the roughly 30 m P. del Rosario intersection. I did not loosen the 10-point check or add interpolated points.
3. **Route 9** (Sanciangko west) ends at lng 123.8929. The westernmost Sanciangko stub is not routable in either profile: every router detoured through Tres de Abril and Colon.
4. **Waypoint picking.** I chose waypoints from OSM street centerlines fetched once from the Overpass API during development (a manual step; not part of the script or the app).
5. **District 2 outline.** It moved from `seed/district-2.ts` into the generator config, written to the generated file, and was redrawn around the real route geometry. It is still a rough polygon, not an official boundary.
6. **Browser check still needed.** AC-51 and AC-52 are browser criteria for ui-qa: zoom 18 on the road centerline, with screenshots of routes 1, 6, 9, 13 and 16. The geometry comes straight from OSRM, so it lies on OSM road centerlines by construction.

## Amendment A3 (one workflows group at a time)
- **Rule.** New pure helper `src/navigations/PortalNavigator/SidebarNav/workflow-group.ts`, `workflowGroupFor(pathname, roles)`:
  - on `/vendors` and `/vendors/[id]`, an officer gets "Vendor Workflows";
  - on `/street-sweepers`, a streetSweeper user gets "Sweeper Workflows";
  - anywhere else (`/accounts`, `/settings`, `/home`), the landing module's group: officer → Vendor, else streetSweeper → Sweeper, else none.
  - A group appears only for users who hold that module's role.
- **Where.** `SidebarNav` renders only that one group. It serves both the desktop sidebar and the mobile nav sheet, so both follow the rule.
- **Unit test.** `src/navigations/PortalNavigator/SidebarNav/__tests__/workflow-group.test.ts` covers AC-53 and AC-54: Super Admin per module, outside-module pages per role set, and never a group for a missing role.
- **Routing tests** in `src/navigations/__tests__/street-sweepers-routing.test.tsx`:
  - As Super Admin at 1440 px and 375 px (nav sheet), only one group is shown, and it swaps between Vendor and Sweeper Workflows when navigating between modules.
  - On `/accounts` and `/settings`, Super Admin sees only Vendor Workflows and the Street Sweepers Admin only Sweeper Workflows.
  - The earlier AC-3 flow pressed "District 2 Route Map" while on `/vendors`, where that group is now hidden. It now presses it on `/street-sweepers`.
- **Results after A3:** `npx jest` 75 suites, 816 tests, all passed; `npx tsc --noEmit` exit 0; `npx expo lint --no-cache` exit 0.

## Other deviations and decisions
1. **`ActivateScreen.test.tsx`** (not listed in the plan) asserted that a streetSweeper-only account lands on `/home`. That is now `/street-sweepers` because of the planned `landingPath` change, so the assertion was updated to the new landing.
2. **Initial view.** On load, if the routes are not all in the initial `center`/`zoom` view (small maps), the map fits to all routes once, so Fuente Circle and Colon are both visible (AC-20).
3. **`SegmentedControl`** now also emits `aria-disabled` on web for disabled options, using the existing `ariaDisabled` helper.
4. **Sidebar `SubItem`.** Its label is wrapped in a View so the "Coming soon" chip can sit under it. This is a small layout change for the Vendor Workflows items, with the same look.
5. **Geometry.** Superseded by Amendment A2: every path is now generated from OSM road data (see above).
6. **Browser smoke.** In its place, the real `LeafletRouteMap` was rendered once in jsdom from a throwaway scratch test (react-leaflet transformed; not committed). It produced:
   - 16 named, focusable route lines and 0 image markers
   - 5 landmark labels and the "Route N" label, which moves with the selection
   - the OSM attribution link
   - the dark tile filter, applied and then cleared
   - Enter on a line calling `onSelect`
   - both zoom buttons

## Command results (final cycle, after Amendment A2)
- `node scripts/build-sweeper-routes.mjs`: all 16 routes pass, and the file was written (table above).
- `npx jest`: **74 suites, 805 tests, all passed** (both projects).
- `npx tsc --noEmit`: exit 0.
- `npx expo lint --no-cache`: **exit 0, no problems.** The earlier pre-existing `ModuleRole` duplicate-export error was fixed by the coordinator in `src/services/accounts.ts`; I did not change that file.
- `npx expo export -p web --output-dir <scratch>`: exit 0.
  - `leaflet-container` occurs only in the async `LeafletRouteMap-*.js` chunk.
  - No `project-osrm`, `routing.openstreetmap.de`, `overpass` or `nominatim` string occurs in the exported JS.
  - The repo's `dist/` was not touched.
- `npx expo-doctor` (earlier cycle): only pre-existing Expo patch-version mismatches; nothing related to leaflet.
- Hex check (AC-31): no hex literals in new or changed non-test files outside `src/constants/theme.ts`, and none in `route-map.css`.
- Leaflet imports (AC-39): only `LeafletRouteMap.web.tsx` imports `leaflet` / `react-leaflet`. `RouteMap.web.tsx` imports only `leaflet/dist/leaflet.css`. `load-leaflet-map.ts` is imported only by `RouteMap.web.tsx` and is mocked in the web-router test.
- New files for A2: `scripts/build-sweeper-routes.mjs`, `src/services/seed/district-2-routes.generated.ts`, `src/services/__tests__/district-2-routes.test.ts`.
