# Feature plan: street-sweepers-v2

## Request
Turn the Street Sweepers proof of concept (bundled 16-sweeper District 2 seed, `/street-sweepers`) into a real module backed by Firestore and Cloud Functions:
1. A **Cleaners** screen to add, edit, deactivate and reactivate cleaners. Cleaners are never deleted.
2. **Districts and routes** that staff draw as polygons on the Leaflet map (web) and can add and edit. A route with no assignment is gray.
3. The existing "District 2 Cleaners — Route Assignment" screen shows the real cleaners, districts and routes, with a district selector.
4. **Recurring assignments**, for example Monday–Friday 4:00–8:00 AM (Asia/Manila).
5. A route stays gray after it is assigned. It takes its auto-generated colour only while the current shift occurrence has a valid **check-in**: a photo plus a live location inside the route polygon, sent by the future sweeper inspector app. This pass builds the backend check-in callable and the portal colouring. The mobile app is out of scope; this plan defines the endpoint contract it will use.

### User decisions (final, not open)
- **U1. Item 5 is backend + portal only.** The check-in callable `submitRouteCheckIn` takes a photo upload (stored in Storage) and GPS lat/lng/accuracy. It checks point-in-polygon on the server against the route polygon, stamps the server time, and matches the check-in to the active recurring assignment shift. It is tested with emulator data and a dev script. The sweeper inspector mobile app is a separate future feature (see "Mobile contract").
- **U2. Storage is Firestore.** Only Cloud Functions (Admin SDK) write the new collections. Reads require the `streetSweeper` role and an active staff doc, in the same style as `isActiveOfficer`. Add rules tests. Nothing is deployed.
- **U3. Staff draw the shapes.** Staff draw route and district polygons by clicking points on the Leaflet map (web), and can add and edit districts and routes. District 2 and its 16 routes are seeded as starting polygons: buffered corridors around the current OSM-derived polylines. The seed script is emulator-only and refuses any host other than `127.0.0.1`.
- **U4. Colour resets per shift occurrence.** A route is coloured only for the current scheduled shift occurrence, and only when that occurrence has a valid in-polygon check-in. It is gray again at the next shift until a new check-in arrives. Unassigned routes are always gray. Each route's colour is deterministic and distinct, comes from an accessible palette, and is never the only cue: status text is always shown as well.
- **U5. Cleaners are deactivated, never deleted.** Deactivated cleaners cannot get new assignments. Their existing assignments end (D6).
- **U6. Store only the personal data that is needed** (D5). The seed uses fictional sample names only.
- **U7. Test on the web first.** No mobile simulator. Test data comes from the emulators only.
- **U8. Done** means tests, typecheck and lint pass in the portal and in the backend functions.
- **U9.** The disabled "coming soon" actions from v1 (Import Roster XLS, Print District 2 IDs, Print Sweeper ID, Verify QR, QR Field Verification) may stay as they are.

### Decisions this plan makes
- **D1. Who manages the data.** Every write callable except check-in requires `requireStaff(auth, ['streetSweeper'], loadOfficer)`: an active `officers/{uid}` doc whose `roles` include `streetSweeper`, plus the claim. That covers Super Admins (they hold every role) and `admin + streetSweeper` scoped admins. Plain streetSweeper staff can also manage cleaners, districts, routes and assignments, because "staff can add, edit and deactivate" (see Q4). A vendor-scoped admin (`admin + officer + inspector`), `inspector`, `ccto` or `officer` alone gets `permission-denied`.
- **D2. Check-in caller.** `submitRouteCheckIn` also requires `streetSweeper` (Q12). The vendor `inspector` role is **not** accepted, because it belongs to the vendor Verifier.
- **D3. Colour rule.** The status of a route at time `now` (Manila) is exactly one of the following:
  - `unassigned`: no `active` assignment whose date range includes today or a later day → **gray**, text "Unassigned".
  - `off-shift`: it has such an assignment, but no shift occurrence is in progress now → **gray**, text "Off shift".
  - `awaiting-check-in`: an occurrence is in progress (`start ≤ now < end`) and the route's `lastCheckIn` is not for that assignment and occurrence date → **gray**, text "Awaiting check-in".
  - `checked-in`: an occurrence is in progress and `lastCheckIn.assignmentId` and `lastCheckIn.occurrenceDate` match it → **route colour**, text "Checked in 4:12 AM".

  When the occurrence ends, the route turns gray again (Q1).
- **D4. Route colour.** `routeColor(number) = SweeperRouteColors[(number − 1) % 16]`. It is computed in the portal and not stored.
  - It is deterministic and distinct within a district for up to 16 routes, because route numbers are unique per district. The route number is always shown as text, which tells routes 1 and 17 apart.
  - The 16 palette values are **retuned** in `theme.ts`, so every colour has ≥ 3:1 contrast against both map casings (`MapTokens.casing.light` `#FFFFFF` and `.dark` `#0C0E11`), and every pair is clearly distinct (AC-36).
  - Gray is the new token `MapTokens.routeIdle`.
  - Gray routes are also drawn with a **dashed** stroke and a lighter fill. Coloured routes use a solid stroke. So the state shows by pattern as well as colour.
- **D5. Minimal cleaner record:** `id` (`CEB-SWP-YYYY-NNNN`), `fullName`, `fullNameKey`, `status`, and audit timestamps and uids.
  - **No contact number, address, birth date or photo.** None of them is needed to assign a route or verify a check-in. Data minimisation under the Data Privacy Act of 2012 (RA 10173) argues against collecting them. They can be added later with a stated purpose (Q5).
  - Check-in photos and GPS fixes are stored only in server-only places: `sweeperCheckIns` (no client reads) and Storage `sweeper-check-ins/` (writes denied; reads need the `streetSweeper` claim). The portal reads only the denormalised `lastCheckIn` summary on the route, which has no coordinates and no photo.
- **D6. Deactivating a cleaner ends all their `active` assignments** in the same transaction (`status: 'ended'`, `endedReason: 'cleaner-deactivated'`). Their routes therefore become `unassigned` (gray) at once, and no route looks staffed by an inactive person.
  - Reactivating a cleaner does **not** restore the ended assignments. Staff assign them again.
  - The cleaner doc and the ended assignments are kept as history.
- **D7. Assignments cannot be edited.** To change one, end it and create a new one. Ending changes only `status`, `endedAt`, `endedBy` and `endedReason`; `status` decides everything else.
  - **Conflicts are rejected:** two `active` assignments conflict when their date ranges overlap, their weekdays intersect and their minute ranges overlap (half-open `[start, end)`).
  - A **route** may not have two conflicting assignments, so at most one occurrence is current per route.
  - A **cleaner** may not have two conflicting assignments.
  - A route may have several non-conflicting assignments, for example 4–8 AM and 1–4 PM.
- **D8. Time model.**
  - Asia/Manila is a fixed UTC+08:00 with no DST, so both projects use a constant `MANILA_OFFSET_MINUTES = 480` in pure modules. These are duplicated on purpose, like `validation.ts`; there are no cross-folder imports.
  - Times are stored as `startMinute` / `endMinute` integers (0–1439 / 1–1440). `endMinute 1440` means "24:00", which allows an all-day shift.
  - A shift must have `start < end`. **Overnight shifts are not supported** in v2 (Q7).
  - Weekdays are ISO numbers: 1 = Monday … 7 = Sunday.
  - Dates are Manila calendar dates `YYYY-MM-DD`. `endDate` is inclusive and nullable (open-ended).
  - The occurrence of an assignment on Manila date `d` runs from `d + startMinute` to `d + endMinute`.
  - The server's `Timestamp.now()` is authoritative. Device times are informational only.
- **D9. Check-in time window:** from `occurrenceStart − 15 min` (`CHECK_IN_EARLY_MINUTES`) to `occurrenceEnd`, exclusive (Q2).
  - An early check-in counts for the occurrence it precedes, so the route is coloured from that occurrence's start.
  - Required GPS accuracy is ≤ 50 m (`MAX_CHECK_IN_ACCURACY_M`, Q3).
  - The point must be strictly inside the route polygon (even-odd ray casting). A point on the boundary is not guaranteed to count as inside.
- **D10. Polygons.**
  - Stored as arrays of `{ lat, lng }` maps, because Firestore does not allow nested arrays.
  - Not closed: the first vertex is not repeated.
  - Must be simple (no self-intersection), with 3–100 vertices for routes and 3–200 for districts.
  - Every vertex must be inside the Cebu City bounding box `CEBU_BOUNDS = { south: 10.20, north: 10.55, west: 123.70, east: 124.05 }`.
  - Area: 100 m² – 5 km² for a route, 0.01 – 50 km² for a district.
  - A route polygon is **not** required to lie inside its district outline (Q10).
- **D11. Districts and routes are added and edited only.** No delete or archive in v2 (Q8). Route numbers are unique within a district (1–99). District names are unique, compared case-insensitively.
- **D12. The map reads status by polling, not with live listeners.**
  - The routes query refetches every 60 s while the screen is mounted, and there is a "Refresh status" button.
  - A `useNow(30_000)` clock recomputes the statuses on screen, so a route turns gray when its shift ends with no refetch.
- **D13. The bundled v1 seed leaves the portal.**
  - Delete `src/services/seed/district-2.ts`, `district-2-routes.generated.ts`, `sweepers.seed.ts` and their tests. The roster names were real staff names (v1 Q2) and are no longer shipped in the public JS bundle.
  - The OSM-derived polylines move once into `citypass-backend/functions/scripts/data/district-2-routes.json` (public OSM geometry, no personal data).
  - The generator `scripts/build-sweeper-routes.mjs` moves with them to `citypass-backend/functions/scripts/` and writes that JSON. **It is not re-run** in this pass, because it makes network calls.
