# Release review: qr-link-web-app

## Cycle 1 (2026-12-09): RELEASE READY

Gates this cycle: portal native 1174/1174, web-router 19/19, tsc, lint; Verifier jest 920/920: all exit 0. Prod env files use https://citypass-29c3b.web.app, staging unchanged; only public Firebase web config in env files. No focused/skipped tests. README lists both printed addresses and the EAS deploy command. Card logo still CCFAVA. Deploy: `npm run deploy:prod`, then the EAS deploy (expo.app must stay live for cards printed before 2026-12-09).
