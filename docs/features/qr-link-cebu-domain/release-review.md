# Release review: qr-link-cebu-domain (2026-12-11): RELEASE READY

Gates this cycle: portal native 1174/1174, web-router 19/19, tsc, lint exit 0; Verifier city-pass-token 22/22 (cebu link case). Live: cebu.citypass.ph/v, citypass-29c3b.web.app/v, citypass-portal.expo.app/v all 200. AC1–AC5 met; no debug code or focused/skipped tests.
Not deployed yet: the live bundle still prints https://citypass-29c3b.web.app until `npm run deploy:prod` and the EAS deploy run.
