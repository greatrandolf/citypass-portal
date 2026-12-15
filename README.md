# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## CityPass portal: Firebase backend

The officer portal (login, Vendor Registration & ID Issuance, vendor pass view) talks to Firebase
project `citypass-29c3b`: **Firebase Authentication** (email/password), **Firestore** (`vendors` and
`associations`, read-only for officers), **Cloud Functions** in `asia-southeast1` (`issueVendor`,
`importVendors`, `setVendorPhoto`, `peekNextVendorId`, `getOfficerProfile`) and **Storage** (vendor
photos under `vendor-photos/{vendorId}/`). The backend lives in `../citypass-backend/` (see its README).
There is no demo data: vendors and associations come only from imports and registrations.

- **Config:** the Firebase web config is read from `EXPO_PUBLIC_FIREBASE_*` in `.env`
  (`src/services/firebase/config.ts`). These are public client identifiers, not secrets. The app
  stops with a clear developer error if one is missing.
- **Who can sign in:** only **officers**: a Firebase Auth user with the custom claim `officer: true`
  and an active `officers/{uid}` doc. Grant one with
  `npm run grant-officer -- --email <email>` in `../citypass-backend/functions` (add `--live` for the
  real project). Any other account sees "This account is not authorized for the CityPass portal."
  and is signed out. The footer shows the officer's name and desk from `officers/{uid}`.
- **Sessions:** Firebase owns persistence and token refresh (AsyncStorage on iOS/Android,
  `browserLocalPersistence` on web). The app stores no token or password.
- **ID card QR:** encodes the vendor's signed `qrToken` from the backend, or a link to the vendor's
  public page (see "Vendor QR links"). A draft (not yet issued)
  shows "QR is generated when the ID is issued". Printing inlines photos as data URIs at print time.
- **Native modules:** the app uses `expo-secure-store`, `expo-image-picker`,
  `expo-file-system`, `expo-print`, `expo-sharing`,
  `@react-native-async-storage/async-storage` and `react-native-svg`, so use a development build
  (`npx expo run:ios|android` or `npx eas-cli@latest build --profile development`) rather than Expo Go.
- **Import (web portal only):** "Import Google XLS" reads association vendor lists (.xlsx/.xls/.csv,
  max 5 MB, max 500 vendor rows). Every sheet is one association: a title cell `(CODE) NAME` above a
  header row with a `NAME` column (merged over a running-number column is fine) and columns such as
  `SEX`/`GENDER`, `DATE OF BIRTH`, `CIVIL STATUS`, `PLACE OF BIRTH`, `RESIDENTIAL ADDRESS`,
  `BUSINESS ADDRESS`, `TYPE OF BUSINESS`, `CONTACT #`, `RGSTD BRGY`/`REGISTERED BRGY`. Each named
  row becomes a vendor; the backend creates the associations and sets the expiry to the import date
  + 1 year (Asia/Manila). Unreadable contact numbers / birth dates are stored empty with a warning.
  Re-importing the same file skips every row as a duplicate. The action does not exist on iOS/Android,
  and SheetJS is only in the web bundle (`src/services/xls-import.web.ts`; the native
  `xls-import.ts` is a stub). Never commit real association lists: they contain personal data.
- **Tests and checks:** `npm test`, `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`. Jest
  replaces the Firebase services with in-memory fakes and synthetic data (`jest/fakes/`,
  `jest/fixtures/`) and never touches the network.

### Local development against the Firebase emulators

Do not enable the emulators in the committed `.env`. Put the switch in a git-ignored local file,
e.g. `.env.development.local` (matched by `.env*.local` in `.gitignore`):

```bash
# citypass-portal/.env.development.local
EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1
# Optional: host of the emulators. Default 127.0.0.1 (web, iOS simulator) / 10.0.2.2 (Android
# emulator). Use your computer's LAN IP for a physical device.
# EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=192.168.1.20
```

With it set, the app connects Auth (9099), Firestore (8080), Storage (9199) and Functions (5001).
Then:

```bash
cd ../citypass-backend/functions
npm run serve                     # all emulators, project citypass-29c3b
# Create a user in the Emulator UI (http://127.0.0.1:4000/auth, choose your own test password),
# then make it an officer:
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
  npm run grant-officer -- --email officer@example.com
cd ../../citypass-portal && npx expo start
```

Restart Metro (`npx expo start --clear`) after changing any `EXPO_PUBLIC_*` value.

### Follow-ups

