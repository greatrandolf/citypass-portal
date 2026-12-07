# Feature plan: cebucitypass-hosting

## Request
Host the CityPass portal on **cebucitypass.com** with Firebase Hosting, make sure every Firebase feature keeps working there, and add a **production-only** deployment pipeline to it. There is no staging pipeline.

## Current state (checked 2026-12-04)
- **Portal:** an Expo SDK 58 web build (`npx expo export -p web`). It is a single-page app: `dist/` has only `index.html` plus `_expo/` and `assets/`. It is deployed today to EAS Hosting at `https://citypass-portal.expo.app`.
- **Firebase project:** `citypass-29c3b`. The default Hosting site `citypass-29c3b` (`https://citypass-29c3b.web.app`) exists and is unused. `citypass-backend/firebase.json` has no `hosting` block.
- **Domain:** cebucitypass.com is unregistered (registry lookup returned 404). The user will buy it; the recommended registrar is Cloudflare.
- **No git remote, no CI:** the pipeline is a local, scripted production deploy.
- **What needs to change for the new domain:**

| Area | Today | Needed |
|---|---|---|
| Storage CORS (`citypass-backend/storage-cors.json`) | expo.app, localhost:8081, localhost:8091 | Add web.app, firebaseapp.com, cebucitypass.com, www.cebucitypass.com. Vendor photos are fetched by `photo-data-uri.ts` for print. |
| Auth authorized domains | localhost, firebaseapp.com, web.app | Add cebucitypass.com and www.cebucitypass.com. Email/password sign-in works without this, but emailed action links and any future OAuth need it. |
| Callable functions | v2 `onCall`, default CORS (any origin), `enforceAppCheck: false` | No change. |
| Activation links | built from `window.location.origin` (`portal-origin.web.ts`) | No change: they follow the new domain automatically. |
| Hard-coded `expo.app` URLs in src | none | None. |

## Architecture
- Firebase Hosting site `citypass-29c3b` serves `citypass-portal/dist`, with these settings in `citypass-backend/firebase.json`:
  - an SPA rewrite `** → /index.html`;
  - immutable long cache for `/_expo/**` and `/assets/**` (the filenames are hashed);
  - `no-cache` for `index.html`;
  - basic security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`).
- **Domains:**
  - `cebucitypass.com` is the primary.
  - `www.cebucitypass.com` redirects to the apex, set up in the Firebase console.
  - `citypass-29c3b.web.app` keeps working as the fallback.
- **Prod pipeline:** `citypass-portal/scripts/deploy-prod.sh`, run with `npm run deploy:prod`. It stops on the first failure, in this order:
  1. A clean-tree guard: refuse to run if `EXPO_PUBLIC_USE_FIREBASE_EMULATORS` is set in the shell.
  2. `npx jest`, `npx tsc --noEmit`, `npx expo lint`.
  3. `npx expo export -p web --clear` with `NODE_ENV=production`, with the emulator variable unset. `.env.development.local` is not loaded in production.
  4. A bundle check that fails on any emulator host (`127.0.0.1` / `localhost` on ports 9099/8080/9199/5001) and fails if `citypass-29c3b` is missing.
  5. `firebase deploy --only hosting --project citypass-29c3b` from `citypass-backend/`.
  6. A smoke check: `curl` each live URL and confirm it serves the new `__common-*.js` hash and the card background assets.
- **One-time production setup**, which the user approves before it runs:
  - apply the new Storage CORS;
  - add the Auth authorized domains;
  - first Hosting deploy;
  - connect the custom domain in the console;
  - add the DNS records at the registrar.

## Implementation steps
1. Add the `hosting` block to `citypass-backend/firebase.json`. Keep `firebase.test.json` and the emulator config unchanged.
2. Update `citypass-backend/storage-cors.json` origins. Update the README section on CORS.
3. Add `citypass-portal/scripts/deploy-prod.sh` and the `deploy:prod` npm script, following the order above.
4. Add a section to `citypass-portal/README` or the docs: "Deploying to production (cebucitypass.com)". Include the one-time domain steps: Firebase console → Hosting → Add custom domain, then the DNS records at Cloudflare. Set the records as **DNS only** (grey cloud) so Firebase can issue the certificate.
5. After approval:
   - apply CORS with `gcloud storage buckets update gs://citypass-29c3b.firebasestorage.app --cors-file=storage-cors.json`;
   - add the authorized domains through the Identity Toolkit admin API or the console;
   - run `npm run deploy:prod`.
6. Test on `https://citypass-29c3b.web.app` against production Firebase, read-only where possible:
   - the sign-in page loads;
   - sign-in works;
   - vendor list, card preview with photo, print preview and the activation link origin;
   - no CORS or console errors.
7. When the domain is bought: connect it, wait for SSL, then repeat the step 6 checks on `https://cebucitypass.com`.

## Acceptance criteria
- **AC1:** `firebase.json` hosting serves `citypass-portal/dist`. A deep link such as `/vendors` loads the app (SPA rewrite). Hashed assets are cached as immutable; `index.html` is not cached.
- **AC2:** `npm run deploy:prod` runs the checks in order and stops on the first failure, including the emulator-host bundle check, which must be shown to fail on a bundle built with emulators on. On success it deploys Hosting only and its smoke check passes.
- **AC3:** Storage CORS lists the four new origins and the existing ones. A photo fetch from the web.app origin succeeds; print shows the vendor photo.
- **AC4:** Auth authorized domains include cebucitypass.com and www.cebucitypass.com.
- **AC5:** On `https://citypass-29c3b.web.app`, a super admin signs in and all of these work: callable functions (`getOfficerProfile`, vendor list), Firestore reads, a Storage photo in the card preview, and print preview. There are no console errors.
- **AC6:** After the domain is connected, AC5 passes on `https://cebucitypass.com`, and `www` redirects to the apex.
- **AC7:** The existing portal tests, typecheck and lint pass. Firestore, Storage and Functions deploys are not affected: the pipeline uses `--only hosting`.

## Risks
- **Data:** production Firebase is live. Testing in step 6 uses existing data and must not create vendors or scans. Use read-only flows plus a print preview without printing.
- **Domain verification:** the Cloudflare proxy (orange cloud) blocks Firebase certificate issuance, so keep the records DNS only.
- **expo.app:** keep `citypass-portal.expo.app` live as the fallback until the user retires it.
