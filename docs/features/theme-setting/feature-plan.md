# Feature plan: theme-setting

## Request
Let the user choose how the CityPass portal is displayed: **Light**, **Dark**, or **System** (follow the OS). The choice applies everywhere (login, portal shell, all screens), persists across reloads/relaunches, and is changed from a Settings screen plus a quick toggle.

## Decisions
- Preference values: `'system' | 'light' | 'dark'`. Default `'system'` (today's behavior).
- Storage key `citypass.theme-preference`: web `localStorage` (guarded for SSR, read only after hydration), native `expo-secure-store` (already installed). Lives in `src/services/preferences-storage.ts` / `.web.ts`, exported via `@/services`.
- Not tied to the signed-in officer (device preference). Survives sign-out.
- The printable ID card keeps the light palette in every mode (unchanged, AC23 of login-and-vendor-management).
- Web SSR: server and first client render stay light (current hydration rule), then the stored preference applies. A brief flash for dark-preference users on hard reload is acceptable for now; note it in the report.

## Architecture
- `src/hooks/use-theme-preference.tsx`: `ThemePreferenceProvider` + `useThemePreference()` → `{ preference, setPreference, resolved: 'light' | 'dark' }`. Loads the stored value once; `setPreference` updates state immediately and persists (errors are logged, not thrown).
- `src/hooks/use-color-scheme(.web).ts`: return the override when preference is `'light'`/`'dark'`, else the OS scheme (keep the web hydration guard). Every existing consumer (`useTheme`, `useThemeName`, `WebThemeSync`, React Navigation `ThemeProvider`, status bar) then follows automatically. Check that nothing reads `react-native`'s `useColorScheme` directly.
- Provider mounted in `src/navigations/RootNavigators/RootNavigator.tsx` above auth, so the login screen respects it.
- Native: set `StatusBar` style from the resolved scheme.
- **Settings screen** `src/screens/shared/Settings/{index.ts, styles.ts, SettingsScreen.tsx}` with an "Appearance" card: three selectable options (System / Light / Dark) shown as a radio group with icon, label and one-line description, plus a small live preview swatch. Route: `src/app/(settings)/_layout.tsx` (uses `PortalNavigator`) and `src/app/(settings)/settings.tsx` → URL `/settings`, protected like the portal (add the group to the signed-in `Stack.Protected` in `RootNavigator`).
- **Navigation:** sidebar (and nav sheet) gets a "Settings" item (icon `settings`) above the officer footer, active on `/settings` with `aria-current`.
- **Quick toggle:** an icon button in the top bar (and app bar on narrow widths) that cycles/opens the three choices; accessible name "Display mode: <current>". It must not worsen the existing top-bar overflow bug (BUG-1) — keep it icon-only.
- **Login screen:** small "Display" control (icon button with the same three choices) in a corner, so the setting is reachable before sign-in.
- Reusable `ThemeModeControl` (segmented/radio group) in `packages/ui/src/SegmentedControl/` (generic: options, value, onChange; `role="radiogroup"`, each option `role="radio"` with `aria-checked`), used by Settings; the quick toggle can use a small menu built from the same component.

## Acceptance criteria
- **TS1:** `/settings` (signed in) shows an "Appearance" section with options System, Light, Dark; exactly one is selected, exposed as a radio group with `aria-checked` on web and `accessibilityState.checked` on native.
- **TS2:** Choosing Light or Dark immediately re-themes the whole portal (sidebar, top bar, cards, inputs, banners) without reload; choosing System follows the OS setting and reacts when the OS setting changes.
- **TS3:** The preference persists across a web reload and a native relaunch, and across sign-out/sign-in; the login screen uses it.
- **TS4:** Sidebar and nav sheet show a "Settings" item that navigates to `/settings` and is marked current there. Signed-out users opening `/settings` are redirected to `/login`.
- **TS5:** The top bar/app bar quick toggle and the login-screen control change the same preference; accessible name includes the current mode; touch target ≥ 44×44; adding it creates no horizontal scroll at 1024/1440 (phone overflow is tracked as BUG-1 in the other feature).
- **TS6:** The ID card preview and print output stay in the light palette in all modes; all other colors come from theme tokens (no new hex literals outside `src/constants/theme.ts`).
- **TS7:** Unit tests for `use-theme-preference` (default system, set/persist/load, invalid stored value → system) and preferences storage (web + native with mocks); component tests for the Settings screen and `SegmentedControl` (selection, roles/states). `npm test`, `npx tsc --noEmit`, `npx expo lint` pass; web export builds.

## Out of scope
Per-officer server-stored preference, high-contrast mode, scheduling.
