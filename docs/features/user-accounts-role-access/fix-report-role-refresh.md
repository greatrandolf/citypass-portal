# Fix report: stale roles after a role change (restored session)

Status: FIXED

## Defect

When an admin changes a user's roles (custom claims) through the CLI or the User Accounts screen, a user who is already signed in keeps the old roles, even after a reload. In production, a newly granted Super Admin reloaded and was still sent from /accounts to /home.

## Root cause

The portal doesn't read roles from the token on the client. `restoreSession()` in `src/services/auth.firebase.ts` builds the session from the `getOfficerProfile` callable. The backend's `requireStaff` (`citypass-backend/functions/src/lib/auth.ts`) takes the roles from the claims of the ID token that comes with the call, intersected with `officers/{uid}.roles`. On restore, the Firebase SDK sends the persisted cached ID token, which stays valid for up to an hour and survives reloads. So the claims it carries are the ones from before the role change.

The only forced refresh was in `profileFor()`, and it runs only when the callable returns `permission-denied`/`unauthenticated`. A user who already had some staff role (for example `officer`) never gets that response. So that user was never refreshed and kept the old roles until the token expired on its own.

## Fix

In `src/services/auth.firebase.ts`, `restoreSession()` now calls `user.getIdTokenResult(true)` once when a persisted user is restored. This happens before `buildSession()` loads the profile, so the roles come from the fresh claims.

- **Offline or refresh failure:** the error is swallowed (`.catch(() => undefined)`), and the session is built from the cached token as before. There is no sign-out and nothing blocks.
- **Disabled or deleted user:** the code adds no new handling. A refresh failure falls through to the same profile load and the existing `not-authorized` / sign-out path.
- **Loading state:** the refresh runs inside `restoreSession()`, which `AuthProvider` (`src/hooks/use-auth.tsx`) already awaits while `status === 'restoring'`. So the wrong screen does not flash.
- **Fresh sign-in:** `signIn()` is unchanged, so there is no second refresh. `onSessionChange()` (another tab signing in) is also unchanged.
- The existing "PERMISSION_DENIED → refresh once" logic in `profileFor()` is kept as it was.

Diff (the only source change):

```ts
        const user = await firstAuthState(auth);
+       if (user) {
+         // ...refresh it once. On failure (e.g. offline) keep the cached token; ...
+         await user.getIdTokenResult(true).catch(() => undefined);
+       }
        current = user ? await buildSession(auth, user) : null;
```

## Files changed

- `src/services/auth.firebase.ts`: one forced token refresh in `restoreSession()`.
- `src/services/__tests__/auth.firebase.test.ts`: the `user()` mock now has `getIdTokenResult`, and a new `describe` block adds 4 tests.

## Regression tests

These are in the `restore refreshes the ID token once so role changes apply on reload` block of `src/services/__tests__/auth.firebase.test.ts`. The mocked `getOfficerProfile` returns the roles in the user's current token, just as the backend does.

| Test | Before fix | After fix |
|---|---|---|
| Cached claims `{officer}`; the forced refresh returns `admin` + `superAdmin`. The session roles include both, `getIdTokenResult` is called once with `true`, and that happens before the profile load | FAIL (roles `['officer']`) | PASS |
| Offline: the refresh rejects with `auth/network-request-failed`. The session resolves with the cached roles `['officer']` and there is no sign-out | FAIL (no refresh attempted) | PASS |
| Disabled user: the refresh rejects with `auth/user-disabled` and the profile is denied. Restore still gives `not-authorized` plus a sign-out (existing behavior) | PASS (guard) | PASS |
| Fresh sign-in does not call `getIdTokenResult` or `getIdToken(true)` | PASS (guard) | PASS |

To check the before/after results, I swapped the original `auth.firebase.ts` back in: 2 failed and 20 passed. With the fix: 22 of 22 passed.

## Commands (run from `citypass-portal/`, this cycle)

| Check | Command | Exit | Result |
|---|---|---|---|
| Unit / component tests | `npx jest` | 0 | 59 of 59 suites, 561 of 561 tests passed |
| Typecheck | `npx tsc --noEmit` | 0 | clean |
| Lint | `npx expo lint` | 0 | clean |

## Side effects checked

- `restoreSession` has one caller, `AuthProvider` in `src/hooks/use-auth.tsx`. Its contract is unchanged. The Jest fake (`jest/fakes/auth.ts`) implements the interface and needs no change.
- `signIn` and `onSessionChange` are unchanged.
- No backend or `citypass/` changes. Nothing was deployed or committed.

## Not verified

There was no end-to-end check in the browser against real Firebase: changing claims on a live account and then reloading. That needs a real or emulator account whose claims are changed between sign-in and reload. It is a recommended check in UI QA.
