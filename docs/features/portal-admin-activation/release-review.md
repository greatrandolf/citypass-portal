# Release report: portal-admin-activation

Verdict: **RELEASE READY**

_This file was saved by the orchestrating session from the release reviewer's returned report, because the reviewer runs read-only._

## Checks (all run in this cycle, from `citypass-portal/`)
| # | Check | Result |
|---|---|---|
| 1a | `npx jest --ci --selectProjects native` | Exit 0. 89/89 suites, 1089/1089 tests (baseline 85/987). |
| 1b | `npx jest --ci --selectProjects web-router` | Exit 0. 6/6 suites, 13/13 tests. |
| 2 | `npx tsc --noEmit` | Exit 0 |
| 3 | `npx expo lint` | Exit 0 |
| 4 | Acceptance review | PASS, 28/28 ACs met |
| 5 | UI test report | PASS. Only B-1 (Low) is open. |
| 6 | Fix report | N/A (no fix cycle ran) |
| 7 | Acceptance criteria | 28/28 MET. AC-26: only the emulator log changed outside the portal. AC-28: no package, app.json or native changes. |
| 8 | Diff hygiene and scope | No debug code, focused or skipped tests, TODOs or secrets. The out-of-plan files are test helpers and re-exports only. |
| 9 | Docs | README "Hidden modules" and "Account activation links" sections. Full feature folder. |

**Process note:** the four commands were issued in one parallel batch. The native project had also been run alone first: 89/89 suites.

## Blocking items
None.

## Non-blocking notes
1. **[Rollout, important] Hosts.** `README.md` and `scripts/deploy-prod.sh` document Firebase Hosting (`citypass-29c3b.web.app`, `cebucitypass.com`) as production, with `citypass-portal.expo.app` (EAS) as a secondary host. An EAS-only deploy leaves the Firebase Hosting build stale. Confirm the target hosts before deploying.
2. **[Minor] B-1:** an empty sidebar or nav sheet for viewers with no visible module.
3. **[Info] D10:** `redeemActivationMobile` has no server-side role check. This is a backend follow-up.
4. **[Nit]** One earlier CleanersScreen flake under parallel load. It was not reproduced.
5. **[Nit]** Screenshots show localhost emulator tokens. Redact them before sharing externally.
6. **[Nit]** Missing `['admin','streetSweeper']` assertion; `upload` icon used for Share; real-browser Web Share not tested.

## Rollout steps (each needs the user's approval)
1. Make sure no emulator environment variables are set in the shell or the `.env*` files.
2. `rm -rf dist && env -u EXPO_PUBLIC_USE_FIREBASE_EMULATORS NODE_ENV=production npx expo export -p web --clear`
3. Bundle check: no emulator hosts, project `citypass-29c3b` (`check_bundle dist` from `scripts/deploy-prod.sh`).
4. EAS: `EAS_NO_VCS=1 npx eas-cli@latest deploy --prod --non-interactive`
5. Firebase Hosting, if still used: `DRY_RUN=1 npm run deploy:prod`, then `npm run deploy:prod` (hosting only).
6. Smoke test on each host:
   - create an Admin + Officer account and check the panel shows only the link;
   - activate it in a private window;
   - confirm the sweeper and CCTO entries are gone and `/street-sweepers` redirects.
7. Admins create activation links from the production domain.
8. **Rollback:** redeploy the previous build, or use Firebase Hosting release history. The modules can come back by flipping `MODULE_ENABLED`.