- **D14. Selection on the map screen becomes per route** (`selectedRouteId`), not per sweeper.
  - The v1 `SelectedSweeperCard` becomes `SelectedRouteCard`. It shows the route, its status and its assignments, with **Assign cleaner** and **End** actions.
  - The v1 card QR is dropped, because a route can have several cleaners. The disabled "Print Sweeper ID" / "Verify QR" buttons stay (U9).
  - The `shiftsLabel` and `scaleLabel` chips are dropped, since a Firestore district has neither.
- **D15. Routes and navigation.**
  - `/street-sweepers` is the map, with `?district=<id>`.
  - `/street-sweepers/cleaners` is the Cleaners screen.
  - `/street-sweepers/areas` is Districts & Routes.
  - Sidebar "Sweeper Workflows": **Route Map**, **Cleaners**, **Districts & Routes**, and the unchanged "QR Field Verification, coming soon". Each item is active on its exact path.
  - `chromeFor` and `isSweeperPath` already match on the `/street-sweepers` prefix, so they need no change.
- **D16. No new npm packages.**
  - The polygon editor is custom react-leaflet code: `useMapEvents` click to add a vertex, draggable `divIcon` vertex markers, and a `Polygon` preview.
  - `leaflet-draw` is unmaintained, and Geoman would add a dependency.
  - Non-drag alternatives (WCAG 2.5.7) are the "Add point at map centre" crosshair button, a lat/lng text entry, and a vertex list with Remove buttons.

## Open questions (each has a default the developer implements)
- **Q1. How long does the colour last after a check-in?** Default: **until the end of that occurrence** (D3). Alternative: keep the colour until the next occurrence starts.
- **Q2. How early may a check-in come?** Default: 15 min before the start. No check-ins after the end.
- **Q3. GPS accuracy limit.** Default: 50 m.
- **Q4. Should only `admin + streetSweeper` (and Super Admin) edit districts and routes?** Default: no. Any active streetSweeper staff may (D1).
- **Q5. Cleaner contact number.** Default: not collected (D5).
- **Q6. Retention of check-in photos and GPS.** Default: kept, with no TTL, in v2. A retention policy (for example 90 days via a Firestore TTL and a Storage lifecycle rule) must be decided before production.
- **Q7. Overnight shifts** (for example 22:00–02:00). Default: not supported. Staff create two assignments.
- **Q8. Archive or delete of districts and routes.** Default: not in v2.
- **Q9. Viewing check-in photos in the portal.** Default: not in v2. The Storage read rule is ready for it.
- **Q10. Must route polygons lie inside the district outline?** Default: no, not enforced.
- **Q11. Several check-ins in one occurrence.** Default: every valid check-in is stored, and `lastCheckIn` is the latest. The status is unchanged.
- **Q12. A separate "sweeper inspector" role?** Default: no, reuse `streetSweeper`.

## Architecture notes

### Reuses
- **Backend:**
  - `lib/callable.ts` (`callable()`, region `asia-southeast1`)
  - `lib/auth.ts` (`requireStaff`)
  - `lib/firebase.ts` (`db`, `loadOfficer`)
  - `lib/validation.ts` (`isPlainObject`, `cleanText`, `normalizeKey`, the `NAME_CHARS` rule: copy the regex into the sweeper input module, or export it)
  - `COLLECTIONS` / constants in `lib/config.ts`
  - the photo flow of `scans/record-scan-action.ts` (strict base64, size cap, JPEG magic bytes, per-request object path, delete the object when the transaction fails). Copy the logic into a new `lib/jpeg.ts`; **do not modify `recordScanAction`**.
  - the counter pattern from vendors (`counters/{id}.last` in a transaction)
  - emulator test helpers (`createStaff`, `expandedSuperAdmin`, `clientFor`, `failure`)
  - `rules.test.ts` contexts (`sweeper`, `adminSweeper`, `superAdmin`, `demoted`, `adminOfficer`, …)
- **Portal:**
  - **Pattern:** `vendors.firebase.ts` + `firebase/vendor-backend.ts` (an injectable backend: Firestore reads + `callFunction`). Map errors to `SweepersError` the way `accounts.firebase.ts` maps them (`functionsCode`, `details.reason`, `fieldErrors`).
  - **Hooks and fakes:** TanStack hooks like `use-accounts.ts`, `jest/fakes/*`, `createFakeInstances()`, and `TEST_STAFF` sessions (`streetSweeper`, `adminSweeper`, `superAdmin`, `officer`, `adminVendor`).
  - **UI (`@packages/ui`):** `Card`, `Badge`, `Banner`, `Button`, `IconButton`, `Dialog`, `TextField`, `SelectField`, `Checkbox`, `DateField`, `SearchField`, `SegmentedControl`, `Icon`.
  - **App:** `DocumentTitle`, `useBreakpoint`, `useTheme` / `useThemeName`, `Typography`, `Spacing`, `MinTouchTarget`.
  - **Existing map code:** the `RouteMap` lazy-load shell (`RouteMap.web.tsx`, `load-leaflet-map.ts`, native fallback), `map-style.ts`, `route-map.css`, `bring-to-front.ts`, `utils/geo.ts` (`pointInPolygon`, `boundsOf`, `fitZoom`), `utils/color-contrast.ts`.
  - **UserAccounts:** the list + dialog + confirm structure of `screens/admin/UserAccounts/` (`AccountFormDialog`, `ConfirmDialog` patterns).

### Data model (Firestore; every client write is denied)
```ts
// sweeperCleaners/{cleanerId}            cleanerId = 'CEB-SWP-2026-0001' (counters/sweeper-{year}.last, Manila year)
{ id, fullName /* 'LAST, FIRST MIDDLE', 2–80, NAME_CHARS */, fullNameKey, status: 'active'|'inactive',
  createdAt, createdBy, updatedAt, updatedBy, deactivatedAt: Timestamp|null, deactivatedBy: string|null }

// sweeperDistricts/{districtId}          districtId: seed 'district-2'; new = Firestore auto ID
{ id, name /* 2–60, unique (nameKey) */, nameKey, outline: {lat,lng}[] /* 3–200, simple */,
  landmarks: {name,lat,lng}[] /* seed only; not editable in v2 */, createdAt, createdBy, updatedAt, updatedBy }

// sweeperRoutes/{routeId}                routeId: seed 'd2-r01'…'d2-r16'; new = auto ID
{ id, districtId, number /* 1–99, unique per district */, label /* 2–60, roster label */, street /* 0–120 */,
  polygon: {lat,lng}[] /* 3–100, simple */, createdAt, createdBy, updatedAt, updatedBy,
  lastCheckIn: null | { checkInId, assignmentId, cleanerId, occurrenceDate /* YYYY-MM-DD */,
                        occurrenceStart: Timestamp, occurrenceEnd: Timestamp, at: Timestamp } }

// sweeperAssignments/{assignmentId}      auto ID
{ id, cleanerId, routeId, districtId, daysOfWeek: (1..7)[] /* sorted, unique, ≥1 */,
  startMinute /* 0–1439 */, endMinute /* 1–1440, > start */, timezone: 'Asia/Manila',
  startDate /* YYYY-MM-DD ≥ today (Manila) at creation */, endDate: string|null /* ≥ startDate */,
  status: 'active'|'ended', endedReason: null|'ended-by-staff'|'cleaner-deactivated',
  createdAt, createdBy, endedAt: Timestamp|null, endedBy: string|null }

// sweeperCheckIns/{checkInId}            checkInId = clientRequestId (UUID v4) → idempotent retries
{ id, routeId, districtId, assignmentId, cleanerId, occurrenceDate, occurrenceStart, occurrenceEnd,
  location: { lat, lng, accuracyM }, photoPath, capturedAt: string|null /* device, informational */,
  receivedAt: Timestamp /* server clock, authoritative */, submittedBy: uid }

// counters/sweeper-{year}  { last }      (counters stay fully denied to clients)
// Storage: sweeper-check-ins/{routeId}/{checkInId}.jpg   (written only by submitRouteCheckIn)
```
Indexes:
- **No composite index needed.** The client sorts results itself.
- Portal reads: all districts, `sweeperRoutes where districtId ==`, all cleaners, and `sweeperAssignments where status == 'active'`.
- Server transaction queries are equality-only: `routeId == X && status == 'active'`, `cleanerId == X && status == 'active'`, and `districtId == X && number == N`.
- If the emulator or Firestore asks for an index, add it to `firestore.indexes.json` and note it.

### Callables (all `callable(...)`, `asia-southeast1`; input parsed by pure `parse*` functions that throw `invalid-argument` with `details.fieldErrors`)
| Name | Auth | Request | Response | Main errors |
|---|---|---|---|---|
| `createCleaner` | streetSweeper | `{ fullName }` | `CleanerDto` | `invalid-argument` (fieldErrors.fullName); `already-exists` (active cleaner with the same `fullNameKey`) |
| `updateCleaner` | streetSweeper | `{ cleanerId, fullName }` | `CleanerDto` | `not-found`; `invalid-argument`; `already-exists` |
| `setCleanerActive` | streetSweeper | `{ cleanerId, active: boolean }` | `{ cleaner: CleanerDto, endedAssignmentIds: string[] }` | `not-found`. Idempotent when already in the requested state (returns `[]`). Deactivation ends assignments (D6). |
| `saveSweeperDistrict` | streetSweeper | `{ districtId?: string, name, outline: {lat,lng}[] }` | `DistrictDto` | `invalid-argument` (fieldErrors.name / .outline); `already-exists` (name); `not-found` (unknown id) |
| `saveSweeperRoute` | streetSweeper | `{ routeId?: string, districtId, number, label, street, polygon }` | `RouteDto` | `invalid-argument` (fieldErrors.number/label/street/polygon); `not-found` (district/route); `already-exists` (number in district). The `districtId` of an existing route cannot change. Saving keeps `lastCheckIn`. |
| `createSweeperAssignment` | streetSweeper | `{ cleanerId, routeId, daysOfWeek, startMinute, endMinute, startDate, endDate: string\|null }` | `AssignmentDto` | `invalid-argument`; `not-found`; `failed-precondition` with `details.reason` `cleaner-inactive` \| `route-conflict` \| `cleaner-conflict` (+ `details.conflictId`) |
| `endSweeperAssignment` | streetSweeper | `{ assignmentId }` | `AssignmentDto` | `not-found`; `failed-precondition` `already-ended` |
| `submitRouteCheckIn` | streetSweeper | see "Mobile contract" | see "Mobile contract" | see "Mobile contract" |

