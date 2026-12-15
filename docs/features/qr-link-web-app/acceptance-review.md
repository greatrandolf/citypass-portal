# Acceptance review: qr-link-web-app

## Cycle 1 (2026-12-09): PASS

| AC | Status | Evidence |
|---|---|---|
| AC1 | MET | prod export bundle has the web.app origin once, expo.app zero; test reads both prod env files |
| AC2 | MET | staging stays citypass-staging.web.app (tested) |
| AC3 | MET | Verifier test covers expo.app and web.app links |
| AC4 | MET | /v returns 200 on both hosts; README lists both printed addresses |
| AC5 | MET | portal 1174 + 19 tests, tsc, lint; Verifier 920 tests, tsc, lint |

Old cards keep working; deploy flow unchanged (deploy:prod, then EAS deploy reusing dist); `/vendors` correctly not used; no secrets in env files. Low docs note (EAS command missing in README) fixed after the review.
