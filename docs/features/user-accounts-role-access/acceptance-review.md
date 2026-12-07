# Acceptance review: user-accounts-role-access (UA1–UA33 + Amendment A UA34–UA56)

**Verdict: PASS.** All 56 criteria are MET in this cycle. There are no critical or major defects.

The acceptance-reviewer agent ran this review and returned it as text (its harness does not write report files). The orchestrator saved it here. The per-criterion evidence table is shortened to verdicts; the defects are kept in full.

## Checks run in this cycle (by the reviewer)
| Package | Command | Result |
|---|---|---|
| citypass-backend/functions | `npm run lint`, `npm run build` | exit 0 |
| | `npm test` | 17 files, 290 tests passed |
| | `npm run test:emulator` | 21 files, 456 tests passed (offset ports) |
| | UA36/UA37 on isolated `demo-citypass` emulators | passed (dry run byte-identical; `--apply` works and is safe to rerun) |
| citypass-portal | `npx jest` | 59 suites, 557 tests passed (`native` + `web-router`) |
| | `npx tsc --noEmit`, `npx expo lint`, web export | exit 0 |
| | `npx expo-doctor` | 19/20: existing SDK patch drift only |
| citypass (Verifier) | `npx jest` | 38 suites, 404 tests passed |
| | `npx tsc --noEmit`, `npx expo lint` | exit 0 |
| | `npx expo-doctor` | 19/20: same drift |

Other checks: only the initial commit exists, there is no `.only`/`.skip`, `console.log` or `any`, and the secrets files are gitignored.

## Criteria
- UA1–UA33: MET (UA5, UA17 and UA22 superseded parts are covered by UA40/43, UA47–49 and UA54). UA23 was partly inferred and was then confirmed at 375 px in light mode (ui-test-report, cycle 2 addendum).
- UA34–UA56: MET. UA36 and UA37 were verified by the reviewer on isolated emulators. UA54 (BUG-1) was verified by the router test, the recorded red run, and the cycle 2 browser check.

## Review findings
- **Server-side scope:** all five account callables use `requireAccountManager`. Scope is read inside the writing transaction, and the create scope check runs before any Auth side effect.
- **Super Admin:** "expanded or nothing". A bare `superAdmin` claim grants no module access, no rules access and no account management.
- **Secrets:** tokens are stored as SHA-256 only. PINs use scrypt (N=2^14, 16-byte salt) with `timingSafeEqual`, and lockout is transactional. Nothing sensitive is logged.
- **Rules:** `activationTokens` and `staffDevices` are denied to all clients.
- **Migration:** dry run by default, safe to rerun, with an emulator/`--live` guard.
- **Backward compatibility:** legacy officers and inspectors are unaffected (UA1).

## Defects (none critical or major)
1. [minor] `functions/src/accounts/redeem-activation-mobile.ts:39-58`: the token is consumed and the device enrolled before `createCustomToken`. If minting fails (for example, the prod IAM `signBlob` permission is missing), the account needs a new activation. The web path rolls back; this one doesn't. Fix: mint before commit, or revoke the device and restore the token on failure.
2. [minor] `update-account.ts:56-59` (also `create-account.ts:76`, `set-account-active.ts:56-63`): claims are synced after the transaction from that call's own result. Concurrent admin edits can leave the claims stale. Callables and Firestore are protected by the doc intersection; Storage trusts claims only. Fix: re-read the doc after the commit before setting claims.
3. [minor] `lib/auth.ts:73` + `lib/account-scope.ts:21`: a partially expanded `{superAdmin, admin}` account (for example, from a console edit) gets full Super Admin account management. Fix: require every `ACCOUNT_ROLES` entry for super scope, or document it.
4. [minor] `scripts/migrate-admin-tiers.ts:53-56`: the re-expand pass checks doc roles only, not Auth claims, so a partial claims write is never repaired. It fails safe.
5. [minor] `scripts/grant-officer.ts:70-81`: claims are built from existing claims plus the granted role rather than the doc roles. On a deactivated account it sets doc `active: true` while Auth stays disabled. Fix: refuse or warn on inactive docs, and use `claimsForAccount`.
6. [minor] `AccountFormDialog.tsx:56-65`: the edit dialog always sends `roles`, so a legacy account with no roles can't be renamed without assigning roles. Fix: omit `roles` when unchanged.
7. [minor] `read-activation-hash.web.ts:12`: the raw token stays in module memory for the tab's lifetime after redeem. Harmless, but the token outlives its use. Fix: clear the cache after redeem or sign-in.
8. [minor] `not-found` is checked before scope (`update-account.ts:31`, `set-account-active.ts:33`, `regenerate-activation.ts:25`), so a scoped Admin can probe whether a uid exists. Accepted under AQ4.
9. [minor, evidence gap → closed] UA23 at 375 px in light mode was not measured. The orchestrator measured it after the review: no overflow, and the QR is visible.
10. [nit] `RoleChecklist.tsx:8-10` imports role types from both `@/services` and `@/services/auth`.