- Firebase Analytics (`getAnalytics`, web only) is intentionally not included.
- Web print embeds Storage photos by fetching their download URLs. If photos print as initials on
  the deployed web app, the bucket's CORS rule is missing the portal's origin: add it to
  `../citypass-backend/storage-cors.json` and apply it (see "Storage CORS" in the backend README).

## Vendor QR links

`/v#<qrToken>` is a public page: it shows the vendor's photo, card details and live status with no
sign-in. Cards open it from a normal phone camera only when their QR is a link, and that is **off by
default**.

`EXPO_PUBLIC_VENDOR_LINK_ORIGIN` turns it on: set it to the address to print, for example
`https://cebu.citypass.ph` in `.env`. Only `https://host` is accepted (no port or path). Anything else,
or no value, prints plain tokens.

Turn it on in this order:

1. Deploy the backend functions (`getPublicPass`).
2. Deploy the portal with the setting unset. `/v` works; cards still print plain tokens.
3. Build the new Verifier APK and confirm every inspector has installed it. **Older versions report
   link cards as tampered.**
4. Set the value and deploy the portal again. Check that `/v` is live at that address.
   `npm run deploy:prod` deploys Firebase Hosting only, so expo.app needs its own EAS deploy.
5. Print one card and check it with an iPhone camera, an Android camera and the new Verifier before
   printing more.

**Printed addresses so far (prod):** cards printed until 2026-12-09 link to
`https://citypass-portal.expo.app`; cards printed on 2026-12-09 and 2026-12-10 link to
`https://citypass-29c3b.web.app`; cards printed from 2026-12-10 on link to `https://cebu.citypass.ph`
(`env/prod.env` and `.env.production`). All three must stay live (`npm run deploy:prod` serves web.app and
cebu.citypass.ph): after every `npm run deploy:prod`, run
`EAS_NO_VCS=1 npx eas-cli@latest deploy --prod --non-interactive` (it reuses `dist/` from that deploy). The Verifier reads only the token in a link, so cards scan whatever the address.

A printed address must stay live until the last card carrying it expires. To stop printing links,
unset the value and redeploy. Cards printed before step 4 keep working in the Verifier but do not open
the page.

## Hidden modules

The Street Sweepers and CCTO Personnel modules are **hidden** in the portal. One switch controls
this: `MODULE_ENABLED` in `src/constants/modules.ts` (`streetSweeper: false`, `ccto: false`). Set a
module to `true` to bring it back. Nothing was deleted.

While a module is off, the portal hides it from:

- the sidebar and the mobile nav sheet (the module link, CCTO "Coming soon" and Sweeper Workflows);
- its routes: `/street-sweepers/...` redirects to the user's own landing page;
- landing: a street-sweeper-only account lands on `/home`;
- the User Accounts role checklist (no Street Sweepers or CCTO Personnel box);
- role badges and labels (an account with only hidden roles shows "No portal role").

Roles are kept: saving an account never removes a hidden role it already has, and the role rules
(`CHECKLIST_MODULES`, `sortRoles`, scopes, validation) are unchanged. The backend and the CityPass
Verifier are not affected: street sweeper staff still activate and sign in to the Verifier.

## Account activation links

New accounts get a single-use activation link, valid for 24 hours. Portal accounts (Admin, Super
Admin, Officer) get the link only: the admin copies or shares it, and the person opens it in a
browser and creates a password. Verifier accounts (Inspector) also get a QR code to scan in the
Verifier and create a PIN. Accounts with both kinds of role get both, and the link works once.

**Release note:** the link uses the origin of the browser tab where the admin created it
(`window.location.origin`). Create activation links from the production domain, or the links point
to `web.app`, expo.app or `localhost`. Such a link still works while that origin serves the portal.

## Deploying to production (cebu.citypass.ph)

The web portal is served by **Firebase Hosting**, site `citypass-29c3b`:

- `https://cebu.citypass.ph` is the primary domain (a subdomain of `citypass.ph`, which leaves room for other cities).
- `https://citypass-29c3b.web.app` is the always-on fallback.
- `https://citypass-portal.expo.app` (EAS Hosting) stays live: QR codes on cards printed until 2026-12-09 link to it.

The Hosting config (SPA rewrite, cache and security headers) is the `hosting` block in
`../citypass-backend/firebase.json`; Hosting serves `../citypass-backend/hosting/`, a copy of `dist/`
that the deploy script makes. Staging is the separate project `citypass-staging` (see "Environments").
There is no CI: deploys run from a developer machine.

### Every deploy

