# Release review: queue-select-flip-front

**Verdict: RELEASE READY.** No blocking items. The release-reviewer agent ran this review and returned it as text; the orchestrator saved it here, condensed.

## Checks run this cycle (citypass-portal/)
- `npx jest`: 66 suites, 698 tests passed.
- `npx tsc --noEmit` and `npx expo lint`: exit 0.
- `npx expo export -p web` (to the scratchpad):
  - `emulatorsEnabled` compiles to `return!1`;
  - there are no `10\.0\.2\.2` or `USE_FIREBASE_EMULATORS` matches;
  - `withFlipTurn` is in the bundle.
- **Acceptance review:** cycle 2 PASS came after the last fix. QF1–QF11 are MET, with QF10 as amended.
- **Open bugs:** none (BUG-1 fixed in UI cycle 3).
- **Diff:** clean. The in-scope files are the screen, the panel (per Amendment A) and the screen test.
  - `docs/features/street-sweepers/feature-plan.md` (a separate feature) also changed in this window; leave it out of this feature.

## Non-blocking
- **[minor, accepted]** Below 20 fps the turn takes longer than 450 ms.
- **[minor]** The shared panel also drives the Add dialog preview. That part was reviewed in code but not tested on a native device.
- **[nit]** Jest prints the existing "worker failed to exit" warning.

## Deploy notes
1. Run `npx expo export -p web` without `NODE_ENV=development`, and check the export log shows only `.env` loaded.
2. Check `dist/`:
   - `grep -rE "10\.0\.2\.2|USE_FIREBASE_EMULATORS" dist/` returns nothing;
   - `emulatorsEnabled` compiles to `return!1`;
   - note down the `__common-<hash>.js` file name.
3. Run `eas deploy --prod` and record the deployment id.
4. Run `curl` on the production URL and check it serves the new `__common` hash. If not, run `eas deploy:alias --prod --id <id>`.
5. Smoke test on production `/vendors`: flip the card to the back, click another row, and check it turns rather than jumps.
