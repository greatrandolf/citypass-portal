PASS

# Acceptance review: ci-location-live-view (main ACs + Addendum B), after fix cycle 1

Reviewer: Acceptance Criteria Reviewer (read-only). Date: 2026-12-15. I ran every check below myself in this cycle, heavy suites one at a time. I did not stop the dev emulators or Metro (8081/8091 still up); I used my own web dev server on port 8105 and stopped only that one. All data was synthetic and stayed on localhost.

Verdict: **PASS**. The previous FAIL (B3) is fixed and covered by a screen-level test. BUG-1 is fixed. Every criterion is MET ([M] items stay PENDING). Typecheck, lint and all suites pass. No regression found in ci-pending-status or ci-location-role.

## Checks (this cycle)

| Project | Command | Result |
|---|---|---|
| citypass-portal | `npx jest --ci` | exit 0: 131/131 suites, 1507/1507 tests. No "worker process has failed to exit" warning (defect 6 of the previous review is gone) |
| citypass-portal | `npx tsc --noEmit` | exit 0 |
| citypass-portal | `npx expo lint` | exit 0, no warnings or errors |
| citypass (app) | `npx jest --ci` | exit 0: 78/78 suites, 1093/1093 |
| backend | `npm test` | exit 0: 40 files, 829/829 |
| backend | `npm run lint` / `npm run build` | exit 0 / exit 0 |
| backend | `npm run test:emulator` | exit 0: 48 files, 1115/1115. No "Unhandled". No openstreetmap host in the log |

## Previous defects

| # | Previous finding | Status | Evidence |
|---|---|---|---|
| 1 | [major] B3 via the preview "Store photo" dialog | FIXED | `VendorRegistrationScreen.tsx:321` passes `livePaused={locationVendor?.id === vendor.id}`; `VendorEditPanel.tsx:104` listens only when `!verified && !deactivated && !locationOpen && !livePaused`. New `__tests__/VendorRegistrationScreen.live-pause.test.tsx` "B3": editor open → 1 watch; `id-card-location` pressed → still 1; dialog closed → 1 (editor resumed); unmount → 0. Green |
| 2 | [minor] BUG-1 column swap remounts queue/editor | FIXED | `VendorRegistrationScreen.tsx` now renders one `View` (`styles.columns` or the new `styles.stacked`, `styles.ts:31`) with keyed children `queue`/`preview` reordered. Test "BUG-1" `it.each` 1440→1000 and 1000→1440: editor dialog, editor and search text survive, 1 watch. Green. Web check below confirms |
| 3 | [minor] geocode before photo write | FIXED | `set-verified-location.ts`: `lookupBusinessAddress` now runs after the photo `save` try/catch and before `runTransaction`. Unit tests "B7: the lookup starts after the photo is stored, settles before the transaction…" and "a failed store photo write spends no lookup". Green |
| 4 | [nit] storage.rules wording | FIXED | `storage.rules:22-23` now reads "the storefront photo a CI Location account takes" |
| 6 | [minor] portal jest worker leak | FIXED | `src/navigations/__tests__/auth-guard.test.tsx:118-119` unmounts before `jest.useRealTimers()`; the warning is absent from this run |

## Criteria (main)

| ID | Status | Evidence |
|---|---|---|
| AC1–AC5 | MET | `update-vendor.ts`, `lib/validation.ts`; unit suites green (829/829) |
| AC6–AC12 | MET | emulator `callables.test.ts`, `ci-location.test.ts`, `rules.test.ts`; suite green (1115/1115) |
| AC13–AC16 | MET | `vendors.firebase.ts` `watchLocation`; `jest/fakes/vendors.ts`; portal jest and tsc green |
| AC17–AC23 | MET | `BusinessLocationField.test.tsx`, `VendorEditPanel.location-lock.test.tsx`, `LocationSourceBadge.test.tsx`; green |
| AC24 [W] | MET | ui-test-report AC24 |
| AC25–AC33 | MET | `VendorLocationDialog.test.tsx`, `LeafletLocationMap.test.tsx`, `use-vendor-live-location.test.tsx`, `VendorRegistrationScreen.test.tsx`; green |
| AC34–AC37 | MET | `StorePhotoView.test.tsx`, `IdCardPreviewPanel.test.tsx`, `VendorRegistrationScreen.test.tsx`; green |
| AC38–AC43 [W] | MET | ui-test-report; my web check this cycle saw 0 nominatim requests from the browser |
| AC44 | MET | see Checks |
| AC45 | MET (qualified) | Trees are untracked, so no git diff. Fix cycle 1 touched only the files listed by the orchestrator, all inside this feature's scope (plus a test-only fix in `auth-guard.test.tsx`) |
| AC46 | MET | no dependency change in this cycle |

