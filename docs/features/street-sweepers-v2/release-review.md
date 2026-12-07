RELEASE READY

# Release report: street-sweepers-v2

Verdict: RELEASE READY

Release review run 2026-12-07, about 03:15–03:30 local. Every command below was run in this review. No earlier output was reused. Read-only: no source file was edited, and nothing was committed or deployed.

Inputs: `feature-plan.md` (42 ACs), `implementation-notes.md` (including "Fix cycle 1"), `ui-test-report.md` (cycle 2 PASS), `acceptance-review.md` (PASS, run 03:10–03:20), and the orchestrator browser evidence `ssv2-browser-evidence-cycle1.md` and `ssv2-browser-evidence-cycle2.md` ([web]).

## Gate results (this run)

| Project | Command | Exit | Result |
|---|---|---|---|
| portal | `npx tsc --noEmit` | 0 | clean |
| portal | `npx expo lint` | 0 | clean, no warnings |
| portal | `npx jest` (full, regression) | 0 | 91/91 suites, 999/999 tests, 32 s. One "A worker process has failed to exit gracefully" notice (known nit 5). |
| backend | `npm run build` | 0 | clean (run after the emulator suite so the two builds did not race on `lib/`) |
| backend | `npm run lint` (`tsc --noEmit` + `tsconfig.dev.json`) | 0 | clean |
| backend | `npm test` (vitest unit) | 0 | 24/24 files, 466/466 tests |
| backend | `npm run test:emulator` (background, `demo-citypass`, `firebase.test.json` ports 18080/19099/19199/15001/14400) | 0 | 29/29 files, 670/670 tests. All 8 sweeper callables loaded (`createCleaner` … `submitRouteCheckIn`). |

The dev emulators were not touched. The same PIDs (92564 on 5001/9099/9199, 92694 on 8080) were listening before and after the suite.

## Checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Full test suite incl. regression | PASS | portal jest 999/999; backend unit 466/466; emulator 670/670, including every pre-existing vendor, account, officer and rules test |
| 2 | Typecheck | PASS | portal `tsc` 0; backend `lint` (two tsc passes) 0, `build` 0 |
| 3 | Lint | PASS | `npx expo lint` 0 |
| 4 | Review verdict PASS, later fixes re-reviewed | PASS | `acceptance-review.md` PASS (this cycle). Fix cycle 1 (SSV2-UI-1, SSV2-UI-2) was re-tested by UI QA cycle 2 and covered by the later acceptance review. No `review-report.md` exists; `acceptance-review.md` serves that role. |
| 5 | No open critical/major UI bugs | PASS | `ui-test-report.md` cycle 2: SSV2-UI-1 (Medium) and SSV2-UI-2 (Low) VERIFIED FIXED, "There are no open defects." |
| 6 | Fixes have regression tests | PASS | No `fix-report.md`; fix cycle 1 in `implementation-notes.md` lists regression tests in `route-color.test.ts`, `sweeper-schedule.test.ts`, `StreetSweepersScreen.test.tsx` and `CleanersScreen.test.tsx`; all pass in this run. |
| 7 | All ACs MET | PASS | `acceptance-review.md`: 42/42 MET, none NOT MET or UNVERIFIED. The command-based ACs (AC-39, AC-40) were re-confirmed by this run. AC-24 is MET with the accepted idle-gray amendment. |
| 8 | Clean diff | PASS | See "Diff review" |
| 9 | Feature docs | PASS | `implementation-notes.md` is present, as the plan requires. The plan's `citypass-backend/README.md` update is present ("## Street Sweepers (v2)", line 281). |

## Diff review

There is no git baseline: the whole tree is untracked. Scope was taken from file mtimes newer than 2026-12-06 19:30 (133 files outside `node_modules`, `lib`, `.expo` and `dist`, plus `functions/src/lib/{config,jpeg}.ts` and `functions/scripts/lib/{local-emulators,corridor,sweeper-seed}.ts`) and cross-checked against the "Changed files" list in the implementation notes. Every changed file is on that list, the plan's list, or the generated files below.

- **Debug code:** no `console.log/debug/info`, `debugger`, `.only`, `.skip`, `xit`/`xdescribe`, `TODO`, `FIXME`, `HACK` or `XXX` in any changed source or test file. The exceptions are `console.log` in the dev-only CLI scripts `scripts/dev-check-in.ts`, `scripts/seed-sweepers-emulator.ts` and `scripts/build-sweeper-routes.mjs`. That is their intended user output, matches the existing scripts (`grant-officer.ts`, `qr-keygen.ts`, `migrate-admin-tiers.ts`), and `scripts` is in the functions deploy ignore list. Accepted.
- **Commented-out code and suppressions:** none found (no commented-out statements, no `eslint-disable`, `@ts-ignore`, `@ts-expect-error` or `as any` in the changed files).
- **Secrets:** none. The only key-like literal is `apiKey: "demo-api-key"` in `scripts/dev-check-in.ts`, which is a placeholder for an emulator-only app. No `.env*`, `app.json`, `eas.json` or portal `package.json` changed.
- **Personal data:** the seed, fixtures and emulator tests use only the fictional `SAMPLE, <NATO word>` names. `scripts/data/district-2-routes.json` has just 5 `name` fields, which are landmarks. The acceptance review's bundle scan found no names and no seed in the web export.
- **Generated files (not hand-edited, all gitignored):**
  - `citypass-backend/functions/firestore-debug.log` and `functions/firebase-debug.log`: emulator logs, rewritten by this review's emulator run. Ignored by `citypass-backend/.gitignore` (`*-debug.log`, `firebase-debug.log*`).
  - `citypass-backend/functions/qr-public-key.dev.pem`: the dev **public** key. `test:emulator` refreshes it on every run (`qr:keygen --if-missing` printed "public key refreshed"), so its mtime moves each run. It is ignored by the root `.gitignore` (`*.pem`).
  - `citypass-portal/expo-env.d.ts`: the standard Expo typed-routes stub.
