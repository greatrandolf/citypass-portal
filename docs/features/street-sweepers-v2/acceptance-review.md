# Review report: street-sweepers-v2

Verdict: PASS

Fresh acceptance review, run 2026-12-07 (about 03:10–03:20 local). This is a full rerun after a usage-limit interruption. Nothing was reused from the earlier `acceptance-review.md` or from earlier command output. Every command result below comes from this run. Reviewer is read-only: no source file was edited.

Inputs:
- `feature-plan.md` (42 ACs)
- `implementation-notes.md`, including "Fix cycle 1"
- `ui-test-report.md` (cycle 2, PASS)
- The orchestrator's browser evidence (the [web] UI evidence):
  - `…/side-session-notes/local_a03573ff-…/ssv2-browser-evidence-cycle1.md`
  - `…/ssv2-browser-evidence-cycle2.md`, including its Addendum

## Checks (run in this cycle)

| Project | Command | Exit | Result |
|---|---|---|---|
| portal | `npx tsc --noEmit` | 0 | clean |
| portal | `npx expo lint` | 0 | clean (no warnings printed) |
| portal | `npx jest` (native + web projects) | 0 | 91/91 suites, 999/999 tests. One "worker process has failed to exit gracefully" notice (see defect 5). |
| portal | `CI=1 npx expo export -p web --output-dir /private/tmp/claude-502/s/384351347035/scratchpad/export-rv` | 0 | See "Bundle checks" |
| backend | `npm run build` | 0 | clean |
| backend | `npm run lint` (`tsc --noEmit` + `tsconfig.dev.json`) | 0 | clean |
| backend | `npm test` (vitest unit) | 0 | 24/24 files, 466/466 tests |
| backend | `npm run test:emulator` (background; `demo-citypass`, `firebase.test.json` offset ports 18080/19099/19199/15001/14400) | 0 | 29/29 files, 670/670 tests. All eight sweeper callables were loaded. |
| backend | `FIRESTORE_EMULATOR_HOST=localhost:8080 npm run seed:sweepers` | 1 | Refused: "FIRESTORE_EMULATOR_HOST must be 127.0.0.1:<port> (got "localhost:8080")…" |
| backend | `seed:sweepers` with the host unset | non-zero (message checked) | "FIRESTORE_EMULATOR_HOST is not set…" |
| backend | `dev:check-in` with auth `0.0.0.0:9099` / storage `localhost:9199` / `--functions localhost:5001` / `--functions 10.0.0.5:5001` | 1 (checked for 10.0.0.5) | Each refused, naming the variable or flag, before any SDK import |

The dev emulators on 8080/9099/5001/9199 were not touched. The same PIDs (92564 and 92694) were still listening after the emulator suite finished.

### Bundle checks (AC-17, AC-39, personal data)

- `index.html` eagerly loads only `__expo-metro-runtime-*.js`, `__common-*.js` and `entry-*.js`.
- Leaflet markers (`"1.9.4"`, `leaflet-pane`, `MapContainer`, `leaflet-container`) appear in exactly one file: `leaflet-chunk-072262a1….js` (194 KB, async).
- That chunk is referenced only by the `index-c72a…js` route chunk (the map) and the `areas-…js` route chunk.
- `leaflet.css` is linked eagerly. That is CSS, not Leaflet code, as in v1.
- There are no names in the bundle:
  - A scan of every JS chunk for `"LAST, FIRST"`-shaped literals found only the placeholder hint `LAST, FIRST MIDDLE` and the UI string "Choose System, Light or Dark".
  - There are no hits for `SAMPLE`, `CEB-SWP-2026`, `sweepers.seed`, `district-2-routes`, `Fuente Circle` or `d2-r01`. So neither the seed nor any fixture is bundled.
- `grep -rn "seed/district-2\|sweepers.seed" src jest` returns nothing (exit 1).
- `src/services/seed/` and the portal's `scripts/build-sweeper-routes.mjs` are gone.

## Criteria