Shared validation rules:
- IDs: `^[A-Za-z0-9_-]{1,64}$`, or the cleaner pattern `^CEB-SWP-\d{4}-\d{4}$`.
- Unknown keys are rejected.
- Numbers must be finite.
- Polygons: D10. Use pure `isSimplePolygon`, `polygonAreaM2` and `inBounds` from `src/sweepers/geo.ts`.

Uniqueness, conflict and counter checks all run **inside Admin SDK transactions** that use queries.

DTO timestamps are ISO strings. Points are `{ lat, lng }` in DTOs and become `[lat, lng]` tuples in the portal adapter.

### Mobile contract (future sweeper inspector app; built and tested now on the backend only)
`submitRouteCheckIn` (Firebase callable, region `asia-southeast1`). The caller signs in with Firebase Auth as a staff account that has the Street Sweepers role. The existing activation, device enrollment and PIN flow can be reused by that app; it is not part of this feature.
```ts
// request
{ clientRequestId: string;               // UUID v4, generated once per capture; reuse it on retry
  routeId: string;
  location: { lat: number; lng: number; accuracyM: number };   // finite; lat −90..90, lng −180..180; 0 < accuracyM ≤ 10000
  photo: { contentType: 'image/jpeg'; data: string };          // standard padded base64, decoded 1 B–2 MB, starts FF D8 FF
  capturedAt?: string }                  // device ISO time, informational only
// response (accepted)
{ checkInId: string; routeId: string; assignmentId: string; cleanerId: string;
  occurrence: { date: 'YYYY-MM-DD'; start: string; end: string };   // ISO
  receivedAt: string; duplicate: boolean }                           // duplicate=true when clientRequestId was already stored
```
| Code | `details.reason` | Meaning / app behaviour |
|---|---|---|
| `unauthenticated` / `permission-denied` | (none) | Not signed in, or no active streetSweeper staff doc. Sign in again. |
| `invalid-argument` | (none) | The request shape is bad. This is a bug in the app. |
| `not-found` | `route-not-found` | Unknown route. Refresh the route list. |
| `failed-precondition` | `photo-invalid` | Not a JPEG of at most 2 MB. Retake the photo. |
| `failed-precondition` | `low-accuracy` | `accuracyM > 50`. Wait for a better fix. |
| `failed-precondition` | `no-active-shift` | No assignment occurrence in `[start − 15 min, end)` right now. |
| `failed-precondition` | `outside-route` | The point is not inside the route polygon. |
| `permission-denied` | `not-owner` | The `clientRequestId` exists but was submitted by another user. |
| `unavailable` | (none) | The photo could not be stored. Retry with the **same** `clientRequestId`. |

Server order:
1. Run `requireStaff`, then `parse`.
2. If `sweeperCheckIns/{clientRequestId}` exists: return it with `duplicate: true` when `submittedBy == uid`, otherwise fail `not-owner`. Nothing new is stored.
3. Check accuracy, then decode the photo (with a length cap before decoding).
4. Read the route (`route-not-found`) and its active assignments.
5. Run the pure `decideCheckIn(route.polygon, assignments, point, now)` → `outside-route` | `no-active-shift` | `{ assignment, occurrence }`. Check the polygon first, then the shift.
6. Upload the photo with the Admin SDK to `sweeper-check-ins/{routeId}/{checkInId}.jpg`.
7. In a transaction: read the route and the assignment again, run `decideCheckIn` again with the same `now`, `create` the check-in doc (it fails if it already exists), and set `route.lastCheckIn`.
8. If the transaction fails, delete the uploaded object (best effort, as in `recordScanAction`).

Logs never contain coordinates or photo data, only `routeId`, the reason and the uid.

The app may read `sweeperDistricts`, `sweeperRoutes`, `sweeperAssignments` and `sweeperCleaners` directly (rules allow active streetSweeper staff) to show the inspector their routes.

### Rules
`firestore.rules`:
```
function isActiveSweeperStaff() {
  return signedIn() && request.auth.token.get('streetSweeper', false) == true
    && exists(officerDocPath()) && get(officerDocPath()).data.active == true
    && (!('roles' in get(officerDocPath()).data) || 'streetSweeper' in get(officerDocPath()).data.roles);
}
match /sweeperDistricts/{id}   { allow read: if isActiveSweeperStaff(); allow write: if false; }
match /sweeperRoutes/{id}      { allow read: if isActiveSweeperStaff(); allow write: if false; }
match /sweeperCleaners/{id}    { allow read: if isActiveSweeperStaff(); allow write: if false; }
match /sweeperAssignments/{id} { allow read: if isActiveSweeperStaff(); allow write: if false; }
match /sweeperCheckIns/{id}    { allow read, write: if false; }   // server-only (GPS + photo path)
```
Update the header comment.

`storage.rules`:
```
function isSweeperStaff() { return request.auth != null && request.auth.token.get('streetSweeper', false) == true; }
match /sweeper-check-ins/{allPaths=**} { allow read: if isSweeperStaff(); allow write: if false; }
```
This is claim-only, like the existing Storage rules. Update the header comment.

### Portal

**Routes** (`src/app/(sweepers)/`):
- `street-sweepers.tsx` → `street-sweepers/index.tsx`, the map screen.
- `street-sweepers/cleaners.tsx` → `CleanersScreen`.
- `street-sweepers/areas.tsx` → `DistrictsRoutesScreen`.
- Each route file only imports its screen.
- The existing `Stack.Protected` guard on `(sweepers)` covers all three.

**Service** (`src/services/sweepers.ts`, rewritten):
```ts
export type LatLng = readonly [lat: number, lng: number];
export type IsoWeekday = 1|2|3|4|5|6|7;
export type District = { id: string; name: string; outline: readonly LatLng[]; landmarks: readonly Landmark[] };
export type LastCheckIn = { checkInId: string; assignmentId: string; cleanerId: string; occurrenceDate: string; occurrenceEnd: string; at: string };
export type SweeperRoute = { id: string; districtId: string; number: number; label: string; street: string; polygon: readonly LatLng[]; lastCheckIn: LastCheckIn | null };
export type Cleaner = { id: string; fullName: string; status: 'active'|'inactive'; deactivatedAt: string | null };
export type Assignment = { id: string; cleanerId: string; routeId: string; districtId: string; daysOfWeek: readonly IsoWeekday[]; startMinute: number; endMinute: number; startDate: string; endDate: string | null; status: 'active'|'ended' };
export type SweepersErrorCode = 'not-found'|'invalid-input'|'already-exists'|'conflict'|'cleaner-inactive'|'not-allowed'|'network'|'unknown';
export class SweepersError extends Error { code; fieldErrors?: Partial<Record<string,string>>; }
export interface SweeperService {
  listDistricts(): Promise<District[]>;                 // sorted by name
  listRoutes(districtId: string): Promise<SweeperRoute[]>; // sorted by number
  listCleaners(): Promise<Cleaner[]>;                   // sorted by id
  listActiveAssignments(): Promise<Assignment[]>;
  createCleaner(input: { fullName: string }): Promise<Cleaner>;
  updateCleaner(id: string, input: { fullName: string }): Promise<Cleaner>;
  setCleanerActive(id: string, active: boolean): Promise<{ cleaner: Cleaner; endedAssignmentIds: string[] }>;
  saveDistrict(input: { id?: string; name: string; outline: readonly LatLng[] }): Promise<District>;
  saveRoute(input: { id?: string; districtId: string; number: number; label: string; street: string; polygon: readonly LatLng[] }): Promise<SweeperRoute>;
  createAssignment(input: Omit<Assignment, 'id'|'districtId'|'status'>): Promise<Assignment>;
  endAssignment(id: string): Promise<Assignment>;
}
```
- `sweepers.firebase.ts`: `createFirebaseSweeperService({ backend })`, the mapping and errors.
- `firebase/sweeper-backend.ts`: Firestore reads, doc mappers (`routeFromDoc`, …), and `call`.
- `firebase/dto.ts`: add the eight callables to `CallableContract`.
- `instances.ts`: `sweeperService = createFirebaseSweeperService({ backend: firebaseSweeperBackend })`.

**Hooks** (`src/hooks/use-sweepers.ts`, rewritten):
- Keys: `['sweepers','districts']`, `['sweepers','routes',districtId]`, `['sweepers','cleaners']` and `['sweepers','assignments','active']`.
- Every query is `enabled` only with `hasRole(roles,'streetSweeper')`.
- `useRoutesQuery` uses `refetchInterval: 60_000`.
- Mutations invalidate `['sweepers']`.
- `src/hooks/use-now.ts`: `useNow(intervalMs)` returns a `Date` that ticks.

**Pure utils (portal)**:
- `utils/sweeper-schedule.ts`:
  - `manilaParts(date)`, `manilaToday(now)`, `occurrenceOn(assignment, date)`, `currentOccurrence(assignment, now)`, `assignmentsConflict(a, b)`
  - `routeStatus(route, activeAssignments, now) → { kind, occurrence?, checkedInAt? }`
  - `formatDays([1..5]) → 'Mon–Fri'`, `formatMinute(240) → '4:00 AM'`, `formatShift(240, 480) → '4:00–8:00 AM'`, `formatManilaTime(iso) → '4:12 AM'`
