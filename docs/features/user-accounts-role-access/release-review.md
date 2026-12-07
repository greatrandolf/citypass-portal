# Release review: user-accounts-role-access

**Verdict: RELEASE READY.** Merging is safe. Production rollout is gated on D1–D4 below.

The release-reviewer agent ran every check itself in this cycle and returned the report as text; the orchestrator saved it here, condensed.

## Checks run in this cycle
| Check | Result |
|---|---|
| Backend `npm run lint`, `npm run build` | exit 0 |
| Backend `npm test` | 290/290 passed |
| Backend `npm run test:emulator` | 21 files, 456/456 passed |
| Portal `npx jest` | 59 suites, 557/557 passed |
| Verifier `npx jest` | 38 suites, 404/404 passed |
| `npx tsc --noEmit`, `npx expo lint` (portal and Verifier) | exit 0 |
| Acceptance review | PASS, 56/56 MET, 0 critical/major |
| UI test report | no open bugs (BUG-1 fixed and retested) |
| Diff hygiene | clean: no debug code, `.only`/`.skip` or secrets; native dirs are CNG output, untouched |

`expo export` and `expo-doctor` were not re-run this cycle (the acceptance review recorded OK and 19/20 respectively).

## Open defects (all minor; none blocks the merge)
1. **[minor, gates the deploy]** `redeem-activation-mobile.ts:39-58`: the transaction burns the token, **revokes the account's existing phones** and creates a device, and only then mints the custom token. If minting fails (for example, IAM Token Creator is missing), the token is lost, any working phone is revoked, and an orphaned device is left behind. The web path compensates; mobile does not, and there is no test for this. Fix: mint first (only the uid is needed), or compensate on failure, and add a test with a stubbed `createCustomToken` that throws.
2–8. As listed in acceptance-review.md. Hardening fixes 2, 3 and 5 are recommended before relying on scoped Admins and CLI operations in production.
9. Closed (375 px light-mode check done).
10. Nit: duplicate role-type imports.

## Deploy prerequisites (do not deploy until met)
- **D1.** Enable the IAM Service Account Credentials API and grant the functions' runtime service account `roles/iam.serviceAccountTokenCreator` on itself. Verify the binding before any real activation link is issued (see defect 1).
- **D2.** Deploy backend + portal + migration as one unit: rules, indexes, storage, functions and the new portal build together. Then `migrate-admin-tiers -- --live` (dry run, review the list), then `-- --apply --live`. Bootstrap at least one `--role superAdmin`. Promoted users must sign out and in again.
- **D3.** The Verifier needs a new native build (EAS) for `expo-secure-store`. The current APK and OTA cannot deliver it, because `app.json` has no updates/runtimeVersion. Add a release note to `citypass/README.md`.
- **D4.** Run a device smoke test on that build before rollout: activation QR scan, create a PIN, PIN sign-in, lockout, and "Remove this account from this phone".
- **Other:** no App Check or IP rate limit on the public callables (accepted follow-up).