Evidence key:
- **B1 / B2:** orchestrator browser evidence, cycle 1 / cycle 2 (+ Addendum)
- **J:** portal Jest (this run)
- **V:** backend vitest unit (this run)
- **E:** backend emulator suite (this run)
- **C:** code read in this review

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| AC-1 | Callable auth matrix | MET | E: `test/emulator/sweepers.test.ts` "AC-1 auth matrix". All 8 callables, anonymous → unauthenticated; officer, inspector, ccto, admin+officer+inspector, inactive doc and demoted doc → permission-denied; streetSweeper, admin+streetSweeper and expanded Super Admin succeed. C: `src/sweepers/access.ts:10` → `requireStaff(auth, ['streetSweeper'], loadOfficer)`, called first in every callable. |
| AC-2 | Firestore rules | MET | E: `rules.test.ts` "Rules: Street Sweepers v2" (get/list allowed and denied matrix; writes denied on all 5 collections for every context including Super Admin; `sweeperCheckIns` reads denied). C: `firestore.rules:49-54, 90-113` match the plan. The existing rules tests all pass. The plan's `demoted` context is covered by the new `sweeperDemoted` fixture (doc roles without streetSweeper), as recorded in the notes. |
| AC-3 | Storage rules | MET | E: rules test "check-in photos". Read OK with the streetSweeper claim (sweeper, adminSweeper, superAdmin); denied for anonymous, officer, inspector, adminOnly, onlySuper and ccto; put and delete fail for every context. C: `storage.rules:33-56`. |
| AC-4 | Portal guard | MET | J: `street-sweepers-routing.test.tsx` "route guard". Redirects to /home with `__calls` 0. Opens for superAdmin, adminSweeper and streetSweeper (landing). C: `RootNavigator.tsx:75` `Stack.Protected guard={hasRole(…,'streetSweeper')}` wraps the whole `(sweepers)` group, so all three paths share it. Not every role×path pair is tested (defect 4). |
| AC-5 | Sidebar | MET | J: routing test "sidebar with the role" (1440 px and 375 px nav sheet). B2: `aria-current` only on Street Sweepers and Cleaners at /cleaners; the 320 px sheet navigates and closes. C: `SidebarNav.tsx:150-158`. |
| AC-6 | Create cleaner | MET | V: `sweepers-input.test.ts` (blank, length, chars, unknown keys, whitespace). E: sequential IDs 0001/0002, active duplicate → `already-exists` + `fieldErrors.fullName`. J: CleanersScreen "add and edit". B1: CEB-SWP-2026-0017 added with the banner. |
| AC-7 | Edit cleaner | MET | E: rename keeps `id` and `status`, updates `fullNameKey`/`updatedAt`; unknown ID → not-found. J: "edits a name". B1. |
| AC-8 | Deactivate ends assignments | MET | E: AC-8 test (2 active ended with `cleaner-deactivated`, the ended one untouched, `deactivatedAt`/`By` set, repeat → `[]`, reactivate restores nothing). C: `set-cleaner-active.ts:25-48`, one transaction. J + B1/B2: confirm count, banner, Inactive/All filters. |
| AC-9 | No delete | MET | C: the plan's grep over the new backend, portal service, hooks, utils and screens finds only `submit-route-check-in.ts:38` (photo cleanup). There is no delete control in the UI; J asserts "no delete control". AC-2 denies client deletes. |
| AC-10 | Inactive cannot be assigned | MET | E: `cleaner-inactive`. C: `AssignmentDialog.tsx:57` lists only active cleaners. J: "offers only active cleaners". B1. |
| AC-11 | Cleaners list UI | MET | J: filter by ID or name and status, accessible row actions. B2: "0003", accented "RÓMEO", status filter, Edit 88×44 and Deactivate 133×44, summary text. |
| AC-12 | Polygon validation | MET | V: `sweepers-geo.test.ts`, `sweepers-input.test.ts`. J: `polygon-draft.test.ts` "rejects each rule with the server messages". C: `geo.ts:145-170` messages, mirrored in the portal. |
| AC-13 | Save district / route | MET | E: "districts and routes (AC-13)" (auto ID, update, duplicate name, `{lat,lng}` maps read with the Admin SDK, per-district number uniqueness, district move → invalid-argument, `lastCheckIn` kept). |
| AC-14 | Draw a route | MET | J: DistrictsRoutesScreen "new route" + `polygon-editor-web.router` (map add and drag). B1: clicks, save of route 17, gray "Unassigned" on the map. B2: 4 clicks, drag of point 2, Remove/Undo/Clear, keyboard centre-add and typed lat,lng, bow-tie alert with Save disabled. |
| AC-15 | Edit shapes | MET | J: "edit shapes (AC-15)". B2: route 3 point moved and saved (Firestore doc changed), District 2 outline edited and saved. The map reads the same doc (C: `sweeper-backend.ts:140`). |
| AC-16 | Editor reducer | MET | J: `polygon-draft.test.ts` (all actions, undo after move/remove, clear undoable, no mutation). |
| AC-17 | Editor lazy load | MET | J: `polygon-editor-web.router.test.tsx` (pending → "Loading map…", reject → alert + Retry). Native text at `PolygonEditor.tsx:11`, J asserts it. Leaflet imports: only `LeafletRouteMap.web.tsx` and `LeafletPolygonEditor.web.tsx` (grep). Export: one async chunk. |
| AC-18 | Assignment input | MET | V: `parseAssignmentInput` cases. J: `sweeper-forms.test.ts`. C: `input.ts:177-225`. |
| AC-19 | Conflicts | MET | V: `assignmentsConflict` cases (incl. half-open and date edges). E: `route-conflict`/`cleaner-conflict` with `conflictId`; two parallel calls → exactly one succeeds. C: `create-assignment.ts:30-72` (transaction + `assignmentsVersion` bump). |
| AC-20 | Create and end in the portal | MET | J: "assignments (AC-20)" (create, gray status, conflicts inline, End). B1: create. B2: inline cleaner-conflict, End with confirm → "Unassigned". |
| AC-21 | Ending | MET | E: AC-21 test (fields set, `already-ended`, not-found). |
| AC-22 | Manila time | MET | V: `sweepers-schedule.test.ts` all six instants, run under `TZ=America/New_York`. J: portal `sweeper-schedule.test.ts`. C: no local getters (`getDay/getHours/getDate/…`) in `sweeper-schedule.ts` or `schedule.ts` (grep empty). |
| AC-23 | Route status | MET | J: `sweeper-schedule.test.ts` + StreetSweepersScreen (per-occurrence reset). C: `sweeper-schedule.ts:121-134`. |
| AC-24 | Colour and non-colour cues | MET (with recorded amendment) | J: `route-color.test.ts`, `map-style.test.ts`, the screen tests. C: `route-color.ts:33-46`, `LeafletRouteMap.web.tsx:68-124` (aria-label and tooltip `Route N — label — status`, permanent "Route N · status"). B1/B2: DOM colours, dash, names and tooltips. Amendment: gray uses `MapTokens.idleStroke[scheme]` (light = `routeIdle` `#6B7280`, dark `#9CA3AF`) at weight 3, not `routeIdle` at weight 2. See "Plan deviations". |
| AC-25 | Live recompute | MET | J: "live recompute (AC-25)" (fake timers, reads blocked). C: `ROUTES_REFETCH_MS = 60_000` (`use-sweepers.ts:17,36`), `useNow(30_000)`. |
| AC-26 | Accepted check-in | MET | E: AC-26 test (response fields, doc `location`/`photoPath`/`submittedBy`, Storage object `image/jpeg`, `lastCheckIn`). |
| AC-27 | Rejections | MET | E: outside, low-accuracy, other weekday, no assignment, PNG, bad base64, > 2 MB, unknown route; 0 docs and 0 objects left. V: concave notch in `decideCheckIn`. B1: live outside, low-accuracy and no-active-shift. |
| AC-28 | Idempotency | MET | E: same ID → `duplicate: true`, 1 doc, 1 object; another user → `not-owner`. |
| AC-29 | Check-in input validation | MET | V: `parseCheckInInput` rejects every listed case. |
| AC-30 | Gray until check-in, then coloured | MET | B1 steps 1–4 (dark). B2 step 5: dark and light at 1440 after the fix. The colour at 375 px was not re-observed. That is accepted, because `routeStatusStyle` takes no width input (C). |
| AC-31 | Script host guard | MET | V: `local-emulators.test.ts` (all hosts, plus spawning both scripts). This run: the commands above exit 1 with the variable named. C: the guard runs before any dynamic `firebase-admin` import (`seed-sweepers-emulator.ts:20-24`, `dev-check-in.ts:30-40`). |
| AC-32 | Seed content | MET | V: `corridor.test.ts` (16 routes simple, ≤ 100 vertices, ≥ 95 % coverage, midpoint, interior point; names `^SAMPLE, [A-Z]+$`; only the documented IDs; no `name` fields besides the 5 landmarks). The JSON keys were checked directly. |
| AC-33 | Real data and district selection | MET | J: "district selection (AC-33)" and header chips. B2: QA District switch updates URL, title, heading and outline; reload keeps it; `?district=nope` falls back. The seed grep is empty. |
| AC-34 | Selection sync | MET | J: "selection sync and search". B2: search "7"/"charlie" keeps the selection; Tab + Enter on a polygon selects route 5. C: `LeafletRouteMap.web.tsx:164-177` fit-to-polygon. |
| AC-35 | Empty and error states | MET | J: "empty and error states (AC-35)" (no districts + link, empty routes + map, error + Retry, loading). |
| AC-36 | Palette contrast | MET | J: `route-color.test.ts`. Reviewer recomputed it: min contrast 3.30:1 vs `#FFFFFF`/`#0C0E11`, 16 unique, min pair RGB distance 64.3; `routeIdle` 4.83/4.00. No hex literals in the new non-test portal code outside `theme.ts` (grep). |
| AC-37 | Responsive and theme | MET | B1: 375 (dark) and 1440. B2: 1024 (light), 320 (light) on all three pages, Add cleaner dialog at 320, pickers over the map. Addendum: the account menu at 1440 and the nav sheet at 375 cover the map (`elementFromPoint`). Not every width×theme pair was run; theme changes colours only. |
| AC-38 | Accessible controls | MET | J: names, 44 px rows, "Monday"…"Sunday", alerts. B2: vertex markers `aria-label "Point N"` with tabIndex 0. Addendum: a full 40-press Tab walk on /street-sweepers matches the visual order; /cleaners and /areas were checked in their flows. |
| AC-39 | Portal gates | MET | This run: tsc 0, lint 0, jest 91/91 suites and 999/999 tests, export 0, Leaflet only in the async chunk. |
| AC-40 | Backend gates | MET | This run: build 0, lint 0, unit 466/466, emulator 670/670. Of the pre-existing test files, only `rules.test.ts` changed (by file mtime), which the plan allows. |
| AC-41 | Scope | MET | See "Scope". C: the only `logger.` calls in `src/sweepers/` are at `submit-route-check-in.ts:40,81,96,150`, with routeId, reason, uid and the error message only. The emulator log shows `{"routeId":"r0","uid":"sw1",…}` with no coordinates. `sweeperCheckIns` is never read by the portal (`sweeper-backend.ts` reads only 4 collections; `lastCheckIn` has no location or photo). |
| AC-42 | No regressions | MET | B2: /vendors, /accounts, /settings, sign-out, and the streetSweeper-only landing. J: the full suite passes, including the pre-existing vendor, account and routing tests. |