- `utils/route-color.ts`: `routeColor(number)`, `routeStatusStyle(kind, scheme)`.
- `utils/geo.ts` (extend): `polygonAreaM2`, `isSimplePolygon`, `polygonCentroid`, `CEBU_BOUNDS`.
- `utils/polygon-draft.ts`: reducer `{ points, history }` with `add`, `move`, `remove`, `undo`, `clear`, `load`; `validatePolygonDraft(points, kind)` → error text or null (same rules as the server).
- `utils/sweeper-forms.ts`: cleaner name validation, route form validation, and assignment form validation (days, times, dates) with the server's messages.
- `utils/sweeper-search.ts`: `filterRoutes(routes, cleanersByRoute, query)` matches the route number exactly, the label, or an assigned cleaner's name (accent- and case-insensitive, all tokens). `filterCleaners(cleaners, query)` matches the ID or the name.

**Screens**:
- **`StreetSweepersScreen`** (updated, `src/screens/sweepers/StreetSweepers/`):
  - **Header:** h1 `${district.name} Cleaners — Route Assignment`. A `SelectField` "District" bound to `?district=` (`useLocalSearchParams` / `router.setParams`); the default is `district-2` if it exists, else the first by name.
  - **Chips:** "N Active Cleaners" (assigned in this district and active), "M of R routes checked in".
  - **Roster:** `RouteRoster`, rows sorted by route number: number, label, assigned cleaner name(s) or "Unassigned", and the status text (D3). The colour dot is decorative; a gray dot is shown for gray states.
  - **Map:** `RouteMapCard` → `RouteMap` draws the polygons (see Map design).
  - **Selected route:** `SelectedRouteCard` shows "Route #N • label", the street, a status `Badge` + text, and the list of active assignments (cleaner name + ID, "Mon–Fri · 4:00–8:00 AM", "From 2026-12-07" / "until …", **End** with confirm). It has **Assign cleaner** (opens `AssignmentDialog`) and keeps the disabled v1 buttons.
  - A "Refresh status" button.
  - **Empty states:** no districts → "No districts yet." + link "Add one in Districts & Routes"; a district with no routes → "No routes in this district yet."
  - **Error:** `Banner` with Retry.
  - **Caption:** "Route colours appear only while a shift has a verified check-in. Gray routes are unassigned, off shift, or awaiting check-in."
- **`AssignmentDialog`**:
  - **Cleaner:** a `SelectField` of active cleaners only, as `ID — NAME`.
  - **Days:** 7 `Checkbox`es (Mon…Sun) with the presets "Mon–Fri" and "Every day".
  - **Times:** Start and End `SelectField`s in 15-min steps (00:00 … 23:45; End also offers 24:00). Labels are 12-hour ("4:00 AM").
  - **Dates:** Start date (`DateField`, default Manila today) and optional End date.
  - The note "Times are Philippine time (Asia/Manila)".
  - **Inline errors.** Conflict messages:
    - "This route already has an assignment at that time."
    - "This cleaner already has an assignment at that time."
    - "This cleaner is inactive."
- **`CleanersScreen`** (new, `src/screens/sweepers/Cleaners/`):
  - h1 "Cleaners", `DocumentTitle` "Cleaners".
  - **Add cleaner** (primary).
  - `SearchField` "Filter cleaners" (ID or name).
  - `SegmentedControl` "Status": Active (default) / Inactive / All.
  - **Rows:** ID (mono), name, status `Badge` (success "Active" / neutral "Inactive"), and the assignment summary ("Route 3 · District 2 · Mon–Fri 4:00–8:00 AM", "+1 more", or "No assignment"). Actions: **Edit**, then **Deactivate** or **Reactivate**.
  - **Form:** `CleanerFormDialog` (Full name, hint "LAST, FIRST MIDDLE").
  - **Deactivate confirm:** "Deactivate <NAME>? Their N active assignment(s) will end now and those routes will show as unassigned. The record is kept and can be reactivated."
  - Success `Banner`s.
  - **No delete control anywhere.**
- **`DistrictsRoutesScreen`** (new, `src/screens/sweepers/DistrictsRoutes/`):
  - h1 "Districts & Routes".
  - A District `SelectField` with **New district** and **Edit district** (name + outline).
  - A route list for the district (number, label, street, **Edit**) and **New route**.
  - The editor panel: `PolygonEditor` (map) + form fields (route: Number, Label, Street; district: Name) + `VertexList` + **Save** / **Cancel**.
  - Leaving with unsaved changes asks for confirmation (in-app `Dialog` on Cancel).
  - Server `fieldErrors` show inline.
- **`PolygonEditor`** (new, `src/screens/sweepers/DistrictsRoutes/PolygonEditor/`):
  - Built like `RouteMap`: `PolygonEditor.tsx` (native fallback "Drawing shapes is available in the web portal."), `PolygonEditor.web.tsx` (mount check, lazy load, loading and error + Retry), `load-polygon-editor.ts` (`() => import('./LeafletPolygonEditor.web')`), `LeafletPolygonEditor.web.tsx`.
  - Behaviour (`LeafletPolygonEditor.web.tsx`):
    - OSM tiles and attribution, with the same constants as `map-style.ts`.
    - Context layers: the district outline and the other routes as non-interactive faint polygons.
    - `useMapEvents({ click })` dispatches `add`.
    - Vertices are `Marker`s with `divIcon` (numbered, 16 px, `draggable`, keyboard-focusable, `title` "Point N"); `dragend` dispatches `move`.
    - The draft is a `Polygon` (≥ 3 points) or a `Polyline` (2 points).
    - `doubleClickZoom` is disabled while editing.
    - A centre crosshair overlay with the button "Add point at map centre".
    - Zoom buttons as on the map screen; dark-mode tile filter; `isolation: isolate`.
  - `VertexList` (RN, not Leaflet): rows "Point N — lat, lng" with **Remove**; **Undo**, **Clear**; a `TextField` "Add point (lat, lng)" + **Add**; a live validation message (`validatePolygonDraft`).

**Map design changes** (`LeafletRouteMap.web.tsx`):
- Draw each route as a `Polygon` instead of a polyline:
  - `checked-in`: fill `routeColor(n)` at opacity 0.35, solid stroke `routeColor(n)` weight 3 over the casing.
  - Gray states: fill `MapTokens.routeIdle` at opacity 0.15, dashed stroke (`MapTokens.idleDash`) weight 2.
  - Selected: stroke weight +2, brought to front, focus kept (`bring-to-front.ts`).
- Keep the tooltip and keyboard selection, with the accessible name `Route N — label — <status text>`.
- Keep the permanent label for the selected route ("Route N · <status text>") at `polygonCentroid`. If the centroid falls outside the polygon, use the first vertex.
- Fit to the selected route's polygon bounds.
- The district outline, landmarks, attribution, zoom controls, dark filter and resize handling stay unchanged.
- `RouteMapProps` becomes `{ district, routes: { route, status, color }[], selectedRouteId, onSelect(id), height, scheme }`.

**Shell**:
- `SidebarNav` Sweeper Workflows: the three items + QR Field Verification (coming soon).
- `TopBar` is unchanged: the disabled v1 buttons stay. The "Print District 2 IDs" label may stay (U9).

### Backend modules (`citypass-backend/functions/src/sweepers/`)
- `geo.ts`: `pointInPolygon`, `isSimplePolygon`, `polygonAreaM2`, `inBounds`, `CEBU_BOUNDS`.
- `schedule.ts`:
  - `MANILA_OFFSET_MINUTES`, `manilaToday`, `currentOccurrence(assignment, now, earlyMinutes)`, `assignmentsConflict`.
  - `decideCheckIn(polygon, assignments, point, now)`. When an early window overlaps another occurrence, the in-progress occurrence wins. Conflict rules mean there is only one per route anyway.
- `input.ts`: `parseCleanerInput`, `parseDistrictInput`, `parseRouteInput`, `parseAssignmentInput`, `parseCheckInInput`, plus messages.
- `store.ts`: DTO mappers, collection names, `formatCleanerId` / `counterDocId('sweeper', year)`.
- One callable file each: `create-cleaner.ts`, `update-cleaner.ts`, `set-cleaner-active.ts`, `save-district.ts`, `save-route.ts`, `create-assignment.ts`, `end-assignment.ts`, `submit-route-check-in.ts`.
- `lib/jpeg.ts`: `decodeJpegBase64(data, maxBytes)`.
- `lib/config.ts`:
  - `COLLECTIONS` gets `sweeperCleaners`, `sweeperDistricts`, `sweeperRoutes`, `sweeperAssignments`, `sweeperCheckIns`.
  - New constants: `SWEEPER_CHECK_IN_PREFIX = 'sweeper-check-ins'`, `CHECK_IN_PHOTO_MAX_BYTES = 2 MB`, `CHECK_IN_EARLY_MINUTES = 15`, `MAX_CHECK_IN_ACCURACY_M = 50`, and `checkInPhotoPath(routeId, checkInId)`.
- Export all eight callables from `index.ts`.

### Scripts (`citypass-backend/functions/scripts/`, dev-only, not deployed: `scripts` is in `firebase.json` ignore)
- **`lib/local-emulators.ts`:** `assertLocalEmulators(env, required: ('firestore'|'auth'|'storage')[])`.
  - It throws unless each required `*_EMULATOR_HOST` is set and its host part is exactly `127.0.0.1`. `localhost`, `0.0.0.0`, other IPs and unset values are refused.
  - It is called before any Admin SDK initialisation.
  - The `--functions` host for the dev check-in has the same check.
- **`lib/corridor.ts`:** `simplifyPath(path, toleranceM)` (Douglas–Peucker) and `corridorPolygon(path, halfWidthM = 20)`.
  - Project to local metres, offset left and right with mitred joins (miter length clamped to 2 × half-width), and add square end caps.
  - Retry with a simplification tolerance of 8 → 15 → 25 m until `isSimplePolygon` holds and the polygon has ≤ 100 vertices. Throw if neither holds.
  - `interiorPoint(polygon)`: the centroid if it is inside, else the first inside point of a deterministic 20 × 20 bbox grid.