```bash
DRY_RUN=1 npm run deploy:prod   # rehearsal: every check, a real export, `firebase deploy --dry-run`
npm run deploy:prod             # the real deploy
```

`scripts/deploy-prod.sh` can be run from any folder. It stops at the first failure, and none of
its checks can be skipped:

1. **Guard.** Refuses to run if `EXPO_PUBLIC_USE_FIREBASE_EMULATORS` or
   `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` is set in the shell, or in `.env`, `.env.local`,
   `.env.production` or `.env.production.local` (production exports load those files).
   `.env.development.local` is fine: production exports do not load it. Also checks that the
   Firebase CLI is installed.
2. **Checks.** `npx jest --ci`, `npx tsc --noEmit`, `npx expo lint`.
3. **Export.** `NODE_ENV=production npx expo export -p web --clear` into `dist/`, with the emulator
   variables unset.
4. **Bundle check.** Fails if the bundle contains an emulator `host:port`, was built with the
   emulator switch on, has an emulator host override inlined, or does not target project
   `citypass-29c3b`.
5. **Deploy.** `firebase deploy --only hosting --project citypass-29c3b` from `../citypass-backend`.
   Functions, Firestore rules and Storage rules are never deployed by this script.
6. **Smoke check.** Fetches `https://citypass-29c3b.web.app` and checks three things: `/` and
   `/vendors` serve the new `__common-*.js` hash, that bundle returns 200, and the ID card
   backgrounds return 200. Then it runs the same checks on `https://cebu.citypass.ph`; until Firebase serves that domain
   this part only warns (`REQUIRE_CUSTOM_DOMAIN=1` makes it fail).

You need the Firebase CLI (`npm install -g firebase-tools`), logged in with
`firebase login` as an account with Hosting access to `citypass-29c3b`.

**Rollback:** Firebase console → Hosting → Release history → pick the previous release →
**Roll back**. You can also check out the previous source and run `npm run deploy:prod` again.

### One-time setup (production changes: get approval first)

1. **Storage CORS.** Apply `../citypass-backend/storage-cors.json`, which lists cebu.citypass.ph,
   the staging hosts, web.app, firebaseapp.com, expo.app and localhost. See "Storage CORS" in the backend README.
   Without it, printed ID cards show initials instead of the photo.
2. **Auth authorized domains.** Firebase console → Authentication → Settings → Authorized domains
   → add `cebu.citypass.ph`. `localhost`, `citypass-29c3b.firebaseapp.com`
   and `citypass-29c3b.web.app` are already there. Email/password sign-in works without this,
   but emailed action links and any future OAuth provider need it.
3. **First deploy.** Run `npm run deploy:prod`, then check https://citypass-29c3b.web.app.
4. **Connect the domain** (after buying `citypass.ph` from dotPH or an accredited reseller):
   1. Firebase console → Hosting → **Add custom domain** → `cebu.citypass.ph`. Firebase shows
      the DNS records to create: a TXT record for ownership and A records for the site. Copy the
      exact values from the console. Do not reuse values from an old guide.
   2. At the registrar's DNS settings for `citypass.ph`, create each record exactly as shown, for the
      host `cebu` (some panels want `cebu`, others `cebu.citypass.ph`). If the DNS is behind a
      proxy such as Cloudflare, set it to DNS only, or Firebase cannot issue the SSL certificate.
   3. Wait for the console to show **Connected**. DNS can take minutes; the certificate can take
      up to 24 hours. Until it is issued, the cebu.citypass.ph part of the smoke check only warns.
   4. Check https://cebu.citypass.ph: sign-in, the vendor list, the card preview with a photo,
      the print preview, and the activation link, which should use the new origin.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Environments (staging and production)

| Environment | Firebase project | Env file | Run locally | Web build |
|---|---|---|---|---|
| Staging | `citypass-staging` | `env/staging.env` | `npm run web:staging` | `npm run export:web:staging` |
| Production | `citypass-29c3b` | `env/prod.env` | `npm run web:prod` | `npm run export:web:prod` |

- The scripts load the env file with `node --env-file`. Its values win over `.env` and `.env.development.local`, so the emulator switch is always off for staging and production. Plain `npm run web` still uses the local emulators.
- `npm run deploy:staging` builds with `env/staging.env` and deploys Firebase Hosting to `citypass-staging` (https://citypass-staging.web.app). Production hosting still goes through `npm run deploy:prod`.
- The env files hold Firebase web config only: public client identifiers, not secrets.