All 42 criteria are MET. None is NOT MET or UNVERIFIED.

## Security review

- **Rules:** the four readable collections require the claim, an active doc, and `streetSweeper` in the doc roles when present. That is the same as `requireStaff`. `sweeperCheckIns`, `counters` and every client write are denied. Storage `sweeper-check-ins/**` is claim-read only, with no writes, as planned. A stale claim on a deactivated account can read photos until the token refreshes. That is the planned claim-only design (Q9), and no portal code reads photos.
- **Callable auth:** every callable runs `requireSweeperStaff` before parsing.
  - Unknown keys are rejected, and IDs are regex-checked.
  - Numbers are finite, and photo size is capped before decoding (`jpeg.ts:16`).
  - Uniqueness, counter and conflict checks run inside transactions.
  - `submitRouteCheckIn` deletes the uploaded photo when the transaction fails, and handles a concurrent duplicate.
- **Role scoping:** vendor `inspector`, `ccto`, `officer`, admin-only and unexpanded `superAdmin` are denied, both by E and by the rules tests.
- **Host guards:** an exact `127.0.0.1:<port>` match is required. It runs before any Admin SDK import and was re-verified by running the commands.
- **Personal data:**
  - There are no names in the web bundle.
  - Seed names are fictional, and the route JSON has only landmark names.
  - Logs carry no coordinates or photo data.
  - The cleaner record is minimal (D5).