- **`data/district-2-routes.json`:** `{ outline, landmarks, routes: [{ number, label, street, path }] }`.
  - Converted once from the portal's generated TS file (a one-off conversion; record the exact command in implementation-notes).
  - The labels and streets are the v1 area labels and streets. **No names.**
- **`seed-sweepers-emulator.ts`** (`npm run seed:sweepers`):
  - Run `assertLocalEmulators(['firestore'])` first.
  - Refuse if `sweeperDistricts/district-2` exists, unless `--force` (which overwrites only the seed doc IDs).
  - Writes:
    - `district-2` (outline + 5 landmarks)
    - `d2-r01`…`d2-r16` (`corridorPolygon` of each path; `lastCheckIn: null`)
    - 16 fictional cleaners `SAMPLE, ALPHA` … `SAMPLE, PAPA` (NATO alphabet), `CEB-SWP-<ManilaYear>-0001…0016`, with **0016 inactive**
    - `counters/sweeper-<year>.last = 16`
    - assignments:
      - route 1: every day 00:00–24:00 (always in shift, for QA)
      - routes 2–12: Mon–Fri 04:00–08:00
      - routes 13–14: Sat–Sun 13:00–16:00
      - routes 15–16: unassigned
    - all assignments start on Manila today
  - Prints a summary with no personal data.
- **`dev-check-in.ts`** (`npm run dev:check-in -- --route d2-r01 --where inside|outside [--accuracy 10] [--functions 127.0.0.1:5001]`):
  - Run `assertLocalEmulators(['firestore','auth','storage'])`.
  - Ensure the emulator user `dev-sweeper-inspector` (streetSweeper claim + active officers doc with `roles: ['streetSweeper']`).
  - Sign in with an emulator custom token (client SDK; `connectAuthEmulator` / `connectFunctionsEmulator` at 127.0.0.1).
  - `inside` = `interiorPoint(polygon)`; `outside` = a point 500 m north of the polygon's bbox.
  - Send a small synthetic JPEG (a committed base64 constant), print the response or the error code and reason.
- **`build-sweeper-routes.mjs`:** moved from the portal (D13). Only `OUT_FILE` and the renderer change, to write `data/district-2-routes.json`. Not run in this pass.

## Affected areas
- **Screens:**
  - `StreetSweepersScreen` (rewritten to use Firestore data, the district selector, polygons, status and assignments)
  - new `CleanersScreen` and `DistrictsRoutesScreen`
- **Components:**
  - **Changed:** `RouteRoster` (renamed from `SweeperRoster`), `SelectedRouteCard` (from `SelectedSweeperCard`), `RouteMapCard`, `RouteMap` + `LeafletRouteMap.web.tsx` (polygons + status), `map-style.ts`.
  - **New:** `AssignmentDialog`, `CleanerFormDialog`, `CleanerRow`, `PolygonEditor` (+ web/lazy files), `VertexList`, `DistrictForm` / `RouteForm`.
  - No `@packages/ui` API change is expected. If `Icon` lacks `edit` / `undo` / `my-location` / `person-off`, add them to `packages/ui/src/Icon/icons.ts`.
- **Hooks / services / types:**
  - `services/sweepers.ts` (rewritten), new `sweepers.firebase.ts` + `firebase/sweeper-backend.ts`, `firebase/dto.ts` (+8 callables), `instances.ts`, `index.ts`
  - `hooks/use-sweepers.ts` (rewritten), new `hooks/use-now.ts`
  - utils `sweeper-schedule.ts`, `route-color.ts`, `polygon-draft.ts`, `sweeper-forms.ts`, `sweeper-search.ts` (rewritten), `geo.ts` (extended)
  - `constants/theme.ts` (retuned `SweeperRouteColors`, `MapTokens.routeIdle`, `MapTokens.idleDash`)
  - Jest: `jest/fakes/sweepers.ts` (rewritten in-memory service), new `jest/fixtures/sweepers.ts` (synthetic: district `district-2` "District 2", 3 square routes, 3 fictional cleaners), `jest/app-routes.tsx`
  - Deleted: `sweepers.seed.ts`, `seed/district-2.ts`, `seed/district-2-routes.generated.ts`, `__tests__/sweepers-seed.test.ts`, `__tests__/district-2-routes.test.ts`
- **Navigation:**
  - The route file moves into the folder `street-sweepers/index.tsx`, with new `cleaners.tsx` and `areas.tsx`.
  - `SidebarNav` items. Guards and landing are unchanged.
- **APIs:**
  - The eight new callables.
  - `firestore.rules` and `storage.rules` (new matches).
  - Possibly `firestore.indexes.json`.
  - No change to existing callables.

## Dependencies and risks
- **Packages:** none new in either project. Portal: `leaflet` 1.9 / `react-leaflet` 5 are already installed. Backend: `firebase-admin`, `firebase-functions` and the dev `firebase` / `@firebase/rules-unit-testing` / `tsx` are already present.
- **Native / dev build needed:** no. Drawing is web-only, with a native fallback text.
- **Expo docs to check before coding** (versioned SDK 58, per `AGENTS.md`). This planner had no web access, so the developer must read these and record any difference in `implementation-notes.md`:
  - `https://docs.expo.dev/versions/v58.0.0/`: the router pages for **dynamic routes and folder `index` routes** (moving `street-sweepers.tsx` to `street-sweepers/index.tsx`)
  - `useLocalSearchParams` and `router.setParams` (the district query param): https://docs.expo.dev/router/reference/url-parameters/ and https://docs.expo.dev/router/reference/hooks/
  - `Stack.Protected`: https://docs.expo.dev/router/advanced/protected/
  - platform-specific modules (`.web.tsx`): https://docs.expo.dev/router/advanced/platform-specific-modules/
  - async routes on web
  - the typed-routes regeneration (`experiments.typedRoutes`)
  - start at https://docs.expo.dev/llms.txt
  - **Non-Expo:** react-leaflet 5 `useMapEvents`, `Marker draggable` + `eventHandlers.dragend`; Leaflet 1.9 `doubleClickZoom.disable()`, `divIcon`, `Polygon`; Firebase JS SDK v13 Firestore `where`; Admin SDK transactions with queries; Firestore "nested arrays are not supported"; and callable request size limits.
- **Risks:**
  - **Nested arrays in Firestore.** Polygons must be arrays of maps. The doc mappers convert them, and the tests cover the round trip.
  - **Time zone bugs.** All schedule math is pure, uses the fixed +08:00 offset, and is unit tested in both projects with UTC instants either side of Manila midnight, and with the Jest/Node `TZ` set to something else (`TZ=America/New_York` in one test via fixed instants; never `new Date().getDay()`).
  - **GPS spoofing / fake photos.** The server cannot prove that a location is real. Mitigations: an accuracy cap, the server clock, the photo kept for audit, and the caller uid recorded. Mock-location detection belongs to the future app. This is documented, not solved.
  - **Concurrent edits.** Number uniqueness, name uniqueness, conflicts and the ID counter all run in transactions. The emulator tests cover two parallel `createSweeperAssignment` calls: exactly one succeeds.
  - **Self-intersecting drawn polygons.** These are rejected on the client (live message) and on the server (`isSimplePolygon`, O(n²) with n ≤ 200).
  - **Seed corridors may overlap at junctions** (routes 1→2→14→4 chain along Osmeña Blvd). This is acceptable: a check-in names its route.
  - **Polling cost.** One routes query per 60 s per open map tab (≤ 100 docs). Rules `get()` on the officers doc adds reads. Fine at city scale.
  - **Bundle / Jest.** Leaflet stays only in the lazily imported `LeafletRouteMap.web.tsx` and `LeafletPolygonEditor.web.tsx`. Both loaders are mocked in web-router tests. The native project resolves the fallbacks.
  - **React Compiler with react-leaflet draggable markers** (stale handlers). Use `'use no memo'` in `LeafletPolygonEditor.web.tsx` if needed, and note it.
  - **Emulators use the real project ID** (`citypass-29c3b`). Scripts must refuse non-`127.0.0.1` hosts (AC-31). Nothing is deployed, and the developer must not run `firebase deploy`.
  - **Privacy.** Moving names out of the bundle is an improvement. The new data is role-gated. Check-in GPS and photos are server-only or claim-gated. Retention is undecided (Q6).
  - **Offline.** Portal mutations fail with a `network` error and a Retry banner, and nothing is applied optimistically. The mobile contract's idempotent `clientRequestId` lets the future app retry safely.

## Implementation steps
1. **Docs + backend constants and pure modules.**
   - Read the docs listed above and start `implementation-notes.md`.
   - Add `COLLECTIONS` and constants to `lib/config.ts`.
   - Add `lib/jpeg.ts`.
   - Add `src/sweepers/geo.ts`, `schedule.ts`, `input.ts` and `store.ts`.
   - Unit tests: `test/unit/sweepers-geo.test.ts`, `sweepers-schedule.test.ts`, `sweepers-input.test.ts`, `jpeg.test.ts`.
2. **Cleaner callables** (`create-cleaner`, `update-cleaner`, `set-cleaner-active`, with D6 inside the transaction). Export them from `index.ts`.
3. **District and route callables** (`save-district`, `save-route`).
4. **Assignment callables** (`create-assignment` with the conflict checks in the transaction, `end-assignment`).
5. **Check-in callable** (`submit-route-check-in`: idempotency, the photo flow, `decideCheckIn` twice, `lastCheckIn`).
6. **Rules.**
   - `firestore.rules` and `storage.rules`.
   - Extend `test/emulator/rules.test.ts`.
   - Add `test/emulator/sweepers.test.ts` for the callables: auth matrix, validation, D6, conflicts, concurrency, check-in reasons, idempotency, photo object, `lastCheckIn`.
