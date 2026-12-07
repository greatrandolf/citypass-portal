# Fix report: login-and-vendor-management (web QA, 2026-11-25)

- **Date:** 2026-11-25
- **Source:** `ui-test-report.md` (web QA, 2026-11-25): BUG-1, BUG-2, BUG-3.
- **Cycle:** fix cycle 1 of 3.
- **How it was verified:** Jest regression tests, plus a local web dev server (`EXPO_PUBLIC_AUTH_MODE=mock npx expo start --web --port 8095`, stopped afterwards) driven by headless Chrome through `playwright-core`, which was installed in a scratch folder rather than in the app. The probe signed in as the mock officer and measured `document.documentElement.scrollWidth` against `clientWidth`, `document.title`, and the DOM `aria-checked` values.

---

## BUG-1: Horizontal page scroll on phone widths (Major, AC30)

**Status:** FIXED

**Reproduced:** yes. On `/vendors`, `scrollWidth` was 390 at both 320 px and 375 px. The elements past the right edge were the top-bar action row and its "Export Print Batch" button (right edge 390 px). `/settings`, `/vendors/[id]` and the not-found pass did not overflow.

**Root cause:** the action row (`styles.actions`) already had `flexWrap: 'wrap'`, but it is itself a flex item of the top bar. Its flex basis is its one-line max-content width: at 320 px it measured 374 px (182 + 12 gap + 180). react-native-web defaults `flexShrink` to 0. So when the row moved onto its own line in the wrapping top bar, it never shrank to the 288 px available, and its own wrap never took effect. The row kept its full width and pushed the page wider.

**Files changed:**
- `src/navigations/PortalNavigator/TopBar/styles.ts`: added `flexShrink: 1` to `actions`, so the row narrows to the line and its buttons wrap.
- `src/navigations/PortalNavigator/TopBar/TopBar.tsx`: added `testID="topbar-actions"` to the action row, for the test. No behaviour change.

`AppBar` needed no change. It had no overflow at any width, and its theme toggle sits at 268–312 px at 320 px and 323–367 px at 375 px.

**Regression test:** `src/navigations/__tests__/topbar-narrow.test.tsx`. It renders the real routes at the 320 px breakpoint and checks two things: that the action row wraps and can shrink (`flexShrink >= 1`), and that the app-bar theme toggle is present. Before the fix it failed (flexShrink undefined); after the fix it passes. Jest cannot lay out pixels, so the overflow itself was checked in the browser.

**Browser check after the fix:** `scrollWidth` equals `clientWidth` at every width on every route checked, with no overflow:

| Route | 320 | 375 | 768 | 1024 | 1440 |
|---|---|---|---|---|---|
| `/vendors` | 320/320 | 375/375 | 768/768 | 1024/1024 | 1440/1440 |
| `/settings` | 320/320 | 375/375 | 768/768 | 1024/1024 | 1440/1440 |
| `/vendors/CEB-VND-2026-0420` | 320/320 | 375/375 | 768/768 | 1024/1024 | 1440/1440 |
| `/vendors/CEB-VND-2026-9999` | 320/320 | 375/375 | 768/768 | 1024/1024 | 1440/1440 |

The theme quick toggle is reachable at every width: `appbar-theme-toggle` below 1024 px and `topbar-theme-toggle` at 1024 px and above, always inside the viewport. At 320 px, "Import Google XLS" and "Export Print Batch" stack on two lines under the breadcrumb.

---

## BUG-2: Checkbox state not exposed to assistive tech on web (Major, AC26/AC38)

**Status:** FIXED

**Reproduced:** yes. On `/vendors`, none of the five `role="checkbox"` elements had an `aria-checked` attribute (the value was `null`), before or after toggling a row.

**Root cause:** `Checkbox` passed its state only through `accessibilityState={{ checked }}`. react-native-web does not turn `accessibilityState.checked` into `aria-checked`, so the DOM never got the state. `SegmentedControl` had already hit this for radios and fixed it with the `ariaChecked()` helper, but `Checkbox` was not using it, and the helper only took booleans.