- **Secrets:** none were added to source. Only the existing `.env*` files are present, and none was changed in this feature.

## Plan deviations reviewed

1. **Per-theme idle gray at weight 3 (fix cycle 1, directed by the orchestrator).**
   - What changed:
     - `MapTokens.idleStroke = { light: '#6B7280', dark: '#9CA3AF' }`
     - `idlePolygonWeight: 3`
     - the editor context uses `idleContextStyle` at weight 2
   - My contrast check: light 4.21:1 on the tile and 4.83:1 on the casing; dark 5.45:1 on the tile and 7.61:1 on the casing. The old dark value was 2.86:1.
   - Gray stays dashed with 0.15 fill, and checked-in stays solid with 0.35 fill, so the state still shows by pattern.
   - **Accepted.** `routeIdle` is unchanged for the roster dots and still equals the light map gray. The AC-24 and plan line 358 wording should be amended to "`MapTokens.idleStroke[scheme]`, weight 3" for the record.
   - Checked-in and idle strokes are now both 3 px, so weight no longer tells them apart. Dash, colour and fill still do.
2. **Single Leaflet chunk module** (`RouteMap/leaflet-chunk.web.ts` re-exports both Leaflet views; both loaders import it).
   - Verified in the export: one async chunk, nothing in `entry` or `__common`.
   - Cost: the map page also downloads the editor code, and the other way round (small, inside the 194 KB chunk).
   - **Accepted.** The cross-screen import is noted as defect 3.