7. **Scripts.**
   - `scripts/lib/local-emulators.ts`, `scripts/lib/corridor.ts`, `data/district-2-routes.json` (one-off conversion), `seed-sweepers-emulator.ts`, `dev-check-in.ts`.
   - Move `build-sweeper-routes.mjs`.
   - `package.json` scripts `seed:sweepers` and `dev:check-in`.
   - Unit tests `test/unit/local-emulators.test.ts` and `corridor.test.ts`, the latter over all 16 seed paths.
   - Update the `citypass-backend/README.md` section.
   - Run `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator`.
8. **Portal service layer.**
   - Rewrite `sweepers.ts`. Add `firebase/sweeper-backend.ts`, `sweepers.firebase.ts` and the `dto.ts` contract.
   - Update `instances.ts` and `index.ts`.
   - Delete the seed files and their tests.
   - Add `jest/fixtures/sweepers.ts` and rewrite `jest/fakes/sweepers.ts` (in-memory, enforcing D6/D7 and the `fieldErrors` shape, with `__setFailure` / `__reset` / `__calls`).
   - Add `__tests__/sweepers.firebase.test.ts` (doc mapping incl. polygons, error mapping).
9. **Portal pure utils + theme.**
   - `sweeper-schedule.ts`, `route-color.ts`, `polygon-draft.ts`, `sweeper-forms.ts`, `sweeper-search.ts`, the `geo.ts` additions.
   - The `theme.ts` palette retune + `routeIdle` / `idleDash`.
   - Unit tests for each.
10. **Hooks.** Rewrite `use-sweepers.ts` and add `use-now.ts`.
11. **Routing + shell.**
    - Move the route file into the folder, then add `cleaners.tsx` and `areas.tsx`.
    - `jest/app-routes.tsx`.
    - `SidebarNav` items.
    - Update the intentionally changed tests (`street-sweepers-routing.test.tsx`: "District 2 Route Map" → "Route Map", plus the new items). Each update asserts the new behaviour.
12. **Cleaners screen**, with component tests.
13. **Map screen update.**
    - `RouteRoster`, `SelectedRouteCard`, `AssignmentDialog`, the district selector, the `RouteMapProps` change, the polygons and status in `LeafletRouteMap.web.tsx`, and `map-style.ts`.
    - Update the component, map-style and web-router tests.
14. **Districts & Routes screen**, with the `PolygonEditor` (native fallback, web shell, lazy loader, Leaflet editor) and `VertexList`. Component tests plus a web-router test with the loader mocked.
15. **Verification.**
    - Portal: `npx jest`, `npx tsc --noEmit` (after regenerating typed routes with `npx expo export -p web` or `npx expo start --web`), `npx expo lint`, `npx expo export -p web` (inspect the chunks).
    - Backend: `npm run build`, `npm run lint`, `npm test`, `npm run test:emulator`.
    - Web smoke test against the local emulators: seed, then the dev check-in inside/outside, at 1440 / 375 px, light and dark.
    - `git status`: changes only in the expected files. Nothing is deployed.

## Acceptance criteria
Tags:
- **[bu]** backend unit (`npm test`)
- **[be]** backend emulator suite (`npm run test:emulator`, callables)
- **[rules]** rules tests in the emulator suite
- **[pu]** portal unit
- **[pc]** portal component (native Jest project)
- **[wr]** portal web-router test
- **[web]** UI check by ui-qa-engineer in the browser against the local emulators
- **[code]** static check
- **[cmd]** command run

### A. Access and rules
- **AC-1 Callable auth matrix [be].**
  - Callers: anonymous; `officer` only; `inspector` only; `ccto` only; `admin + officer + inspector`; a streetSweeper whose officers doc is `active: false`; a streetSweeper whose doc `roles` lack `streetSweeper`.
  - When any of them calls any of the eight new callables (with valid input), then the result is `unauthenticated` (anonymous) or `permission-denied` (everyone else).
  - An active `streetSweeper` user, an `admin + streetSweeper` user and an expanded Super Admin succeed on `createCleaner`.
- **AC-2 Firestore rules [rules].**
  - Active streetSweeper, `adminSweeper` and `superAdmin` contexts can `get` and `list` `sweeperDistricts`, `sweeperRoutes`, `sweeperCleaners` and `sweeperAssignments`.
  - Anonymous, officer-only, inspector-only, ccto-only, admin-only, `adminOfficer`, only-`superAdmin` (unexpanded), inactive-doc and `demoted` (doc roles without streetSweeper) contexts are denied.
  - Every context, including Super Admin, is denied `create`, `update` and `delete` on all five sweeper collections, and denied `get` / `list` on `sweeperCheckIns`.
  - Every existing rules assertion still passes.
- **AC-3 Storage rules [rules].**
  - `sweeper-check-ins/r1/c1.jpg`: read succeeds for a `streetSweeper` claim and fails for anonymous, officer, inspector and admin-only.
  - Writes and deletes fail for every context, including Super Admin.
  - Existing `vendor-photos` / `scan-reports` assertions are unchanged.
- **AC-4 Portal guard [pc].** For officer-only, adminVendor and ccto-only sessions, `/street-sweepers`, `/street-sweepers/cleaners` and `/street-sweepers/areas` redirect to `/home`, and the fake sweeper service's call count stays 0. For `streetSweeper`, `adminSweeper` and `superAdmin` sessions, all three open.
- **AC-5 Sidebar [pc + web].**
  - With `streetSweeper`, "Sweeper Workflows" lists "Route Map", "Cleaners", "Districts & Routes" and "QR Field Verification, coming soon" (disabled).
  - Each enabled item navigates to its path and is `aria-current="page"` only on its exact path.
  - At 375 px the nav sheet shows the same items and closes when one is chosen.

### B. Cleaners
- **AC-6 Create [bu + be + pc].**
  - `parseCleanerInput` rejects:
    - a blank name ("Enter the cleaner's full name")
    - a name of < 2 or > 80 characters
    - digits or other characters outside NAME_CHARS
    - unknown keys
  - It collapses whitespace.
  - `createCleaner({ fullName: 'SAMPLE, ALPHA' })` returns `{ id: 'CEB-SWP-<ManilaYear>-0001', status: 'active' }`, and a second call gets `…-0002`.
  - A second active cleaner with the same name (any case or spacing) fails `already-exists` with `fieldErrors.fullName`.
  - In the portal, **Add cleaner** → enter the name → **Save** adds the row with its ID and an "Active" badge, and shows a success banner.
  - A server `fieldErrors.fullName` shows under the field, and the typed value is kept.
- **AC-7 Edit [be + pc].**
  - `updateCleaner` changes `fullName` / `fullNameKey` / `updatedAt` and never changes `id` or `status`.
  - An unknown ID fails `not-found`.
  - In the portal, **Edit** pre-fills the name, and **Save** updates the row.
- **AC-8 Deactivate ends assignments (D6) [be + pc].**
  - Given cleaner C with two active assignments and one already ended, `setCleanerActive({ cleanerId: C, active: false })` returns `endedAssignmentIds` with exactly the two active IDs.
  - Those assignments become `status: 'ended'`, `endedReason: 'cleaner-deactivated'`, with `endedAt` set.
  - C has `status: 'inactive'` and `deactivatedAt` / `deactivatedBy` set.
  - The writes are atomic: they are one transaction.
  - Calling it again returns `endedAssignmentIds: []`.
  - `setCleanerActive(active: true)` sets `status: 'active'` and `deactivatedAt: null`, and leaves the ended assignments ended.
  - Portal: the confirm dialog shows the count ("2 active assignments will end"). After confirming, the row shows "Inactive" and "No assignment", and the row is hidden under the default "Active" filter but visible under "Inactive" and "All".
- **AC-9 No delete [code + rules].**
  - No callable, service method or UI control deletes a cleaner, district, route or assignment. `grep -rniE "delete(Cleaner|District|Route|Assignment)|\.delete\(\)"` over the new portal and backend sweeper code finds only the best-effort photo-object cleanup in `submit-route-check-in.ts`.
  - Client deletes are denied (AC-2).
- **AC-10 Inactive cleaners cannot be assigned [be + pc].**
  - `createSweeperAssignment` for an inactive cleaner fails `failed-precondition`, `reason: 'cleaner-inactive'`.
  - The portal's AssignmentDialog cleaner list contains only active cleaners.
- **AC-11 Cleaners list UI [pc + web].**
  - The search "alpha" or "0001" leaves only matching rows. Name matching ignores accents and case.
  - The Status segmented control filters as described.
  - Each row shows its ID, name, status badge and assignment summary text (for example "Route 2 · District 2 · Mon–Fri 4:00–8:00 AM").
  - Row actions have accessible names that include the cleaner's name ("Edit SAMPLE, ALPHA", "Deactivate SAMPLE, ALPHA") and are ≥ 44×44 px.

### C. Districts and routes
- **AC-12 Polygon validation [bu + pu].** On both server and client:
  - `isSimplePolygon` is false for a bow-tie and true for a square and a concave L-shape.
  - `validatePolygonDraft` / `parseRouteInput` reject:
    - < 3 points
    - > 100 points for a route or > 200 for a district
    - a non-finite number
    - a point outside `CEBU_BOUNDS`
    - a self-intersecting shape
    - an area below the minimum or above the maximum
  - The error message is the same in both projects.
- **AC-13 Save district / route [be].**
  - `saveSweeperDistrict` without an ID creates a district with an auto ID. With an ID it updates the name and outline.
  - A duplicate name (case-insensitive) fails `already-exists`.
  - `saveSweeperRoute` stores `polygon` as `{lat,lng}` maps (verified by reading the doc with the Admin SDK) and returns the DTO.
  - A duplicate `number` in the same district fails `already-exists` (`fieldErrors.number`). The same number in another district succeeds.
  - Changing `districtId` of an existing route fails `invalid-argument`.
  - Updating a route keeps `lastCheckIn`.
