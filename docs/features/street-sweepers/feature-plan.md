# Feature plan: street-sweepers

## Request
Add the Street Sweepers module to the CityPass officer portal. It is one screen, **District 2 Cleaners — Route Assignment** at `/street-sweepers`, built from `ui-ux/street-sweepers/code.html`:
- a roster that also serves as the color legend, with search
- an interactive OpenStreetMap/Leaflet map of downtown Cebu City showing 16 color-coded sweeper routes, numbered pins and a District 2 outline
- a selected-sweeper card

Selecting a sweeper in the roster or on the map keeps all three in sync. Only users with the `streetSweeper` role can see and open the module (Super Admins hold every role).

User decisions (final, not open):
1. **Data.** Typed seed data bundled in the portal: the 16 District 2 sweepers from the design, with route polylines. It is read through a service contract and a TanStack Query hook, the same pattern as the vendors service, so Firestore can replace it later. **No changes in `citypass-backend/`.**
2. **Colors.** One distinct color per route (#1–16), exactly as in the design. The roster is the legend. Selecting a row, a route line or a pin selects that sweeper: the route is highlighted, the others are dimmed, and the card updates. Color is never the only cue: the route number appears on every pin and row.
3. **Geometry.** Approximate lat/lng polylines, hand-traced along the named downtown Cebu City streets, plus a rough District 2 outline polygon, on OSM tiles. The UI says the lines are approximate. The geometry is data and can be replaced.
4. **Access.** The module requires the `streetSweeper` claim.
   - `landingPath` sends streetSweeper users who are not officers (and not admins, see Q1) to `/street-sweepers` instead of `/home`.
   - The route guards itself with `Stack.Protected`, the same way `(vendors)` and `(accounts)` do.
5. **Disabled actions.** Import Roster XLS, Print District 2 IDs, Print Sweeper ID, Verify QR and the QR Field Verification sub-item are drawn as in the design but are disabled and marked "coming soon".
6. **No photos.** The card shows an initials avatar.

Decisions this plan makes (the user asked the planner to decide):
- **D1. Sidebar for users without `streetSweeper`: hide the module** (not "Coming soon"). This matches the existing rule for Vendor Management, which is hidden for users without `officer`. "Coming soon" now means "not built yet", so only CCTO Personnel keeps it. Users who hold the role see an enabled **Street Sweepers** module and a **Sweeper Workflows** group.
- **D2. Satellite stays disabled.** The option shows as "Satellite", disabled, with the accessible name "Satellite, coming soon".
  - Why not Esri World Imagery: its keyless endpoint is governed by Esri's terms, which expect an ArcGIS account for production use. A government production portal should not rely on that.
  - No other keyless imagery source has clear production terms.
  - Only the Map option works.
- **D3. The QR is a real QR code.** The card renders `@packages/ui/QrCode` (already used for vendor ID cards, `qrcode` + `react-native-svg`). The payload is the plain sweeper ID (`CEB-SWP-2026-0001`). It is **not** a signed pass token: signing belongs to the future QR Field Verification feature. The Verifier would report this QR as unverified, and that is acceptable while Verify QR is disabled.
- **D4. The map card title is "District 2 Assigned Areas".** The design's "Google Maps — " prefix and its "Google Maps • Cebu City District 2" attribution pill are dropped, because the tiles are OpenStreetMap and must carry OSM attribution instead.
- **D5. Search matches name or route number only** (see AC-12), as the design's script does.
  - Name matching ignores case and accents ("anana" finds AÑANA) and matches every token ("maricar garma" finds GARMA, MARICAR).
  - A numeric query matches the route number **exactly**. "1" finds only route 1. The design's substring match would make "1" also find 10–16.
- **D6. The map always draws all 16 routes.** Search filters only the roster.
- **D7. The selection is kept when search hides the selected row.** The card and the map highlight stay on that sweeper.
- **D8. Leaflet loads client-only, through a lazy `import()` in a web-only component.** It must never be in the entry bundle or in Jest.
- **D9. Layout breakpoint.** The two-column layout uses the existing `isTwoColumn` breakpoint (≥ 1200 px, the nearest existing token to the design's `xl` 1280). Below it, the page stacks in the design's DOM order: roster, map, card.

## Open questions
Each question has a default, and the developer implements the default unless the orchestrator or user says otherwise.

- **Q1. Landing for `admin` + `streetSweeper` users (a scoped Street Sweepers Admin).** Default: **unchanged, they land on `/accounts`**.
  - The new order is officer → `/vendors`, admin → `/accounts`, streetSweeper → `/street-sweepers`, else `/home`.
  - The change only replaces the `/home` fallback, so existing tests UA51/UA52 keep passing.
  - These users still reach the module from the sidebar.
  - Alternative: put streetSweeper before admin, which would change `roles.test.ts:73` and role-routing UA51.
- **Q2. The bundled names may be real staff.** The 16 names come from the approved design.
  - The portal's JS bundle is downloadable **without signing in** (EAS Hosting serves it publicly). Bundled names are therefore public, even though the screen is role-gated.
  - Default: proceed, as the user decided. Bundle **only** what the design shows: name, ID, route, area and street. No photos, contact details or other personal data.
  - Recommend moving to Firestore (role-gated reads) before production.
- **Q3. `/home` for streetSweeper users.** It still shows "No modules available yet" if a sweeper types `/home`. Default: unchanged (out of scope).
- **Q4. Deep-linking the selection** (for example `?route=9`). Default: not in this feature. The selection is screen state, and route 1 is selected on load.

## Architecture notes

### Reuses
- **Shell:** `PortalNavigator` (sidebar ≥ 1024 px, app bar + `NavSheet` below), `SidebarNav` (`Module`, `SubItem`, `ariaCurrentPage`), `TopBar`, `AccountMenu`, and `DocumentTitle`.
- **Guards:** the `Stack.Protected` guards in `src/navigations/RootNavigators/RootNavigator.tsx`, `LandingRedirect`, and `hasRole` / `landingPath` in `src/utils/roles.ts`.
- **UI (`@packages/ui`):** `Card`, `Badge` (`success` for "Active Shift" / "16 Active Cleaners", `neutral` for the shift and scale chips), `Button` (`primary` / `secondary` / `outline`, `disabled`, `accessibilityLabel`), `SearchField` (clear button, Escape to clear), `SegmentedControl` (needs a small extension: a per-option `disabled` flag), `QrCode`, `InitialsAvatar`, `Icon`, `IconButton`, `Banner`.
- **Responsive and theme:** `useBreakpoint` / `getBreakpoints` from `@packages/responsive`, and `useTheme` / `useThemeName` from `src/hooks/use-theme.ts`. `Typography`, `Spacing`, `Radius`, `MinTouchTarget` and `Colors` come from `src/constants/theme.ts`.
- **Data pattern:** the service contract in `src/services/*.ts`, the instance in `instances.ts`, re-exports in `index.ts`, a fake in `jest/fakes/`, and a TanStack hook gated by role like `useVendorsQuery`.
- **Lazy loader pattern:** `src/services/sheetjs.ts`, a one-line `import()` kept in its own module so Jest can mock it (Jest cannot run `import()`).
- **Tests:** `expo-router/testing-library` `renderRouter` with `jest/app-routes.tsx` (`appRoutes`, `webRouterRoutes`), `TEST_STAFF` sessions (`streetSweeper`, `adminSweeper`, `superAdmin`, `officer`, `admin`, `ccto`, `inspector`), and the `web-router` Jest project (`*.router.test.tsx`, `jest-expo/web`). `.css` is already mapped to `jest/style-stub.js` in both projects.

### New
- **Route group:** `src/app/(sweepers)/_layout.tsx` (re-exports `PortalNavigator`) and `src/app/(sweepers)/street-sweepers.tsx` (imports the screen only).
- **Screen folder** `src/screens/sweepers/StreetSweepers/`:
  - `StreetSweepersScreen.tsx`, `styles.ts`, `index.ts`
  - `SweeperRoster/` (legend card: header, scale chip, search, rows, empty state)
  - `RouteMapCard/` (header, Map/Satellite toggle, `RouteMap`)
  - `SelectedSweeperCard/`
  - `RouteMap/`:
    - `RouteMap.tsx`: native fallback
    - `RouteMap.web.tsx`: client-only shell that lazy-loads Leaflet and handles the loading and error states
    - `LeafletRouteMap.web.tsx`: react-leaflet. The only file that imports `leaflet` / `react-leaflet`
    - `load-leaflet-map.ts`: `() => import('./LeafletRouteMap.web')`
    - `map-style.ts`: pure; `mapHeight`, `routeStyle`, `pinHtml`, `pinTextColor`
    - `route-map.css`, `types.ts`, `styles.ts`, `index.ts`
- **Services:**
  - `src/services/sweepers.ts`: contract, types, `SweepersError`
  - `src/services/sweepers.seed.ts`: `createSeedSweeperService()`
  - `src/services/seed/district-2.ts`: the typed seed (district, landmarks, outline, 16 sweepers)
- **Hook:** `src/hooks/use-sweepers.ts` (`useDistrictRosterQuery`).
- **Utils:**
  - `src/utils/sweeper-search.ts` (`filterSweepers`)
  - `src/utils/geo.ts` (`inBounds`, `pointInPolygon`, `distanceToPathMeters`, `boundsOf`)
  - `src/utils/color-contrast.ts` (`contrastRatio`)
- **Theme tokens** (`src/constants/theme.ts`, the only file allowed to hold hex literals):
  - `SweeperRouteColors`: 16 hex values, indexed by route − 1
  - `MapTokens`: pin ring, dark-mode tile filter string, outline dash, dim opacity

### Data model (bundled seed, Firestore-shaped)
```ts
// src/services/sweepers.ts
export type LatLng = readonly [lat: number, lng: number];
export type SweeperStatus = 'active' | 'inactive';
export type Sweeper = {
  id: string;            // 'CEB-SWP-2026-0001'
  route: number;         // 1..16, unique within a district
  name: string;          // 'GARMA, MARICAR' (as printed on the roster)
  areaLabel: string;     // short label in the roster row: 'Fuente Circle'
  street: string;        // full assignment in the card: 'Osmeña Blvd. North (Fuente Circle)'
  color: string;         // '#RRGGBB'; the seed takes it from SweeperRouteColors[route - 1]
  status: SweeperStatus; // all 'active' in the seed
  path: readonly LatLng[];  // ≥ 2 points, along the named street (approximate)
  pin: LatLng;              // numbered pin position, on or near the path
};
export type Landmark = { name: string; position: LatLng };
export type District = {
  id: 'district-2';
  name: 'District 2';
  shiftsLabel: string;   // 'Shifts: 4–9 AM • 1–4 PM'
  scaleLabel: string;    // '1:6,500' (decorative, as in the design)
  center: LatLng;        // ≈ [10.300, 123.895]
  zoom: number;          // 15
  outline: readonly LatLng[]; // rough District 2 polygon (approximate)
  landmarks: readonly Landmark[]; // Fuente Osmeña Circle, CCMC, Elizabeth Mall, Cogon Ramos, USC Main
};
export type DistrictRoster = { district: District; sweepers: readonly Sweeper[] }; // sweepers sorted by route
export type SweepersErrorCode = 'not-found' | 'unknown';
export interface SweeperService {
  getDistrictRoster(districtId: District['id']): Promise<DistrictRoster>;
}
```

**Seed rows.** Copy these exactly from the design; they are load-bearing for AC-9 and AC-28.

| Route | ID | Name | Area label (row) | Street (card) | Color |
|---|---|---|---|---|---|
| 1 | CEB-SWP-2026-0001 | GARMA, MARICAR | Fuente Circle | Osmeña Blvd. North (Fuente Circle) | #D946EF |
| 2 | CEB-SWP-2026-0002 | ABELLANOSA, NILA | Osmeña / East West | Osmeña Blvd. — Abellana / East West | #E11D48 |
| 3 | CEB-SWP-2026-0003 | PAQUIBOT, LORILAI | Leon Kilat Jct. | P. del Rosario / Leon Kilat Junction | #16A34A |
| 4 | CEB-SWP-2026-0004 | MANSUETO, MAE | J. Alcantara | Osmeña Blvd. — ASPAC / J. Alcantara | #2563EB |
| 5 | CEB-SWP-2026-0005 | BALAGOT, MAY ANN | CNU / Pelaez | Pelaez St. — Cebu Normal Univ. Zone | #0284C7 |
| 6 | CEB-SWP-2026-0006 | EMPALMADO, ANDRELYN | CCMC Sector | N. Bacalso Ave. — CCMC Sector | #0D9488 |
| 7 | CEB-SWP-2026-0007 | EMPALMADO, RICARDO | Elizabeth Mall | N. Bacalso Ave. — Elizabeth Mall | #EA580C |
| 8 | CEB-SWP-2026-0008 | AÑANA, JUDITH | Panganiban St. | Panganiban St. — South Corridor | #BE123C |
| 9 | CEB-SWP-2026-0009 | CONAHAP, MA. DULCE | Sanciangko / ACT | Sanciangko St. — GV Tower / ACT | #15803D |
| 10 | CEB-SWP-2026-0010 | BAGTONG, EMMAVIL | Colon Corner | Sanciangko East — Colon Corner | #CA8A04 |
| 11 | CEB-SWP-2026-0011 | CASTILLO, ARSENIA | USC Campus | Pelaez St. — USC Main Campus | #0369A1 |
| 12 | CEB-SWP-2026-0012 | SURVILLA, GRACE | R. Landon St. | R. Landon St. — Junquera Sector | #65A30D |
| 13 | CEB-SWP-2026-0013 | LOPEZ, DANDY | Kamagayan | P. del Rosario East — Kamagayan | #F97316 |
| 14 | CEB-SWP-2026-0014 | CAPIÑA, ROSEMARIE | PRO 7 / Osmeña | Osmeña Blvd. — Police Reg. Office 7 | #4F46E5 |
| 15 | CEB-SWP-2026-0015 | FORMENTERA, CARINA | Gen. Junquera | Gen. Junquera St. — P. del Rosario | #0891B2 |
| 16 | CEB-SWP-2026-0016 | SUMAMPONG, JUNIL | Cogon Ramos | F. Ramos St. — Cogon Ramos Hall | #1D4ED8 |

**Geometry guidance (approximate; verify visually against the OSM tiles at zoom 16).**
- The bounding box all route and pin coordinates must fall inside is lat **10.285–10.315**, lng **123.885–123.905**.
- Rough anchors, to be checked on the map rather than trusted:
  - Fuente Osmeña Circle ≈ 10.3108, 123.8933
  - Cebu City Hall / end of Osmeña Blvd ≈ 10.2930, 123.9015
  - Elizabeth Mall (N. Bacalso / Leon Kilat) ≈ 10.2946, 123.8966
  - CCMC (N. Bacalso) ≈ 10.2930, 123.8915
  - USC Main (P. del Rosario / Pelaez) ≈ 10.2995, 123.8988
  - Cogon Ramos (F. Ramos) ≈ 10.3070, 123.8965
- Routes 1 → 2 → 14 → 4 → 3 chain down Osmeña Blvd from Fuente Circle toward the P. del Rosario / Leon Kilat area, as in the design's overlay.
- Routes 6 and 7 run along N. Bacalso Ave (CCMC, then E-Mall). Routes 9 and 10 run along Sanciangko St (west, then east to Colon). Routes 16 → 11 → 15 chain F. Ramos → Pelaez/USC → Gen. Junquera. Route 12 is on R. Landon, 13 on P. del Rosario East (Kamagayan), 5 on Pelaez (CNU), and 8 on Panganiban.
- Use 2–8 vertices per route, enough to follow bends.
- Place each pin on its path, about mid-segment, offset so no two pins overlap at zoom 15. The pin must be ≤ 150 m from its path (AC-28).
- The District 2 outline is a simple polygon (8–16 vertices) that encloses every route with about 150–300 m of margin. It is labeled "District 2 (approximate)" and is **not** an official boundary.
- Put a header comment in `seed/district-2.ts` stating that the geometry is hand-traced, approximate and replaceable.

### Map design (web)
- **Library:** `leaflet` 1.9.x + `react-leaflet` 5.x (`MapContainer`, `TileLayer`, `Polyline`, `Polygon`, `Marker`, `Tooltip`, `useMap`), loaded only through `load-leaflet-map.ts`.
- **Tiles:**
  - URL `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, a single constant in `LeafletRouteMap.web.tsx` (or `map-style.ts`) so the provider can be swapped.
  - `minZoom` 13, `maxZoom` 18, `maxBounds` = the outline bounds padded by about 2 km, `maxBoundsViscosity` 0.8.
- **Attribution:**
  - The Leaflet attribution control sits at `bottomleft` and reads `© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors`. Drop the Leaflet prefix flag, or keep it, but the OSM text must be present.
  - Add a caption below the map, outside it: "Route lines are approximate."
- **Routes:**
  - Each route is one visible `Polyline` (route color, `lineCap: 'round'`).
  - Each route also gets a transparent hit line (`weight` 18, `opacity` 0) so lines are easy to tap. Both call `onSelect(route)`.
  - Styles come from `routeStyle(isSelected, hasSelection)`:
    - selected: `weight` 8, `opacity` 1, brought to front
    - others: `weight` 5, `opacity` 0.35
- **Pins:**
  - `Marker` with `L.divIcon`. The HTML is built by the pure `pinHtml(route, color, textColor, selected)`: a 28 px circle (34 px when selected), route color fill, 2 px white ring (`MapTokens.pinRing`), and the route number in `Fonts.monoBold`.
  - The text color comes from `pinTextColor(color)`, white or `Colors.light.onSurface`, whichever contrasts more (AC-29).
  - Marker options: `title` "Route 9 — CONAHAP, MA. DULCE", `alt` the same text, `keyboard: true`, `riseOnHover`. The selected marker has a higher `zIndexOffset`.
  - **No image icons**, so Leaflet's default marker-icon path problem does not apply.
  - `pinHtml` only ever interpolates an integer and a validated `#RRGGBB`, never names.
- **District outline:** `Polygon`, `MapTokens` dashed stroke in `theme.primary`, fill opacity 0.04, `interactive: false`.
- **Landmarks:** a non-interactive `Marker` with a transparent `divIcon` plus a permanent react-leaflet `<Tooltip>` whose React children are the landmark name. The tooltip is themed through `route-map.css` CSS variables.
- **Zoom:**
  - Leaflet's default zoom control is off.
  - A custom overlay at the bottom right holds two `IconButton`s (icons `add` / `remove`, 44×44, labels "Zoom in" / "Zoom out"). They call `map.zoomIn()` / `map.zoomOut()` and are disabled at `minZoom` / `maxZoom`.
  - `scrollWheelZoom: false`, so wheel scrolling scrolls the page. Leaflet's keyboard `+` / `-` and arrow-key panning work when the map container has focus.
- **Selection effect:** when `selectedRoute` changes and the route's bounds are not fully inside the current view, call `map.flyToBounds(bounds, { padding: [32, 32], maxZoom: 17 })`. Under `prefers-reduced-motion: reduce`, use `fitBounds` instead.
- **Resize:** a `ResizeObserver` on the container calls `map.invalidateSize()`, so tiles repaint after the layout switches between one and two columns.
- **Dark mode:**
  - When `useThemeName() === 'dark'`, set `map.getPane('tilePane').style.filter = MapTokens.darkTileFilter` (for example `invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)`). Clear it in light mode.
  - Only tiles are filtered. Routes, pins and the outline keep their colors.
  - Controls, landmark tooltips and attribution read CSS variables (`--map-surface`, `--map-on-surface`, `--map-outline`) that are set inline on the container from the theme. `route-map.css` holds no hex literals.
- **Stacking:** the map wrapper sets `position: relative; z-index: 0; isolation: isolate`. Leaflet's pane and control z-indices (400–1000) then stay inside the map, and the account menu popover and the nav sheet render above it (AC-36).
- **CSS:** `RouteMap.web.tsx` imports `leaflet/dist/leaflet.css` and `./route-map.css`, eagerly and on web only. CSS does not touch `window`, and this avoids depending on CSS inside async chunks.
- **States in `RouteMap.web.tsx`:**
  - Before mount and while loading: a placeholder box at `mapHeight(width)` with an `ActivityIndicator` and the text "Loading map…".
  - If `loadLeafletMap()` rejects (an offline chunk load): a `Banner` reading "The map could not be loaded. Check your connection and try again." with a **Retry** button that calls the loader again.
  - The roster, search and card keep working in every state.
- **Region semantics:** the map wrapper has `role="region"` and the label "District 2 route map".
- **Native (`RouteMap.tsx`):** a `Card` at the same height with the `map` icon and "The route map is available in the web portal." It accepts the same props and ignores them, so the screen code is platform-agnostic. The portal is web-first.

### Shell and chrome changes
- **`SidebarNav`:**
  - `STREET_SWEEPERS_MODULE = { key: 'street-sweepers', title: 'Street Sweepers', subtitle: 'Assignment & QR', icon: 'cleaning-services', href: '/street-sweepers' }`.
  - Modules in order: Vendor Management if `officer`, Street Sweepers if `streetSweeper`, then CCTO Personnel (still coming soon).
  - The Street Sweepers module is active (`aria-current="page"`, primary background) when `pathname.startsWith('/street-sweepers')`.
  - For `streetSweeper` users, a **Sweeper Workflows** group follows the Vendor Workflows group (when present):
    - `SubItem` "District 2 Route Map" (icon `map`, active on `/street-sweepers`)
    - `SubItem` "QR Field Verification" (icon `qr-code-scanner`), disabled. Its accessible name is "QR Field Verification, coming soon", and it shows the same visible "Coming soon" chip style as the modules. This needs a `comingSoon` prop on `SubItem`.
- **`PortalNavigator`:** replace `sectionFor` with `chromeFor(pathname) → { office, section, actions: 'vendors' | 'sweepers' | null }`.
  - Keep `sectionFor` exported as a thin wrapper, or update its only caller.
  - `/street-sweepers` → `{ office: 'Department of Public Services', section: 'Street Sweeper Management', actions: 'sweepers' }`.
  - Every other path keeps today's office ("Office of the City Market Administrator") and section.
- **`TopBar`:**
  - New optional props `office` (default "Office of the City Market Administrator") and `actions?: 'vendors' | 'sweepers' | null`. `showActions` stays as an alias for `actions === 'vendors'`, so `VendorRegistrationScreen.test.tsx`'s `<TopBar showActions />` still compiles.
  - The breadcrumb's accessible label becomes `${office} / ${section}`.
  - With `actions === 'sweepers'`, render:
    - `Button` "Import Roster XLS" (`secondary`, icon `upload-file`, disabled, `accessibilityLabel` "Import Roster XLS, coming soon")
    - `Button` "Print District 2 IDs" (`primary`, icon `print`, disabled, `accessibilityLabel` "Print District 2 IDs, coming soon")
  - They sit before the account menu in the existing `topbar-actions` row, which wraps at narrow widths.
- **`RootNavigator`:** inside the signed-in `Stack.Protected`, add `<Stack.Protected guard={hasRole(session?.roles, 'streetSweeper')} redirectTo="/home"><Stack.Screen name="(sweepers)" /></Stack.Protected>`.
- **`landingPath`:** officer → `/vendors`, else admin → `/accounts`, else streetSweeper → `/street-sweepers`, else `/home` (Q1).

### Screen composition (`StreetSweepersScreen`)
- **Shell:** `ScrollView` → `DocumentTitle title="District 2 Route Map"` → a page container (`maxWidth` `MaxContentWidth`, padding `Spacing.lg` at ≥ 640 px, `Spacing.md` below).
- **Header:**
  - `h1` (`accessibilityRole="header"`, `aria-level` 1): "District 2 Cleaners — Route Assignment". `Typography.headlineLg` at ≥ 640 px, `headlineMd` below.
  - Subtitle: "Cebu City GIS road network assignments, personnel identification, and QR verification status for all 16 District 2 sweepers."
  - Chips: `Badge` neutral "Shifts: 4–9 AM • 1–4 PM" and `Badge` success "16 Active Cleaners" (the count of `status === 'active'`).
  - Caption in `labelSm`, `onSurfaceVariant`: "Roster import, ID printing and QR verification are coming soon." This is the visible counterpart of the disabled actions.
- **Grid:**
  - With `isTwoColumn`: a row. The left column is `flex: 5` (`SweeperRoster`) and the right is `flex: 7` (`RouteMapCard`, then `SelectedSweeperCard`), with gap `Spacing.lg` and `alignItems: 'flex-start'`.
  - On web the right column may use `position: 'sticky', top: Spacing.md`. It is optional and not an acceptance criterion.
  - Otherwise: one column in the order roster, map card, selected card.
- **State:** `selectedRoute` (initially the lowest route, 1) and `query`. `filterSweepers(sweepers, query)` gives the visible rows.
- **Loading:** roster and map placeholders with an `ActivityIndicator` and the accessible name "Loading District 2 roster".
- **Error:** a `Banner` (error, `role="alert"`) reading "The District 2 roster could not be loaded." with **Retry** (`refetch`).
- **Empty roster** (0 sweepers): the roster shows "No cleaners assigned to District 2 yet.", the card is hidden, and the map still shows the outline.
- **`SweeperRoster` row:**
  - A `Pressable` with `accessibilityRole="button"`, `accessibilityState={{ selected }}`, and accessible name `Route ${route}, ${name}, ${areaLabel}`.
  - `minHeight: MinTouchTarget`. The decorative 12 px color dot is hidden from accessibility. Then the route number (`monoSm`, `tabular-nums`, fixed width), the name (`labelMd`) and the area label (`labelSm`; `primary` when selected, otherwise `onSurfaceVariant`).
  - When selected: `surfaceContainerHigh` background **plus** a 3 px left accent bar in `theme.primary`, so selection is not shown by color alone.
  - Names wrap; they are never truncated in a way that hides the route number.
- **Roster live region:** a visually small `labelSm` line with `accessibilityLiveRegion="polite"` / `aria-live="polite"`: "Showing N of 16 cleaners". It renders only while a query is active.
- **Roster empty state:** "No cleaners match “<query>”." plus a `Button` (text variant) "Clear search".
- **`SelectedSweeperCard`:**
  - `InitialsAvatar` (64, rounded, 2 px `primary` border)
  - ID in `monoMd` `primary`
  - `Badge` success "Active Shift" (only when `status === 'active'`, otherwise neutral "Off Shift")
  - Name in `titleLgDisplay`, `accessibilityRole="header"`
  - "Route #N • <street>"
  - `QrCode` (payload = ID, size 56, label "Sweeper ID QR code for <name>") in a bordered tile
  - `Button` "Print Sweeper ID" (`primary`, `size="sm"`, icon `print`, disabled, label "Print Sweeper ID, coming soon")
  - `Button` "Verify QR" (`outline`, `size="sm"`, icon `qr-code-scanner`, disabled, label "Verify QR, coming soon")
  - It wraps (`flexWrap`) at narrow widths.
  - `testID="selected-sweeper-card"`.
- **`RouteMapCard`:**
  - Title "District 2 Assigned Areas" and subtitle "Cebu City, Philippines • Tap any pin or route to view assigned sweeper".
  - `SegmentedControl` with label "Map type" and options `map` "Map" and `satellite` "Satellite" (`disabled: true`, `accessibilityLabel` "Satellite, coming soon").
  - Then `RouteMap` (`district`, `sweepers`, `selectedRoute`, `onSelect`, `height = mapHeight(width)`, `scheme`).
  - Then the caption "Route lines are approximate."
- **`mapHeight(width)`:** `< 400 → 260`, `< 640 → 300`, `< 1200 → 400`, otherwise `460`.

## Affected areas
- **Screens:** new `src/screens/sweepers/StreetSweepers/` (screen, roster, map card, map, selected card).
- **Components:**
  - `@packages/ui/SegmentedControl` gains a per-option `disabled` and an optional `accessibilityLabel`.
  - `@packages/ui/Icon` gains the icons `map`, `qr-code-scanner` and `add`.
  - No other shared component changes.
- **Hooks / services / types:**
  - New `services/sweepers.ts`, `services/sweepers.seed.ts` and `services/seed/district-2.ts`, wired in `services/instances.ts` (`sweeperService`) and re-exported from `services/index.ts`.
  - New `hooks/use-sweepers.ts`.
  - New utils `sweeper-search.ts`, `geo.ts` and `color-contrast.ts`.
  - Theme tokens `SweeperRouteColors` and `MapTokens`.
  - Jest fake `jest/fakes/sweepers.ts` + `jest/fakes/index.ts`.
- **Navigation:**
  - `RootNavigator.tsx` gets the new guard, and `utils/roles.ts` changes `landingPath`.
  - `SidebarNav` gets the module and Sweeper Workflows. `NavSheet` inherits them through `SidebarNav`.
  - `PortalNavigator` gets `chromeFor`, and `TopBar` gets the office and sweeper actions.
  - New route group `(sweepers)`.
  - `jest/app-routes.tsx` gets the new routes in both `appRoutes` and `webRouterRoutes`.
- **APIs:** none. No callables, no Firestore, no rules, and no `citypass-backend/` changes.

## Dependencies and risks
- **Packages** (from `citypass-portal/`):
  - `npx expo install leaflet@^1.9.4 react-leaflet`, then `npx expo install @types/leaflet -- --save-dev`.
  - These are not Expo SDK packages, so `expo install` resolves the npm versions. Confirm that `react-leaflet` 5.x's `peerDependencies` (React ^19, leaflet ^1.9) are satisfied. **Do not take Leaflet 2.x**, which has an incompatible API and is not supported by react-leaflet 5.
  - Record the installed versions in the implementation notes.
  - All three are pure JS/CSS. **No native module and no development build needed.** Expo Go and web are unaffected.
- **If `npx expo-doctor` flags `leaflet` / `react-leaflet` as unknown in the React Native Directory check,** add them to `expo.doctor.reactNativeDirectory.exclude` in `package.json` (check the exact key in the SDK 58 docs) and note it.
- **Expo API verification.** This planner had no web access, so the versioned docs could not be fetched. Local checks against the installed packages:
  - `@expo/metro-config` `getDefaultConfig` has `isCSSEnabled = true` by default.
  - `src/constants/theme.ts` already imports `@/global.css` (CSS imports work on web, and are already imported on native without breaking).
  - `app.json` has `web.output: "single"`, `experiments.typedRoutes`, `experiments.reactCompiler` and `extra.router.asyncRoutes.web: true`.
  - `src/services/sheetjs.ts` already uses `import()` code splitting on web.

  Before coding, per `AGENTS.md`, the developer must read and note any difference from this plan:
  - `https://docs.expo.dev/versions/v58.0.0/config/metro/`: the CSS section, including importing CSS from `node_modules`
  - `https://docs.expo.dev/router/advanced/platform-specific-modules/`: `.web.tsx` resolution next to a `.tsx` default
  - `https://docs.expo.dev/router/advanced/protected/`: nested `Stack.Protected` + `redirectTo`
  - `https://docs.expo.dev/router/web/async-routes/` and the `web.output: "single"` export behavior
  - the `npx expo install` page, for the dev-dependency flag syntax
  - `https://docs.expo.dev/llms.txt`, as the entry point
  - non-Expo: https://react-leaflet.js.org/docs/start-installation/ and the Leaflet 1.9 reference (`divIcon`, `Marker` `keyboard` / `title` / `alt`, `flyToBounds`, `invalidateSize`, `getPane`)
- **Risks:**
  - **`window` at import / SSR / Jest.**
    - Leaflet touches `window` when imported. Only `LeafletRouteMap.web.tsx` may import it, and it is reached only through `load-leaflet-map.ts`'s `import()` inside a `useEffect` in `RouteMap.web.tsx`.
    - The native Jest project resolves `RouteMap.tsx` (no Leaflet).
    - The `web-router` project resolves `RouteMap.web.tsx`, so its tests **must** `jest.mock('…/RouteMap/load-leaflet-map')`. Jest cannot run `import()`, and jsdom cannot run Leaflet's layout anyway.
    - `web.output: "single"` does not server-render, but `npx expo export -p web` must still succeed (AC-39).
  - **ESM-only `react-leaflet`.** Metro handles it on web, and Jest never loads it because the loader is mocked. Do not add it to `transformIgnorePatterns` unless a test really needs it.
  - **Typed routes.** `'/street-sweepers'` becomes a valid `Href` only after the typed-routes declarations are regenerated. Run `npx expo start --web` (or `npx expo export -p web`) once before `npx tsc --noEmit`. Do not hand-edit generated files.
  - **React Compiler.** If react-leaflet layer components misbehave under memoization (stale `eventHandlers` or `pathOptions`), add `'use no memo'` to `LeafletRouteMap.web.tsx` and note it.
  - **StrictMode and fast refresh.** react-leaflet 5 handles double-mount. If "Map container is already initialized" appears in development, key the `MapContainer` on a stable value and do not re-create it on theme change (the theme is applied through the pane filter and CSS variables).
  - **OSM tile usage policy.** It is fine for a low-traffic internal portal with proper attribution and browser `Referer`; no bulk prefetching. For production scale, move to a commercial or self-hosted tile provider. The URL is one constant. There is no CSP on EAS Hosting today; if one is added later it must allow `tile.openstreetmap.org` images.
  - **Map gestures on phones.** One-finger drag pans the map, so at 320–375 px a swipe over the map does not scroll the page. Mitigations: the map is capped at 260–300 px, and the page keeps margins above and below it. Wheel zoom is off on desktop.
  - **Overlapping z-index.** Leaflet controls use z-index up to 1000. Contain them with `isolation: isolate` (see "Map design").
  - **Geometry accuracy.** The lines are hand-traced and approximate. The UI says so, and the seed header says so. Real GIS data can replace the seed later without code changes beyond the service.
  - **Privacy.** See Q2. Never log roster data.
  - **Performance.** 16 polylines + 16 hit lines + 16 markers + 5 labels is trivial. Leaflet (about 40 KB gzip) and react-leaflet stay out of the entry bundle (AC-39). Do not re-create `divIcon`s on every render; memoize per `(route, selected, scheme)`.
  - **Offline.**
    - Seed data needs no network.
    - Tiles fail to load as grey squares, and Leaflet shows no error, which is acceptable.
    - A failed chunk load shows the map error banner with Retry (AC-24).
  - **Contrast.** White numerals fail on light route colors (for example #CA8A04 is about 2.9:1 with white). `pinTextColor` picks the darker text where needed (AC-29).

## Implementation steps
1. **Read the docs and add the dependencies.** Read the pages listed under "Expo API verification". Run `npx expo install leaflet@^1.9.4 react-leaflet` and `npx expo install @types/leaflet -- --save-dev`. Confirm the peer ranges and record the versions in `docs/features/street-sweepers/implementation-notes.md`.
2. **Theme tokens and icons.**
   - `src/constants/theme.ts`: add `SweeperRouteColors` (16 hex values in route order, exactly the design colors, as a `readonly` tuple) and `MapTokens` (`pinRing`, `darkTileFilter`, `outlineDash`, `dimOpacity`, `selectedWeight`, `routeWeight`, `hitWeight`).
   - `packages/ui/src/Icon/icons.ts`: add `map` (`map` / `map`), `qr-code-scanner` (`qrcode.viewfinder` / `qr_code_scanner`) and `add` (`plus` / `add`).
3. **`SegmentedControl` per-option disabled.**
   - Add `disabled?: boolean` and `accessibilityLabel?: string` to `SegmentedOption`. A disabled option renders dimmed, sets `accessibilityState.disabled`, and ignores presses. The group-level `disabled` still works.
   - Extend `packages/ui/src/__tests__/SegmentedControl.test.tsx`.
4. **Sweeper service and seed.**
   - `src/services/sweepers.ts`: types, `SweeperService`, `SweepersError` (+ messages).
   - `src/services/seed/district-2.ts`: the district, landmarks, outline and the 16 sweepers from the table, with `color: SweeperRouteColors[route - 1]` and the traced `path` / `pin`. Add the header comment about approximation and Q2.
   - `src/services/sweepers.seed.ts`: `createSeedSweeperService()`, which resolves a frozen copy sorted by route and rejects `not-found` for unknown districts.
   - Wire `sweeperService` in `instances.ts` and `index.ts`.
   - `jest/fakes/sweepers.ts`: `createFakeSweeperService()`. By default it returns the bundled seed, and it supports `__setFailure(error | null)`, `__setRoster(roster)`, `__reset()` and a call counter. Add it to `createFakeInstances()`.
5. **Pure utils and tests.**
   - `src/utils/sweeper-search.ts`: `filterSweepers` (D5).
   - `src/utils/geo.ts`: `inBounds`, `boundsOf`, `pointInPolygon`, `distanceToPathMeters` (equirectangular is enough at this scale).
   - `src/utils/color-contrast.ts`: `relativeLuminance`, `contrastRatio`.
   - `RouteMap/map-style.ts`: `mapHeight`, `routeStyle`, `pinTextColor`, `pinHtml`.
   - Unit tests for each, plus `src/services/__tests__/sweepers-seed.test.ts` (AC-28, AC-29).
6. **Hook.** `src/hooks/use-sweepers.ts`: `useDistrictRosterQuery()` with key `['sweepers', 'district', 'district-2']`, `staleTime: Infinity`, `enabled: hasRole(session?.roles, 'streetSweeper')`.
7. **Routing and access.**
   - `utils/roles.ts` `landingPath` (Q1 order).
   - The `RootNavigator.tsx` guard.
   - `src/app/(sweepers)/_layout.tsx` and `street-sweepers.tsx`.
   - `jest/app-routes.tsx` (both route maps).
   - Update `src/utils/__tests__/roles.test.ts` (line 21 → `/street-sweepers`).
   - Add `src/navigations/__tests__/street-sweepers-routing.test.tsx` (AC-1, AC-2).
8. **Shell.**
   - `SidebarNav` (module, Sweeper Workflows, `SubItem` `comingSoon`).
   - `PortalNavigator` (`chromeFor`).
   - `TopBar` (`office`, `actions`, sweeper buttons).
   - Update the intentionally changed assertions in existing tests:
     - `role-routing.test.tsx` (UA15 streetSweeper row → `/street-sweepers` + page title; line 92 → no Street Sweepers link for admin-only, CCTO still "coming soon")
     - `portal-wide.test.tsx` (lines 38–41: an officer sees no Street Sweepers link; exactly one "Coming soon")
     - `account-menu.test.tsx` (lines 300 and 309: wait on "CCTO Personnel, coming soon" instead)
   - Add the AC-3 to AC-6 assertions to the new routing test.
9. **Screen without the web map.**
   - `StreetSweepersScreen`, `SweeperRoster`, `SelectedSweeperCard`, `RouteMapCard`.
   - `RouteMap.tsx` (native fallback) and `RouteMap/types.ts` (shared `RouteMapProps`).
   - Component tests in `src/screens/sweepers/StreetSweepers/__tests__/StreetSweepersScreen.test.tsx`. Mock `../RouteMap` with a stub that renders `selected-route-<n>` and exposes buttons calling `onSelect` (except in the AC-25 test, which uses the real native fallback). Cover AC-7 to AC-17, AC-22, AC-25, AC-30, AC-35, AC-37 and AC-38.
10. **Web map.**
    - `RouteMap.web.tsx` (mounted check, lazy load, loading and error states with Retry, CSS imports, region wrapper with CSS variables, isolation).
    - `load-leaflet-map.ts`.
    - `LeafletRouteMap.web.tsx` (tiles, attribution, outline, landmarks, hit lines, polylines, divIcon pins, zoom overlay, fly-to-selection, `ResizeObserver`, dark tile filter).
    - `route-map.css` (pin, landmark and control styling through CSS variables; no hex).
    - Router test `__tests__/route-map-web.router.test.tsx` with the loader mocked: loading, then the stub rendered with props; a rejected load, then the error and Retry. Cover AC-24 and AC-40.
11. **Geometry pass.** In the browser at zoom 15–17, adjust each route's vertices to sit on the named street and space the pins apart. Keep `sweepers-seed.test.ts` green.
12. **Verification.**
    - `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx expo export -p web` (then inspect `dist/` for AC-39) and `npx expo-doctor` (note any warnings).
    - A browser smoke test at 1440 / 1024 / 375 / 320 px, light and dark, as `qa-adminonly@example.test` (Super Admin) against the running emulators.
    - Confirm `git status` shows nothing under `citypass-backend/` changed by this feature.
    - Write `implementation-notes.md` (versions, doc findings, deviations).

## Acceptance criteria
Tags: **[unit]** / **[component]** = native Jest project; **[web-router]** = `*.router.test.tsx` (`jest-expo/web`); **[browser]** = ui-qa-engineer at http://localhost:8092; **[code]** = static check; **[cmd]** = command run.

### A. Access, routing and shell
- **AC-1 Landing [unit + component].**
  - Given `landingPath`, it returns:
    - `['officer']` → `/vendors`
    - `['streetSweeper', 'officer']` → `/vendors`
    - `['admin']` → `/accounts`
    - `['streetSweeper', 'admin']` → `/accounts` (Q1)
    - `['streetSweeper']` → `/street-sweepers`
    - `['ccto']`, `['inspector']`, `[]` → `/home`
    - every role (Super Admin) → `/vendors`
  - Given a streetSweeper-only fake session, when `/` is opened, then the pathname is `/street-sweepers` and "District 2 Cleaners — Route Assignment" is on screen.
- **AC-2 Route guard [component].**
  - Given officer-only, admin-only, ccto-only or inspector-only sessions, when `/street-sweepers` is opened, then the pathname becomes `/home`, no sweeper name (for example "GARMA, MARICAR") is rendered, and the fake sweeper service was never called.
  - Given `superAdmin` or `adminSweeper`, `/street-sweepers` opens the screen.
  - Signed out, `/street-sweepers` goes to `/login`.
  - **[browser]** Signed in as the Super Admin, a reload on `/street-sweepers` stays on the page.
- **AC-3 Sidebar with the role [component at 1440 px and in the 375 px nav sheet; browser].**
  - Given a session with `streetSweeper`, the sidebar shows an enabled link "Street Sweepers" (subtitle "Assignment & QR") between Vendor Management (if officer) and CCTO Personnel.
  - It is selected (`aria-current="page"`) on `/street-sweepers`, and pressing it navigates there.
  - A "Sweeper Workflows" group lists "District 2 Route Map" (selected on `/street-sweepers`, navigates to it) and "QR Field Verification, coming soon" (disabled, visible "Coming soon" chip; pressing does nothing).
  - The same items appear in the nav sheet at 375 px, and choosing one closes the sheet.
- **AC-4 Sidebar without the role [component].**
  - Given officer-only, admin-only or adminVendor sessions, there is no link whose name contains "Street Sweepers" and no "Sweeper Workflows" group.
  - "CCTO Personnel, coming soon" is still shown and disabled.
  - The officer's Vendor Management module and Vendor Workflows are unchanged.
  - The existing tests are updated only where listed in step 8.
- **AC-5 Top bar [component + browser].**
  - On `/street-sweepers`, the breadcrumb's accessible label is "Department of Public Services / Street Sweeper Management", with the visible text "Department of Public Services", "/" and "Street Sweeper Management".
  - The `topbar-actions` row contains "Import Roster XLS" (secondary, upload icon) and "Print District 2 IDs" (primary, print icon). Both are disabled, with the accessible names "Import Roster XLS, coming soon" and "Print District 2 IDs, coming soon", and pressing them calls nothing.
  - On `/vendors` the top bar is unchanged: "Office of the City Market Administrator / Vendor Management System", Import Google XLS and Export Print Batch.
  - `/accounts`, `/home` and `/settings` breadcrumbs are unchanged.
- **AC-6 Document title [component, Platform.OS = web].** `/street-sweepers` sets "District 2 Route Map — CityPass Cebu".

### B. Layout parity with the design
- **AC-7 Page header [component + browser].**
  - A level-1 header reads "District 2 Cleaners — Route Assignment".
  - The subtitle text matches the design exactly.
  - The chips read "Shifts: 4–9 AM • 1–4 PM" and "16 Active Cleaners". The count is derived: the test sets the fake roster to 15 active + 1 inactive and expects "15 Active Cleaners".
  - The caption reads "Roster import, ID printing and QR verification are coming soon."
- **AC-8 Grid [browser].**
  - At 1440 px, the roster card is on the left and the map card is on the right above the selected card. The width ratio is about 5:7 (±5 %), and the tops are aligned.
  - At 1024, 375 and 320 px, there is one column in the order roster, map, selected card.
- **AC-9 Roster card [component].**
  - The title is "District 2 Cleaners Legend", the subtitle is "Select a cleaner to highlight their assigned street", and the scale chip is "1:6,500".
  - The search field has the accessible name "Filter sweepers" and the placeholder "Filter by route # or name...".
  - Exactly 16 rows appear in route order 1–16. Each shows its route number, NAME and area label exactly as in the seed table.
- **AC-10 Map card [component + browser].**
  - The title is "District 2 Assigned Areas" and the subtitle is "Cebu City, Philippines • Tap any pin or route to view assigned sweeper".
  - A radio group "Map type" has "Map" checked.
  - The caption "Route lines are approximate." is shown.
- **AC-11 Selected card [component].**
  - On load, `selected-sweeper-card` shows the avatar labelled "GARMA, MARICAR (no photo)", the ID "CEB-SWP-2026-0001", "Active Shift", the name header "GARMA, MARICAR", "Route #1 • Osmeña Blvd. North (Fuente Circle)", and a QR image labelled "Sweeper ID QR code for GARMA, MARICAR".
  - It also shows the disabled buttons "Print Sweeper ID, coming soon" and "Verify QR, coming soon".
  - **[code]** The `QrCode` `payload` is the sweeper ID.

### C. Roster search
- **AC-12 `filterSweepers` [unit].**
  - `''` and `'   '` → all 16 in route order.
  - `'garma'`, `'GARMA'` → [1].
  - `'maricar garma'` → [1].
  - `'empalmado'` → [6, 7].
  - `'anana'`, `'añana'` → [8].
  - `'capina'` → [14].
  - `'ma. dulce'` → [9].
  - `'7'`, `'#7'`, `'route 7'` → [7].
  - `'1'` → [1] (exact route match).
  - `'16'` → [16].
  - `'99'` → [].
  - `'colon'` → [] (area labels are not searched).
  - `'zzz'` → [].
  - The input array is not mutated.
- **AC-13 Search UI [component + browser].**
  - Typing "empalmado" leaves exactly rows 6 and 7, and "Showing 2 of 16 cleaners" is exposed in a polite live region.
  - Typing "zzz" shows "No cleaners match “zzz”." and a "Clear search" button. Pressing it (or the field's "Clear search" ×, or Escape on web) restores all 16 rows and removes the live text.
- **AC-14 Selection survives filtering [component].** Select route 9, then type "garma". Row 9 is hidden, and the card still shows CEB-SWP-2026-0009 while the map stub still receives `selectedRoute` 9 (D7).

### D. Selection sync between roster, map and card
- **AC-15 Initial state [component].** On load, row 1 has `accessibilityState.selected === true` and every other row `false`. The card shows route 1, and the map receives `selectedRoute={1}`.
- **AC-16 Roster → card and map [component + browser].**
  - Pressing row 9 marks it selected and unselects row 1.
  - The card then shows "CEB-SWP-2026-0009", "CONAHAP, MA. DULCE", "Route #9 • Sanciangko St. — GV Tower / ACT", and a QR labelled for CONAHAP, MA. DULCE. The map receives `selectedRoute={9}`.
  - **[browser]** Route 9's line is drawn thicker and fully opaque, other routes are visibly dimmed, and pin 9 is enlarged and on top.
- **AC-17 Map → roster and card [component via the stub's `onSelect`; browser for real clicks].**
  - Clicking route 12's line (anywhere within about 9 px of it, the hit line) or pin 12 selects route 12. Row 12 becomes selected and the card shows "SURVILLA, GRACE".
  - **[browser]** This works at 1440 px with a mouse and at 375 px with touch emulation.
- **AC-18 Highlight rule [unit].** `routeStyle(true, true)` gives weight 8, opacity 1. `routeStyle(false, true)` gives weight 5, opacity 0.35.
- **AC-19 Bring into view [browser].** Zoom in to 17 over Fuente Circle and select route 10 (Colon) from the roster. The map pans and zooms so the whole of route 10 is visible. Selecting a route that is already fully visible does not move the map.

### E. Map rendering
- **AC-20 Base map and overlays [browser].** On first load, the map shows OSM tiles of downtown Cebu City (Fuente Osmeña Circle and Colon are both in view) and:
  - 16 colored route lines, each lying along its named street as judged visually at zoom 16 (approximate is acceptable)
  - a dashed District 2 outline enclosing all routes
  - 5 landmark labels (Fuente Osmeña Circle, CCMC, Elizabeth Mall, Cogon Ramos, USC Main)
  - 16 numbered circular pins with a white ring, each numeral legible
- **AC-21 Attribution [browser].** "© OpenStreetMap contributors" is visible at the bottom left of the map in light and dark mode, at every width including 320 px (not clipped or covered). The "OpenStreetMap" link points to `https://www.openstreetmap.org/copyright`.
- **AC-22 Map type toggle [unit + component + browser].**
  - `SegmentedControl` unit: an option with `disabled: true` has `accessibilityState.disabled`, uses its `accessibilityLabel`, and pressing it does not call `onChange`. Other options still work.
  - Screen: "Satellite, coming soon" is disabled and "Map" stays checked after pressing Satellite.
- **AC-23 Zoom [browser].**
  - The "Zoom in" and "Zoom out" buttons (each at least 44×44 px) change the zoom by one level. "Zoom in" is disabled at zoom 18 and "Zoom out" at zoom 13.
  - With the map container focused, `+` and `-` zoom and the arrow keys pan.
  - The mouse wheel over the map scrolls the page and does not zoom the map.
- **AC-24 Lazy load states [web-router].**
  - With `load-leaflet-map` mocked to a pending promise, the map area shows "Loading map…" at the expected height.
  - When it resolves to a stub component, the stub receives `district`, all 16 `sweepers`, `selectedRoute` and `onSelect`.
  - When it rejects, a `role="alert"` banner shows "The map could not be loaded. Check your connection and try again." Pressing Retry calls the loader again and renders the stub on success.
  - The roster stays usable in every state.
- **AC-25 Native fallback [component].** In the native Jest project, with `RouteMap` **not** mocked, the map area shows "The route map is available in the web portal.". Selecting rows still updates the card.
- **AC-26 No image marker icons [browser + code].**
  - The browser network log for `/street-sweepers` has no requests for `marker-icon.png`, `marker-icon-2x.png` or `marker-shadow.png`.
  - Pins use `divIcon`, and `pinHtml` interpolates only the integer route number and validated `#RRGGBB` colors (no names or free text).
- **AC-27 Resize [browser].** After resizing the window from 1440 to 375 px and back, the map has no unpainted grey regions within 1 s, and the selected route stays highlighted.

### F. Data integrity and service
- **AC-28 Seed integrity [unit].** For the bundled seed:
  - It has exactly 16 sweepers.
  - Routes are exactly the set 1..16.
  - IDs are unique and equal `CEB-SWP-2026-` + the route padded to 4 digits.
  - Names, area labels and streets equal the seed table exactly.
  - Colors equal the table, are unique, match `/^#[0-9A-F]{6}$/i`, and equal `SweeperRouteColors[route - 1]`.
  - Every `status` is `'active'`.
  - Every `path` has at least 2 points, and every path point and pin is inside lat [10.285, 10.315], lng [123.885, 123.905].
  - Every pin is ≤ 150 m from its own path (`distanceToPathMeters`).
  - The outline has ≥ 4 vertices, lies inside lat [10.280, 10.320], lng [123.880, 123.910], and contains every path point and pin (`pointInPolygon`).
  - There are exactly the 5 named landmarks, all inside the bbox.
  - `center` is inside the outline.
  - `shiftsLabel === 'Shifts: 4–9 AM • 1–4 PM'` and `scaleLabel === '1:6,500'`.
- **AC-29 Pin contrast [unit].** For all 16 colors, `contrastRatio(pinTextColor(color), color) >= 4.5`. `contrastRatio('#FFFFFF', '#000000')` is 21 (±0.01).
- **AC-30 Service and hook [unit + component].**
  - `createSeedSweeperService().getDistrictRoster('district-2')` resolves the 16 sweepers sorted by route. Mutating the result does not change the next call's result.
  - An unknown district rejects with `SweepersError` code `not-found`.
  - With the fake set to fail, the screen shows "The District 2 roster could not be loaded." with Retry, and Retry after clearing the failure renders 16 rows.
  - For an officer-only session on `/vendors`, the fake sweeper service's call count stays 0.

### G. Light and dark
- **AC-31 Theming [browser at 1440 and 375 px; code].**
  - In light and dark (Settings → Appearance), every surface, text and border on the page and its cards uses theme tokens. Text meets 4.5:1 (3:1 for large text) on its background.
  - In dark mode the map tiles are darkened by the tile-pane filter, while route lines, pins and the outline keep their light-mode colors. Zoom buttons, landmark labels and attribution use dark surfaces with legible text.
  - Switching the theme while on the page updates the map without a reload and without re-creating the map (the zoom and center are kept).
  - **[code]** `grep -rnE "#[0-9A-Fa-f]{3,8}\b"` over `src/` and `packages/` (excluding tests) finds new hex literals only in `src/constants/theme.ts`, and none in `route-map.css`.

### H. Responsive
- **AC-32 No horizontal page scroll [browser].**
  - At 1440, 1024, 375 and 320 px wide, in light and dark, `document.scrollingElement.scrollWidth <= window.innerWidth` on `/street-sweepers`.
  - No text or control is clipped. Long names and streets wrap.
  - The top-bar actions wrap below the breadcrumb at narrow widths.
  - The selected card's QR and buttons wrap below the identity block at 320 px.
- **AC-33 Map height [unit + browser].** `mapHeight(320) === 260`, `mapHeight(375) === 300`, `mapHeight(1024) === 400` and `mapHeight(1440) === 460`. In the browser the map container height matches at each width (±2 px).
- **AC-34 Shell at each width [browser].** At 1440 and 1024 px the persistent sidebar shows the Street Sweepers module as current. At 375 and 320 px the app bar and nav sheet are used, and the nav sheet shows the same items as AC-3.

### I. Accessibility
- **AC-35 Roster rows [component + browser].**
  - Each row has role button, the accessible name `Route <n>, <NAME>, <area label>` (for example "Route 9, CONAHAP, MA. DULCE, Sanciangko / ACT") and a selected state.
  - The rendered row height is at least 44 px.
  - **[browser]** Tab moves through the search field and then the rows in route order. Each focused row shows the visible focus ring from `global.css`. Enter and Space select the focused row.
  - The selected row shows a left accent bar in addition to its background (not color alone).
- **AC-36 Map accessibility and stacking [browser].**
  - The map wrapper is a region named "District 2 route map".
  - Each pin is focusable with Tab, has the accessible name "Route <n> — <NAME>", and Enter on a focused pin selects that route.
  - With the map on screen, the account menu popover (1440 px) and the nav sheet (375 px) render above the map and its controls.
- **AC-37 Touch targets and labels [component + browser].**
  - Roster rows, the search clear button, the Map/Satellite options, the zoom buttons, the selected-card buttons, the top-bar buttons and the sidebar items are all at least 44×44 px (or use `hitSlop` to reach 44).
  - Every interactive element has an accessible name.
  - Decorative color dots and icons are hidden from assistive tech.
- **AC-38 Color is not the only cue [code + browser].** Every roster row and every pin shows its route number as text. The selected route is identified by text (the card's "Route #N") as well as by line weight and opacity.

### J. Build safety and quality gates
- **AC-39 Web export [cmd + code].**
  - `npx expo export -p web` exits 0 and produces `dist/index.html` (single output).
  - In `dist/`, Leaflet's code (for example the string `leaflet-container` in JS) appears only in a non-entry async chunk, not in the entry bundle that `index.html` loads directly.
  - **[code]** `grep -rn "from 'leaflet'\|from 'react-leaflet'\|require('leaflet\|import('leaflet"` over `src/` matches only `RouteMap/LeafletRouteMap.web.tsx`. `load-leaflet-map.ts` is imported only by `RouteMap.web.tsx`, and test files mock it.
- **AC-40 Jest isolation [cmd].** `npx jest` passes. Neither the native nor the web-router project loads `leaflet` (the loader is mocked in every web-router test that renders `/street-sweepers`, and the native project resolves `RouteMap.tsx`).
- **AC-41 Gates [cmd].**
  - `npx jest` (both projects), `npx tsc --noEmit` and `npx expo lint` all pass with 0 errors in this cycle.
  - Every pre-existing test passes, apart from the assertions intentionally updated in steps 7–8 (`roles.test.ts` line 21, `role-routing.test.tsx` UA15 streetSweeper row and line 92, `portal-wide.test.tsx` lines 38–41, `account-menu.test.tsx` lines 300 and 309). Each update must assert the new behavior, not delete the check.
  - `npx expo-doctor` reports no new errors (any React Native Directory warning for leaflet is handled as described and noted).
- **AC-42 Scope [code].**
  - No file under `citypass-backend/` and no file in `citypass/` is created or modified by this feature.
  - No Firestore reads or callables are added.
  - The seed contains only the fields in the data model (Q2).
- **AC-43 No regressions [browser].** As the Super Admin, the following still behave as before: `/vendors` (registration, queue, pass view), `/accounts`, `/settings` (theme switch) and sign-out. The sidebar now additionally shows Street Sweepers and Sweeper Workflows.

## Expected changed files

### New
- `citypass-portal/src/app/(sweepers)/_layout.tsx`
- `citypass-portal/src/app/(sweepers)/street-sweepers.tsx`
- `citypass-portal/src/screens/sweepers/StreetSweepers/index.ts`, `StreetSweepersScreen.tsx`, `styles.ts`
- `citypass-portal/src/screens/sweepers/StreetSweepers/SweeperRoster/` (`index.ts`, `SweeperRoster.tsx`, `styles.ts`; a `SweeperRow` sub-file if split)
- `citypass-portal/src/screens/sweepers/StreetSweepers/RouteMapCard/` (`index.ts`, `RouteMapCard.tsx`, `styles.ts`)
- `citypass-portal/src/screens/sweepers/StreetSweepers/SelectedSweeperCard/` (`index.ts`, `SelectedSweeperCard.tsx`, `styles.ts`)
- `citypass-portal/src/screens/sweepers/StreetSweepers/RouteMap/` (`index.ts`, `types.ts`, `styles.ts`, `RouteMap.tsx`, `RouteMap.web.tsx`, `LeafletRouteMap.web.tsx`, `load-leaflet-map.ts`, `map-style.ts`, `route-map.css`)
- `citypass-portal/src/screens/sweepers/StreetSweepers/__tests__/StreetSweepersScreen.test.tsx`
- `citypass-portal/src/screens/sweepers/StreetSweepers/__tests__/map-style.test.ts`
- `citypass-portal/src/screens/sweepers/StreetSweepers/__tests__/route-map-web.router.test.tsx`
- `citypass-portal/src/services/sweepers.ts`
- `citypass-portal/src/services/sweepers.seed.ts`
- `citypass-portal/src/services/seed/district-2.ts`
- `citypass-portal/src/services/__tests__/sweepers-seed.test.ts`
- `citypass-portal/src/hooks/use-sweepers.ts`
- `citypass-portal/src/utils/sweeper-search.ts`, `src/utils/geo.ts`, `src/utils/color-contrast.ts`
- `citypass-portal/src/utils/__tests__/sweeper-search.test.ts`, `geo.test.ts`, `color-contrast.test.ts`
- `citypass-portal/src/navigations/__tests__/street-sweepers-routing.test.tsx`
- `citypass-portal/jest/fakes/sweepers.ts`
- `citypass-portal/docs/features/street-sweepers/implementation-notes.md` (developer)

### Modified
- `citypass-portal/package.json`, `package-lock.json` (`leaflet`, `react-leaflet`, `@types/leaflet`; possibly an `expo.doctor` exclude)
- `citypass-portal/src/constants/theme.ts` (`SweeperRouteColors`, `MapTokens`)
- `citypass-portal/packages/ui/src/Icon/icons.ts` (`map`, `qr-code-scanner`, `add`)
- `citypass-portal/packages/ui/src/SegmentedControl/SegmentedControl.tsx` (+ `styles.ts` if needed)
- `citypass-portal/packages/ui/src/__tests__/SegmentedControl.test.tsx`
- `citypass-portal/src/services/instances.ts`, `src/services/index.ts`
- `citypass-portal/src/utils/roles.ts`
- `citypass-portal/src/navigations/RootNavigators/RootNavigator.tsx`
- `citypass-portal/src/navigations/PortalNavigator/PortalNavigator.tsx`
- `citypass-portal/src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx` (+ `styles.ts` if needed)
- `citypass-portal/src/navigations/PortalNavigator/TopBar/TopBar.tsx` (+ `styles.ts` if needed)
- `citypass-portal/jest/app-routes.tsx`, `jest/fakes/index.ts`
- `citypass-portal/src/utils/__tests__/roles.test.ts` (line 21)
- `citypass-portal/src/navigations/__tests__/role-routing.test.tsx` (UA15 streetSweeper row, line 92)
- `citypass-portal/src/navigations/__tests__/portal-wide.test.tsx` (lines 38–41)
- `citypass-portal/src/navigations/__tests__/account-menu.test.tsx` (lines 300, 309)

### Not changed (scope guard)
- Anything under `citypass-backend/` and `citypass/`.
- `app.json` (no plugin or config change needed; if one turns out to be required, it must be justified in the implementation notes).
- `ios/` and `android/` (not present; CNG).

## Amendment A1 (user feedback, 2026-12-01): route lines instead of pins

User's words (relayed from the parent session): "Please remove the circle color. Instead, zoom in the straight path color from the starting point to the endpoint for a certain sweeper."

Changes to the plan:
- **Remove the numbered colored circle pins** (the `divIcon` route-number markers) from the map. Each sweeper is shown only by their route **path line** in their route color, drawn from the route's start point to its end point.
- **Selecting a sweeper** (roster row or clicking the line) **zooms/fits the map to that sweeper's path** (start to end, with padding), highlights that line (thicker, fully opaque) and dims the others. Clearing the search does not change the selection.
- The route number stays as a non-color cue: hovering/focusing a line shows a tooltip "Route N — NAME", and the selected route shows a permanent label with its route number near its midpoint (a text label, not a colored circle).
- The `pin` field in the seed and pin-specific tests/criteria are removed or replaced. Landmarks, District 2 outline, legend (roster), attribution and zoom controls stay. The map subtitle becomes "Cebu City, Philippines • Tap a route or select a sweeper to view their assigned street".

Superseded: every pin requirement in AC-22, AC-25, AC-26 (divIcon pins), AC-28 (pin ≤150 m from path) and the pin parts of other criteria. Criteria about routes, outline, landmarks, legend, selection sync and attribution still apply.

New acceptance criteria:
- **AC-44 No pins [browser + code].** `/street-sweepers` shows no numbered colored circle markers; no route-number `divIcon` markers exist in `LeafletRouteMap.web.tsx`; the seed type has no `pin` field.
- **AC-45 Path lines [browser + unit].** All 16 routes render as polylines in their route color; each path has a distinct start and end point (≥ 2 points, start ≠ end) inside the Cebu bbox and the District 2 outline.
- **AC-46 Zoom to selection [browser + unit].** Selecting a roster row fits the map to that sweeper's path bounds (the whole path visible, map zoom increases versus the district view for short routes); selecting another row re-fits to it. Clicking a route line selects it and fits it the same way.
- **AC-47 Non-color cue [browser].** The selected route shows a visible route-number text label on the map, and every line has an accessible tooltip/title "Route N — NAME".
- **AC-48 Dark/light + responsive [browser].** AC-44–AC-47 hold at 1440/1024/375/320 px in light and dark mode.

## Amendment A2 (user feedback, 2026-12-01): routes must follow real streets

User's words (relayed): "Please fix, use the street route, not just a random coordinates, connect it with real streets. even if zoom in-out follow the streets pattern based on the assigned location."

Decision:
- Route geometry is **generated ahead of time** from OpenStreetMap road data by a committed dev script, `scripts/build-sweeper-routes.mjs`, and stored as a generated seed file (`src/services/seed/district-2-routes.generated.ts`, with a header saying it is generated and the date). The portal makes **no runtime calls** to a routing or geodata service; only the existing OSM tile layer is used at runtime.
- The script input is, per sweeper, a short list of hand-picked **waypoints placed on the assigned street** (start, optional vias, end) and the **expected street name(s)** (e.g. "Osmeña Boulevard", "Natalio Bacalso Avenue"). It calls the public OSRM demo router (`router.project-osrm.org`, `foot` or `driving` profile, `overview=full`, `geometries=geojson`, `steps=true`) once per route at dev time, keeps the full road geometry (every vertex), and records per-route the share of distance whose step `name` matches the expected street(s). Requests are sequential with a delay, and only public street coordinates are sent; no user data.
- The script **fails** if any route's matched share is below 80%, or if the geometry has fewer than 10 points, or leaves the Cebu bbox / District 2 outline. Fix by moving waypoints, not by loosening the check.
- Render the stored geometry as-is (no simplification below zoom 18 accuracy; Leaflet's `smoothFactor` ≤ 1).
- Caption: "Route lines follow OpenStreetMap streets; assignments are indicative." Data attribution stays "© OpenStreetMap contributors" (ODbL).

New acceptance criteria:
- **AC-49 Generated road geometry [code + cmd].** `scripts/build-sweeper-routes.mjs` exists and regenerates `district-2-routes.generated.ts`; the seed paths come only from that file; the file header records source (OSRM/OSM) and generation date; the portal source has no runtime request to OSRM/Overpass/Nominatim.
- **AC-50 Street match [unit].** The generated file stores, per route, the expected street name(s) and `matchedShare`; a unit test asserts every route has `matchedShare ≥ 0.8`, ≥ 10 points, start ≠ end, all points inside the bbox and the District 2 outline.
- **AC-51 On the road at every zoom [browser].** For each of the 16 routes, selecting it and zooming to 18 shows the line lying on the road centerline of its named street (no segments cutting across blocks or buildings); at zoom 13–17 the line follows the street pattern. Spot-check evidence screenshots for at least routes 1, 6, 9, 13 and 16 in the UI test report, and confirm the remainder visually.
- **AC-52 Assigned area [browser].** Each route lies on the street named in the sweeper's `street` field / roster area label.

## Amendment A3 (user feedback, 2026-12-01): one workflows group at a time

User's words: "Switch the workflows if which modules is selected to save space." (annotated on the mobile nav sheet, where Vendor Workflows and Sweeper Workflows were both listed).

- The sidebar / nav sheet shows **only the workflows group of the current module**: on `/vendors` and `/vendors/[id]`, "Vendor Workflows"; on `/street-sweepers`, "Sweeper Workflows". Never both.
- On pages outside a module (`/accounts`, `/settings`, `/home`), show the group of the user's landing module (officer → Vendor Workflows; otherwise streetSweeper → Sweeper Workflows; neither → none), so the sidebar never shows two groups.
- A group still only appears when the user holds that module's role.

New acceptance criteria:
- **AC-53 [browser + unit].** As Super Admin: on `/street-sweepers` only "Sweeper Workflows" is shown; on `/vendors` only "Vendor Workflows"; switching modules swaps the group without a reload. Holds in the desktop sidebar (1440/1024) and the mobile nav sheet (375/320).
- **AC-54 [unit].** On `/accounts` and `/settings` exactly one group (or none) is shown, per the landing-module rule; a streetSweeper-only user never sees Vendor Workflows and an officer-only user never sees Sweeper Workflows.

## Amendment A4 (orchestrator decisions on QA cycle 1, 2026-12-01)
- **AC-18 / AC-20 (BUG-1):** unselected routes must stay clearly visible on the tiles in light and dark mode. Replace the fixed 0.35 dim opacity: draw every route over a casing line (light tiles: a white casing; dark tiles: a dark casing from theme tokens), with unselected routes at opacity ≥ 0.7 and the selected one at 1.0 and thicker. "Dimmed" now means thinner and slightly lower opacity, not near-invisible.
- **AC-33 (BUG-5):** the plan's `mapHeight` formula is authoritative: `mapHeight(375)` is 260 (±4 px in the browser). The "300" in AC-33 was a typo.