## Criteria (Addendum B)

| ID | Status | Evidence |
|---|---|---|
| B1 | MET | `VendorEditPanel.tsx:104` + `syncSavedField` effect; `VendorEditPanel.live.test.tsx` "B1"; QA B9 [W] |
| B2 | MET | `VendorEditPanel.live.test.tsx` B2 (stop on verify, Cancel, unmount, vendor switch) |
| B3 | MET | Editor's own dialog: `VendorEditPanel.live.test.tsx` "B3". Preview dialog: `VendorRegistrationScreen.live-pause.test.tsx` "B3" (`__activeWatches === 1` throughout, resumes on close). Web check: with the editor open on unverified synthetic vendor CEB-VND-2026-3859, the preview "Store photo" dialog opened ("Live"), closed, and the editor stayed open. The web Firestore SDK shares one watch target per document, so the network cannot show the listener count; the count comes from the component test |
| B4 | MET | `reverse-geocode.test.ts` green |
| B5 | MET | unit "B5"; emulator `ci-location.test.ts` green |
| B6 | MET | unit `it.each` and null geocoder; emulator green |
| B7 | MET | `reverse-geocode.test.ts` (URL, headers, 4000 ms abort); unit "B7" order now photo → geocode → transaction |
| B8 | MET | all suites green with the geocoder off/fake; no openstreetmap host in the emulator log |
| B9 [W] | MET | ui-test-report B9 |

## Stack: ci-location-verification Addendum A

| ID | Status | Evidence |
|---|---|---|
| A1–A7 | MET | `CiLocationScreen.test.tsx` and app jest green (1093/1093); app files not touched in fix cycle 1 |
| A8 [M] | PENDING | Android manual check |

## Spot-check: ci-pending-status and ci-location-role

The shared screen and panel changed. Their suites all pass in this cycle's runs: `PendingCiLive.test.tsx`, `VendorStatusFilter.test.tsx`, `VendorRegistrationScreen.test.tsx`, `VendorDeactivate.test.tsx`, `VendorEditPanel.location-lock.test.tsx`, `VendorPassScreen.test.tsx` (portal), the role tests in the app suite, and the backend "setVerifiedLocation role (ci-location-role D2)" unit test plus the emulator rules/role tests. No regression.

## Web re-check (headless Chromium, my dev server on :8105, local emulators)

- B3: editor open on CEB-VND-2026-3859 (synthetic, unverified) → `id-card-location` → `preview-location-dialog` shown with "Live" → closed → editor still open. No page errors in this flow.
- BUG-1: editor's `edit-location-dialog` open at 1440 px → resized to 1000 px: dialog still open, editor still mounted, queue search kept ("QA LV Vendor Golf") → back to 1440 px: dialog and search kept.
- 0 nominatim requests from the browser. Two console 404s happened during initial page load/sign-in (before the feature flow; none during the B3 flow when I re-ran it with response logging). Not attributed to this feature.
- Screenshots (scratch, not committed): `/private/tmp/claude-502/s/300695753205/scratchpad/ar-c1/b3-preview-dialog.png`, `/private/tmp/claude-502/s/300695753205/scratchpad/ar-c1/bug1-1000.png`, `/private/tmp/claude-502/s/300695753205/scratchpad/ar-c1/bug1-1440.png`.

## Defects

None blocking.

1. [info] `VendorEditPanel.tsx:104`: if both the editor's own dialog and the preview dialog were open on the same vendor, two dialog listeners would run. On the screen this is not reachable, because the editor's dialog is modal and covers the preview's "Store photo" button. No fix needed. If the dialogs ever become non-modal, the screen should allow only one location dialog per vendor.
2. [info] BUG-2 (360 px editor squeezed) predates this feature (Amendment C). Track it separately.

## Scope

- Fix cycle 1 touched only the files the orchestrator listed. `auth-guard.test.tsx` is a test-only change outside this feature's plan; it is a harmless hygiene fix (it unmounts before restoring real timers). No source, rules or dependency changes outside the plan.