- **AC-14 Draw a route [pc + web].**
  - On `/street-sweepers/areas` with District 2 selected, **New route**, then clicking 4 points on the map shows numbered vertex markers and a polygon preview. The vertex list shows "Point 1 … Point 4" with coordinates.
  - Dragging point 2 updates its coordinates in the list.
  - **Undo** removes the last point, **Remove** removes that point, and **Clear** empties the draft.
  - "Add point at map centre" and the "Add point (lat, lng)" field both add points without a mouse.
  - Drawing a bow-tie shows "The shape must not cross itself." and disables **Save**.
  - Filling Number 17, Label "Test Route" and saving adds the route to the list. The new route then appears on the `/street-sweepers` map as gray, with the status "Unassigned".
- **AC-15 Edit shapes [web].** **Edit** on route 3 loads its polygon into the editor. Moving a vertex and saving changes the shape on the map screen after it reloads or refetches. Editing the District 2 outline works the same way.
- **AC-16 Editor reducer [pu].** `polygonDraftReducer` handles `add`, `move`, `remove`, `undo` (restores the previous points, including after `move` and `remove`), `clear` (undoable) and `load`, and never mutates its input.
- **AC-17 Editor lazy load [wr + code].**
  - With `load-polygon-editor` mocked as pending, the area shows "Loading map…". When the mock rejects, the area shows an alert "The map could not be loaded. Check your connection and try again." with Retry.
  - The native project renders "Drawing shapes is available in the web portal."
  - `leaflet` / `react-leaflet` imports appear only in `LeafletRouteMap.web.tsx` and `LeafletPolygonEditor.web.tsx`.

### D. Assignments
- **AC-18 Assignment input [bu + pu].** `parseAssignmentInput` / the form validation reject:
  - empty `daysOfWeek`, a day outside 1–7, or duplicate days
  - `startMinute ≥ endMinute`
  - `startMinute` outside 0–1439 or `endMinute` outside 1–1440
  - a malformed or impossible date
  - `startDate` before Manila today
  - `endDate < startDate`

  They accept Mon–Fri 240–480 starting today, and every day 0–1440.
- **AC-19 Conflicts [bu + be].**
  - `assignmentsConflict` is true for Mon–Fri 4–8 vs Wed 7–9 (same dates), and false for:
    - Mon–Fri 4–8 vs Sat 4–8
    - 4–8 vs 8–12 (half-open)
    - a range ending 2026-12-10 vs one starting 2026-12-11
    - an ended assignment vs any other
  - `createSweeperAssignment` returns `route-conflict` (with `conflictId`) for an overlapping slot on the same route, and `cleaner-conflict` for the same cleaner on another route at an overlapping time.
  - Two parallel non-conflicting-with-others but mutually conflicting calls: exactly one succeeds.
- **AC-20 Create and end in the portal [pc + web].**
  - On the map screen, select an unassigned route, then **Assign cleaner**. Choose an active cleaner, the "Mon–Fri" preset, Start 4:00 AM, End 8:00 AM, and save.
  - The card lists "SAMPLE, …" with "Mon–Fri · 4:00–8:00 AM".
  - The roster row shows the cleaner's name and a gray status ("Off shift" or "Awaiting check-in", depending on the time). It does **not** show the route colour (U4).
  - **End** with confirm removes the assignment from the card. The route shows "Unassigned" when it was the last one.
  - The conflict reasons show their messages inline.
- **AC-21 Ending [be].**
  - `endSweeperAssignment` sets `status: 'ended'`, `endedReason: 'ended-by-staff'`, `endedAt` and `endedBy`.
  - A second call fails `failed-precondition` `already-ended`.
  - An unknown ID fails `not-found`.

### E. Shift occurrence and colour
- **AC-22 Manila time [bu + pu].** For a Mon–Fri 04:00–08:00 assignment starting 2026-12-07 (a Monday):
  - `currentOccurrence(a, 2026-12-06T20:00Z)` (Mon 04:00 Manila) is the occurrence `2026-12-07`, from 2026-12-06T20:00Z to 2026-12-07T00:00Z.
  - At 2026-12-07T00:00Z (08:00 Manila) the result is null (end-exclusive).
  - At 2026-12-06T19:45Z the result is null for status, but valid for check-in (15-min early window).
  - At 2026-12-11T20:00Z (Sat 04:00 Manila) the result is null.
  - At 2026-12-06T15:59Z (Sun 23:59 Manila) the result is null.
  - An all-day 0–1440 assignment is current at 2026-12-07T15:59:59Z (Mon 23:59:59 Manila).
  - The results do not depend on the process's local time zone. The portal tests run with fixed instants, and `getDay()` / `getHours()` are never used: grep shows only UTC getters in `sweeper-schedule.ts` and `schedule.ts`.
- **AC-23 Route status [pu].** `routeStatus` returns:
  - `unassigned` with no active assignments, or when every assignment is ended or has `endDate` before today
  - `off-shift` when assigned outside its hours
  - `awaiting-check-in` during an occurrence with `lastCheckIn: null`, or with a `lastCheckIn` for a previous date or another assignment
  - `checked-in` with a `lastCheckIn` matching the assignment and the occurrence date
  - `off-shift` again at the occurrence end, even with the same `lastCheckIn` (per-occurrence reset, U4 / Q1)
  - the next day's occurrence with yesterday's `lastCheckIn` is `awaiting-check-in`
- **AC-24 Colour and non-colour cues [pu + pc + web].**
  - `routeColor(n)` equals `SweeperRouteColors[(n−1)%16]`, so 16 routes get 16 different colours, and the colour is the same on every render and every reload.
  - Gray states use `MapTokens.routeIdle` with the dashed stroke. `checked-in` uses the route colour with a solid stroke.
  - Every roster row shows its status text ("Unassigned", "Off shift", "Awaiting check-in", "Checked in 4:12 AM").
  - Every polygon's accessible name and tooltip include the status text.
  - The selected route's label reads "Route N · <status>".