- **Out-of-plan files:** all are recorded in the implementation notes and accepted in the acceptance review: `access.ts`, `scripts/lib/sweeper-seed.ts`, `ConfirmDialog/`, `ShapeEditorPanel/`, `route-views.ts`, `leaflet-chunk.web.ts`, `cleaner-summary.ts`, `color-contrast.ts`, the `useQueries` export, and `use-now.test.tsx`.
- **`citypass/`:** untouched. No file was modified after 2026-12-05 09:38:38; the newest is `citypass/.expo/cache/eslint/.cache_b8ho1i`, a lint cache from before the feature window.
- **No deploy:**
  - The only Firebase debug log (`functions/firebase-debug.log`) records `firebase emulators:exec … --project demo-citypass`. Its one "deploy" hit is the echo of the `package.json` `deploy` script text.
  - No `.firebase/` hosting cache exists in the portal or the backend.
  - `citypass-portal/dist` dates from Dec 5, and `scripts/deploy-prod.sh` from Dec 4, both before the feature window.
  - `ios/` is unchanged, and `android/` does not exist.

## Blocking items

None.

## Non-blocking notes and follow-ups (open minor/nit items from acceptance-review.md)

I reviewed each open item. None blocks release: none loses data, breaks security or fails an AC as written.

1. [minor] Deactivate confirm count can undercount (`src/screens/sweepers/Cleaners/CleanersScreen.tsx:87` uses `liveOf()`, which counts only assignments with `endDate >= today`, while `setCleanerActive` ends every `status == 'active'` assignment). Confirmed in code. The AC-8 scenario (2 active + 1 ended) is correct. The mismatch shows only when a status-active assignment has already passed its end date, and ending such an assignment has no operational effect. Follow-up: count the `status === 'active'` assignments in the dialog, or have the callable skip expired assignments. Owner: bug-fix specialist, next iteration.
2. [minor] Cleaners screen does not show errors from the districts or routes queries (summaries fall back silently). Follow-up: show the error `Banner` with Retry.
3. [minor] Cross-screen deep relative imports (`leaflet-chunk.web.ts` ↔ `load-polygon-editor.ts`). Follow-up: move the chunk module to a shared folder with an `@/` import, and re-verify the single async Leaflet chunk in `expo export -p web`.
4. [minor] AC-4 role×path matrix is only sampled in `street-sweepers-routing.test.tsx`. The behaviour is covered by the group-level `Stack.Protected`. Follow-up: extend the `it.each` to the full matrix.
5. [nit] Jest "worker process has failed to exit gracefully" (seen again in this run). It does not fail the run. Follow-up: run `--detectOpenHandles` and clean up the leaking timer (likely `useNow` or `refetchInterval`).
6. [nit] Map `maxBounds` = district outline + ~2 km, so a route drawn far outside the outline (allowed by Q10) may not be fully reachable. Follow-up: compute `maxBounds` from the union of the outline and all routes.
7. [watch] O5 (first click after navigation once did not select a route; not reproducible). No defect assigned. Record the timing if it recurs.
8. [record] Amend the AC-24 and plan line 358 wording to "`MapTokens.idleStroke[scheme]`, weight 3" (accepted deviation from fix cycle 1).

## Release notes

- **Street Sweepers v2:** route-based sweeper management backed by Firebase. There are 8 new callables, all gated by the `streetSweeper` role: cleaners (create, edit, activate/deactivate), districts, routes, assignments (create, end) and `submitRouteCheckIn`. New Firestore and Storage rules give `sweeperDistricts`, `sweeperRoutes`, `sweeperCleaners` and `sweeperAssignments` read-only client access; check-ins and all client writes are denied.
- **Portal:** Route Map now uses live data, with district selection, per-occurrence route status and Manila time. There is a new Cleaners page and a new Districts & Routes page with a polygon editor. Leaflet is lazy-loaded in a single async chunk. The bundled seed data has been removed.
- **Dev tooling (emulator-only):** `npm run seed:sweepers` and `npm run dev:check-in`. Both refuse any host other than `127.0.0.1`.
- **Deploying (not done in this pipeline):** deploying requires the functions, `firestore.rules` and `storage.rules` together. Production has no sweeper data until districts, routes and cleaners are created in the portal; the seed script is emulator-only.