3. **Other recorded deviations, all accepted:**
   - `statusText` added to `RouteMapProps`
   - `assignmentsVersion` counter
   - `ConfirmDialog` in `src/components/`
   - `useQueries` export
   - `color-contrast.ts` created
   - `ShapeEditorPanel/` and `route-views.ts` added
   - `scripts/lib/sweeper-seed.ts`
   - `sweeperDemoted` rules fixture
   - 20 px vertex markers

## Defects

None is critical or major. All are open but non-blocking.

1. [minor] `src/screens/sweepers/Cleaners/CleanersScreen.tsx:87` — The deactivate confirm count uses `liveOf()`, which only counts assignments with `endDate >= today`. `setCleanerActive` (`citypass-backend/functions/src/sweepers/set-cleaner-active.ts:38-44`) ends every `status == 'active'` assignment, including ones whose end date has passed. So the dialog can say "1 active assignment will end" and the banner then report "2 assignments ended". Expected fix: count `assignments.data.filter(a => a.cleanerId === id && a.status === 'active').length` for the confirm text. Or have the callable skip expired assignments, and document that choice.
2. [minor] `src/screens/sweepers/Cleaners/CleanersScreen.tsx:62-64,188` — A failure of the districts query or the per-district routes queries is not shown. Summaries quietly fall back to "Route · …" with no number or district. Expected fix: show the existing info or error `Banner` with Retry when `districts.isError || routes.isError`.
3. [minor] `src/screens/sweepers/StreetSweepers/RouteMap/leaflet-chunk.web.ts:8` and `src/screens/sweepers/DistrictsRoutes/PolygonEditor/load-polygon-editor.ts:7,10` — The two screen folders import each other through deep relative paths (`../../DistrictsRoutes/…`, `../../StreetSweepers/…`). The code-review checklist asks for `@/` aliases and no screen-to-screen coupling. Expected fix: move `leaflet-chunk.web.ts` to a neutral shared folder, for example `src/screens/sweepers/shared/leaflet-chunk.web.ts` or `src/components/leaflet/`, and import it with `@/`. Re-check the export afterwards to confirm the single async chunk survives.
4. [minor] `src/navigations/__tests__/street-sweepers-routing.test.tsx:51-89` — The AC-4 matrix is only sampled. These pairs are not tested:
   - adminVendor on `/street-sweepers` and `/street-sweepers/areas`
   - ccto on `/street-sweepers/cleaners`
   - streetSweeper and superAdmin opening `/cleaners` and `/areas`

   The behaviour is covered structurally by the group-level `Stack.Protected`. Expected fix: extend the `it.each` to the full role×path matrix.