- **AC-25 Live recompute [pc].** With fake timers at Mon 07:59 Manila and route 2 `checked-in`, advancing the clock by 2 minutes (past `useNow`'s 30 s tick) turns row 2's status into "Off shift" with no refetch. The routes query is configured with `refetchInterval: 60000`.

### F. Check-in (backend)
- **AC-26 Accepted check-in [be].**
  - Setup: an all-day assignment on route R, and a valid JPEG.
  - `submitRouteCheckIn` with a point inside R's polygon and `accuracyM: 10` returns `checkInId == clientRequestId`, the `assignmentId`, the `cleanerId`, `occurrence.date ==` Manila today, `receivedAt` within 10 s of the test clock, and `duplicate: false`.
  - `sweeperCheckIns/{id}` exists with `location`, `photoPath` and `submittedBy`.
  - The Storage object `sweeper-check-ins/R/{id}.jpg` exists with `contentType image/jpeg`.
  - `sweeperRoutes/R.lastCheckIn` matches.
- **AC-27 Rejections [bu + be].** Each case fails `failed-precondition` with the given reason, and **no** check-in doc and **no** Storage object is left:
  - a point 500 m outside the polygon → `outside-route`
  - `accuracyM: 51` → `low-accuracy`
  - a route whose only assignment is on another weekday → `no-active-shift`
  - a route with no assignments → `no-active-shift`
  - PNG bytes, a bad base64 string or > 2 MB decoded → `photo-invalid`
  - An unknown `routeId` fails `not-found` (`route-not-found`).
  - `decideCheckIn` unit tests cover point-in-polygon for a concave polygon: the notch is outside.
- **AC-28 Idempotency [be].**
  - Repeating the same request with the same `clientRequestId` returns the same `checkInId` with `duplicate: true`, and writes no second doc and no second object.
  - The same `clientRequestId` from another user fails `permission-denied` with `not-owner`.
- **AC-29 Input validation [bu].** `parseCheckInInput` rejects:
  - a missing or non-UUID `clientRequestId`
  - a non-finite lat or lng, or one out of range
  - `accuracyM ≤ 0`
  - an unknown key
  - a photo `contentType` other than `image/jpeg`
  - a `capturedAt` that is not an ISO string

### G. End-to-end colouring (portal + emulator)
- **AC-30 Gray until check-in, then coloured [web].**
  1. With the emulators on `127.0.0.1` and `npm run seed:sweepers`, sign in as the Super Admin and open `/street-sweepers?district=district-2`. All 16 routes are gray. Route 1 says "Awaiting check-in", routes 15–16 say "Unassigned", and routes 2–14 say "Off shift" or "Awaiting check-in" depending on the time of day.
  2. Run `npm run dev:check-in -- --route d2-r01 --where outside`. It prints `failed-precondition outside-route`, and route 1 stays gray.
  3. Run `--where inside`. Within 60 s (or right after **Refresh status**), route 1 fills with its colour, with a solid stroke and the row text "Checked in h:mm AM/PM" (Manila time).
  4. All other routes stay gray.
  5. This holds in light and dark mode, at 1440 and 375 px.
- **AC-31 Script host guard [bu + cmd].**
  - `assertLocalEmulators` throws for an unset host, `localhost:8080`, `0.0.0.0:8080`, `10.0.0.5:8080` and `citypass-29c3b.firebaseio.com`. It passes for `127.0.0.1:8080`.
  - Running `FIRESTORE_EMULATOR_HOST=localhost:8080 npm run seed:sweepers` exits non-zero before any Admin SDK call, with a message naming the variable.
  - The same applies to `dev:check-in` with each of its hosts and with `--functions`.
- **AC-32 Seed content [bu + code].**
  - `corridorPolygon` for each of the 16 paths in `district-2-routes.json` returns a simple polygon with ≤ 100 vertices. The polygon contains ≥ 95 % of its path's vertices and the path midpoint, and `interiorPoint` lies inside it.
  - The seed's cleaner names all match `^SAMPLE, [A-Z]+$`.
  - `district-2-routes.json` has no `name` fields other than landmark names.
  - The seed writes only the documented doc IDs.

### H. Map screen (Item 3)
- **AC-33 Real data and district selection [pc + web].**
  - The title reads "District 2 Cleaners — Route Assignment" for the fixture or seed district.
  - Choosing another district in the "District" select updates the URL to `?district=<id>`, the title, the outline and the routes.
  - Reloading the URL keeps that district. An unknown `?district=` falls back to the default.
  - The chips read "N Active Cleaners" (active cleaners with an active assignment in this district) and "M of R routes checked in".
  - No data comes from bundled seed files: `grep -rn "seed/district-2\|sweepers.seed" src jest` finds nothing.
- **AC-34 Selection sync [pc + web].**
  - Selecting a roster row or a polygon (click, or Tab + Enter) selects that route. The card, the roster's selected state (with the accent bar) and the map highlight stay in sync, and the map fits the polygon.
  - Search ("7", a label word, an assigned cleaner's name) filters only the roster, and the selection survives filtering.
- **AC-35 Empty and error states [pc].**
  - Zero districts show "No districts yet." with a link to `/street-sweepers/areas`.
  - A district with zero routes shows "No routes in this district yet." and still renders the map.
  - A failing service shows the error `Banner` with Retry, and Retry after clearing the failure renders the rows.

### I. Accessibility, theme, responsive
- **AC-36 Palette contrast [pu].**
  - Every `SweeperRouteColors` value has `contrastRatio ≥ 3` against `MapTokens.casing.light` and against `MapTokens.casing.dark`.
  - `MapTokens.routeIdle` meets the same.
  - All 16 values are unique, and every pair differs by an RGB Euclidean distance of ≥ 40.
  - The `grep` for hex literals finds new ones only in `theme.ts`.
- **AC-37 Responsive and theme [web].**
  - At 1440, 1024, 375 and 320 px, in light and dark, `/street-sweepers`, `/street-sweepers/cleaners` and `/street-sweepers/areas` have no horizontal page scroll, and no clipped text or controls.
  - Dialogs fit the viewport at 320 px.
  - The account menu and nav sheet render above the maps.
- **AC-38 Accessible controls [pc + web].**
  - Every new interactive element has an accessible name and is ≥ 44×44 px (or uses `hitSlop`).
  - Day checkboxes are named "Monday" … "Sunday".
  - Vertex markers are named "Point N" and are focusable.
  - Validation and server errors are announced (`role="alert"` or a polite live region).
  - Tab order follows the visual order in all three screens.

### J. Quality gates and scope
- **AC-39 Portal gates [cmd].**
  - `npx jest` (both projects), `npx tsc --noEmit` and `npx expo lint` pass with 0 errors in this cycle.
  - `npx expo export -p web` succeeds, and Leaflet code appears only in non-entry async chunks.
  - Pre-existing tests pass, except the assertions intentionally updated in step 11, which must assert the new behaviour.
- **AC-40 Backend gates [cmd].** From `citypass-backend/functions/`, `npm run build`, `npm run lint`, `npm test` and `npm run test:emulator` pass in this cycle. Every pre-existing unit, emulator and rules test passes unchanged.
- **AC-41 Scope [code].**
  - No changes in `citypass/`. No existing callable's behaviour changes (`recordScanAction` and the vendor and account callables are untouched apart from the `index.ts` exports and `config.ts` additions).
  - No `firebase deploy` was run, and no network call to production.
  - `sweeperCheckIns` / photo data are never returned to the portal or logged with coordinates (`grep` for `logger.` in `src/sweepers/` shows no `lat`/`lng`/`location`/`data`).
- **AC-42 No regressions [web].** As the Super Admin, `/vendors`, `/accounts`, `/settings` and sign-out behave as before. A streetSweeper-only user still lands on `/street-sweepers`.

## Out of scope
- **The sweeper inspector mobile app** (camera capture, GPS, enrolment UI, offline queue, mock-location detection). It is a separate future feature that will call `submitRouteCheckIn` exactly as specified in "Mobile contract" and may read the four readable collections.
- Viewing check-in photos or check-in history in the portal (Q9). Check-in retention and TTL (Q6).
- Overnight shifts (Q7). Editing an assignment in place (end and recreate instead).
- Deleting or archiving districts and routes (Q8). Editing landmarks.
- Roster import, ID printing and QR field verification (the v1 coming-soon items stay disabled).
- Re-running the OSRM route generator.
- Any deployment.

## Expected changed files

### Backend (`citypass-backend/`)
- New:
  - `functions/src/sweepers/geo.ts`, `schedule.ts`, `input.ts`, `store.ts`
  - `functions/src/sweepers/create-cleaner.ts`, `update-cleaner.ts`, `set-cleaner-active.ts`, `save-district.ts`, `save-route.ts`, `create-assignment.ts`, `end-assignment.ts`, `submit-route-check-in.ts`
  - `functions/src/lib/jpeg.ts`
  - `functions/test/unit/sweepers-geo.test.ts`, `sweepers-schedule.test.ts`, `sweepers-input.test.ts`, `jpeg.test.ts`, `local-emulators.test.ts`, `corridor.test.ts`
  - `functions/test/emulator/sweepers.test.ts`
  - `functions/scripts/lib/local-emulators.ts`, `functions/scripts/lib/corridor.ts`, `functions/scripts/data/district-2-routes.json`, `functions/scripts/seed-sweepers-emulator.ts`, `functions/scripts/dev-check-in.ts`
  - `functions/scripts/build-sweeper-routes.mjs` (moved from the portal)
- Modified:
  - `functions/src/index.ts`, `functions/src/lib/config.ts`
  - `firestore.rules`, `storage.rules`
  - `functions/test/emulator/rules.test.ts`
  - `functions/test/emulator/helpers.ts` (only if a sweeper fixture helper is added)
  - `functions/package.json` (scripts only)
  - `functions/tsconfig.dev.json` (only if `scripts/data/*.json` needs `resolveJsonModule`)
  - `firestore.indexes.json` (only if an index is requested)
  - `README.md`

### Portal (`citypass-portal/`)
- New:
  - `src/app/(sweepers)/street-sweepers/index.tsx` (moved from `street-sweepers.tsx`), `cleaners.tsx`, `areas.tsx`
  - `src/screens/sweepers/Cleaners/` (`CleanersScreen.tsx`, `CleanerRow/`, `CleanerFormDialog/`, `styles.ts`, `index.ts`, `__tests__/CleanersScreen.test.tsx`)
  - `src/screens/sweepers/DistrictsRoutes/` (`DistrictsRoutesScreen.tsx`, `RouteForm/`, `DistrictForm/`, `VertexList/`, `PolygonEditor/` with `PolygonEditor.tsx`, `PolygonEditor.web.tsx`, `LeafletPolygonEditor.web.tsx`, `load-polygon-editor.ts`, `types.ts`, `styles.ts`, `index.ts`; `__tests__/DistrictsRoutesScreen.test.tsx`, `__tests__/polygon-editor-web.router.test.tsx`)
  - `src/screens/sweepers/StreetSweepers/RouteRoster/`, `SelectedRouteCard/` and `AssignmentDialog/` (the first two replace `SweeperRoster/` and `SelectedSweeperCard/`)
  - `src/services/sweepers.firebase.ts`, `src/services/firebase/sweeper-backend.ts`, `src/services/__tests__/sweepers.firebase.test.ts`
  - `src/hooks/use-now.ts`
  - `src/utils/sweeper-schedule.ts`, `route-color.ts`, `polygon-draft.ts`, `sweeper-forms.ts` + tests in `src/utils/__tests__/`
  - `jest/fixtures/sweepers.ts`
  - `docs/features/street-sweepers-v2/implementation-notes.md` (developer)
- Modified:
  - `src/services/sweepers.ts`, `src/services/instances.ts`, `src/services/index.ts`, `src/services/firebase/dto.ts`
  - `src/hooks/use-sweepers.ts`
  - `src/utils/geo.ts`, `src/utils/sweeper-search.ts` (+ their tests)
  - `src/constants/theme.ts`
  - `src/screens/sweepers/StreetSweepers/StreetSweepersScreen.tsx`, `styles.ts`, `RouteMapCard/*`, `RouteMap/types.ts`, `RouteMap/RouteMap.tsx`, `RouteMap/RouteMap.web.tsx`, `RouteMap/LeafletRouteMap.web.tsx`, `RouteMap/map-style.ts`, `RouteMap/route-map.css`
  - `__tests__/StreetSweepersScreen.test.tsx`, `__tests__/map-style.test.ts`, `__tests__/route-map-web.router.test.tsx`
  - `src/navigations/PortalNavigator/SidebarNav/SidebarNav.tsx`, `src/navigations/__tests__/street-sweepers-routing.test.tsx`
  - `jest/fakes/sweepers.ts`, `jest/fakes/index.ts`, `jest/app-routes.tsx`
  - `packages/ui/src/Icon/icons.ts` (only if icons are missing)
- Deleted:
  - `src/app/(sweepers)/street-sweepers.tsx` (moved)
  - `src/services/sweepers.seed.ts`, `src/services/seed/district-2.ts`, `src/services/seed/district-2-routes.generated.ts`
  - `src/services/__tests__/sweepers-seed.test.ts`, `src/services/__tests__/district-2-routes.test.ts`
  - `scripts/build-sweeper-routes.mjs` (moved to the backend)
  - `src/screens/sweepers/StreetSweepers/SweeperRoster/`, `SelectedSweeperCard/` (replaced)

### Not changed (scope guard)
- `citypass/` (the Verifier app), `app.json`, `ios/` / `android/` (CNG), all vendor and account callables, `recordScanAction`, and `landingPath` / `RootNavigator` guards.