**Files changed:**
- `packages/ui/src/SegmentedControl/a11y.ts`: widened `ariaChecked` to accept and return `boolean | 'mixed'` (the doc comment now mentions checkboxes too). Existing callers are unaffected.
- `packages/ui/src/Checkbox/Checkbox.tsx`: spreads `{...ariaChecked(checked)}` onto the `Pressable`. On web this sets `aria-checked` to `true`, `false` or `mixed`. On native it adds nothing, and `accessibilityState` stays as before.

**Regression test:** `packages/ui/src/__tests__/Checkbox.a11y.test.tsx`. Under Jest, native RN's `Pressable` folds `aria-checked` into `accessibilityState` and drops the prop, whereas react-native-web forwards it to the DOM. The test therefore renders `Pressable` as a pass-through host element to see exactly what Checkbox gives it. Under `Platform.OS = 'web'` it expects `aria-checked` equal to true, false and 'mixed' (3 cases). On native it expects `accessibilityState.checked` and no `aria-checked`. I confirmed it against the original `Checkbox.tsx`: 3 failed, 1 passed. With the fix: 4 passed.

**Browser check after the fix:** on first load, all five checkboxes had `aria-checked="false"`. After ticking "Select Marisol Villanueva", "Select all rows" was `mixed`, Marisol was `true` and the others were `false`.

---

## BUG-3: Empty document title (Minor, AC38)

**Status:** FIXED

**Reproduced:** yes. `document.title` was `""` on `/login`, `/vendors`, `/settings` and `/vendors/[id]`.

**Root cause:** no screen set a title. The portal layouts render through `Slot` (`PortalNavigator`), not a `Stack`, so a Stack `title` option would not apply. Nothing used `expo-router/head` either.

**Files changed:**
- `src/components/DocumentTitle/DocumentTitle.tsx` and `index.ts` (new): `<DocumentTitle title="X" />` renders `<Head><title>X — CityPass Cebu</title></Head>` from `expo-router/head`. That module exists in the installed expo-router 58.0.32, and the router entry already wraps the app in `Head.Provider`. The component returns `null` on native, because there `Head` registers iOS Handoff activities, which this fix should not add.
- `src/screens/shared/Login/LoginScreen.tsx`: "Sign in — CityPass Cebu".
- `src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx`: "Vendor Registration — CityPass Cebu".
- `src/screens/vendors/VendorPass/VendorPassScreen.tsx`: "\<Vendor name\> — Pass — CityPass Cebu" when the vendor is found, "Vendor not found — CityPass Cebu" when it is missing, and "Vendor pass — CityPass Cebu" while loading or after a load error.
- `src/screens/shared/Settings/SettingsScreen.tsx`: "Settings — CityPass Cebu".

**Regression test:** `src/navigations/__tests__/document-title.test.tsx`. It renders the real routes with `Platform.OS = 'web'` and mocks `expo-router/head` to record the `<title>` it receives. It checks `/login`, `/vendors`, `/vendors/CEB-VND-2026-0420` ("Elena Magbanua — Pass — CityPass Cebu"), `/vendors/CEB-VND-2026-9999` and `/settings`. Before the fix: 5 of 5 failed (no title). After: 5 of 5 pass.

**Browser check after the fix:** every route above, at all five widths, gets the expected `document.title` within about 0.4–1.0 s of a full page load, once the session is restored.

---

## Regression check

- **Dependents checked:**
  - `Checkbox` is used by `BatchQueue` and `BatchQueueRow`.
  - `ariaChecked` is also used by `SegmentedControl`; only its type was widened, and the `SegmentedControl.test.tsx` helper tests still pass.
  - `TopBar` is used by `PortalNavigator` on `/vendors`, `/vendors/[id]` and `/settings`, all checked in the browser at 320–1440 px.
  - `DocumentTitle` renders nothing on native, so native screens are unchanged.
- **Maestro flows:** not run. This QA pass is web-only by request, and the Maestro flows drive the native app.

## Results (all run in this cycle, from `citypass-portal/`)

| Check | Command | Exit | Result |
|---|---|---|---|
| Unit / component tests | `npm test` | 0 | 34 suites passed, 263 tests passed (3 new suites, 11 new tests) |
| Typecheck | `npx tsc --noEmit` | 0 | no errors |
| Lint | `npx expo lint` | 0 | no errors or warnings |
| Web export | `npx expo export --platform web --output-dir <scratch dir>` | 0 | export completed (output written outside the repo) |

New regressions: none.