5. [nit] Full `npx jest` run — It prints "A worker process has failed to exit gracefully…" (seen again in this run, and recorded in the implementation notes). Expected fix: find the leaking timer or handle with `--detectOpenHandles`, probably in a sweeper suite that uses `useNow` or `refetchInterval`, and clean it up.
6. [nit] `src/screens/sweepers/StreetSweepers/RouteMap/LeafletRouteMap.web.tsx:142-150,228` — `maxBounds` is the district outline plus about 2 km. Q10 allows routes outside the outline, so a route far outside it could not be panned to or fitted fully. Expected fix: compute `maxBounds` from the union of the outline and all route polygons.

The browser evidence also notes O5: the first click after navigation once did not change the selection. It could not be reproduced, so no defect is assigned. Release review should watch for it.

## Scope

There is no git baseline (the whole tree is untracked), so scope was checked by file mtime against the feature window (from 2026-12-06 19:30). The first sweeper backend file was created at 20:37.

- **`citypass/`:** no file was modified after 2026-12-05 09:37. **No changes.**
- **Backend `src/`:** only `index.ts` (exports), `lib/config.ts`, `lib/jpeg.ts` and `src/sweepers/*` changed. `recordScanAction`, the vendor, account and officer callables, and `test/emulator/helpers.ts` are untouched. Of the pre-existing tests, only `rules.test.ts` changed (allowed).
- **Portal:** `app.json` (Dec 1), `ios/` (no changes), the `_layout`s, `RootNavigator`, `src/services/index.ts` and `jest/fakes/index.ts` are unchanged. The route file was moved: `street-sweepers/index.tsx` keeps its old mtime and its content is the 3-line screen import.
- **Files outside the plan's expected list** (all recorded in the implementation notes and judged acceptable):
  - Backend: `src/sweepers/access.ts`, `scripts/lib/sweeper-seed.ts`
  - Portal: `src/components/ConfirmDialog/*`, `DistrictsRoutes/ShapeEditorPanel/*`, `StreetSweepers/route-views.ts` (+ test), `RouteMap/leaflet-chunk.web.ts`, `Cleaners/cleaner-summary.ts`, `src/utils/color-contrast.ts`, `packages/tanstack/query/src/index.ts` (`useQueries` export), `src/hooks/__tests__/use-now.test.tsx`
  - Generated: `expo-env.d.ts` (standard Expo stub), `functions/firestore-debug.log`, `functions/qr-public-key.dev.pem` (dev key from `test:emulator`)
- **Deploy:** no `firebase deploy` evidence. No firebase-debug log with a deploy command exists, and the emulator suite ran under `demo-citypass`. No bundled seed remains in the portal.
