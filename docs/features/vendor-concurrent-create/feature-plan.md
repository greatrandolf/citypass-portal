# Feature plan: vendor-concurrent-create

## Request
Check that officers creating vendors at the same moment from different browsers each get a unique vendor ID and QR token, and fix any failures. Emulator runs this cycle: 5/5, 17/20 and 7/50 parallel `issueVendor` calls succeeded. Every failure was `10 ABORTED: Transaction lock timeout` on `counters/vendor-{year}`, and the client saw it as `500 internal`. The IDs that were created were unique and gap-free, so the bug is lost creates. IDs were never wrong.

## Open questions
- None that block this. The budget values (about 20 s total, base backoff about 50 ms) are tunable defaults.

## Architecture notes
- Reuses: `issueVendors` single transaction (store.ts), `callable()` wrapper, `toVendorError`/`VendorError`, `useNextVendorIdQuery`, `storeVendors` invalidation.
- New: `citypass-backend/functions/src/lib/tx-retry.ts` (a retry helper that is pure and can be tested), `test/unit/tx-retry.test.ts`, `test/emulator/vendors-concurrency.test.ts`.
- Already true (verified): the success banner uses the server-returned `vendor.id` (VendorRegistrationScreen.tsx:194). `storeVendors` invalidates `vendorKeys.all` after each save, which includes the next-ID preview. React Query's default `refetchOnWindowFocus` is on, with no `staleTime` override for next-id. Not yet true: the `next-vendor-id` chip (RegistrationForm.tsx:99-104) is not labelled as a preview, and the preview is never refreshed on an interval.

## Affected areas
- Screens: VendorRegistrationScreen (preview refresh), RegistrationForm (preview label).
- Components: none new.
- Hooks / services / types: `use-vendors.ts` (`useNextVendorIdQuery` refetch options), `services/vendors.ts` (new `VendorErrorCode` `'busy'` and its message), `services/firebase/errors.ts` (`toVendorError` maps `aborted` to `busy`).
- Navigation: none.
- APIs: `issueVendor`, `importVendors` (both through `issueVendors`). The callable contract does not change, apart from the new `aborted` error code.

## Dependencies and risks
- Packages: none. Native / dev build needed: no. No Expo API is touched.
- Risks: retries add latency under load, so the budget must stay well under the callable timeout (default 60 s). A large import holds the counter longer and can starve manual creates, which then get the clean `busy` error. The emulator's locking is stricter than production, so the emulator results are a worst case. Do not use `unavailable` for the busy case: the client SDK already uses it for network failure (errors.ts:39).

## Implementation steps
1. Backend: add `lib/tx-retry.ts` with `runWithContention(fn, { budgetMs, baseMs, maxMs, random, sleep, now })`. It retries only on contention errors (gRPC code 10 / `ABORTED` / "lock timeout") with full-jitter exponential backoff. When the budget runs out it throws `HttpsError("aborted", "Many vendors are being registered right now. Please try again.")`. Any other error is rethrown unchanged. `random`, `sleep` and `now` are injected so tests can control them.
2. Backend: in `store.ts`, wrap `db.runTransaction(...)` in `runWithContention` and pass `{ maxAttempts: 10 }` to `runTransaction`. Keep all reads (counter, duplicate queries) and writes in the one transaction. Every retry runs the whole transaction again.
3. Backend unit tests (`test/unit/tx-retry.test.ts`): (a) succeeds after N ABORTED failures, (b) backoff delays grow and are jittered, (c) when the budget runs out it throws HttpsError `aborted` with the message, (d) non-contention errors and HttpsErrors pass through on the first call.
4. Backend emulator test (`test/emulator/vendors-concurrency.test.ts`): run 30 and 50 parallel `issueVendor` calls, then two parallel calls with the same name and association, then an `importVendors` call (≥ 20 rows) in parallel with 10 manual creates. Assert the outcomes listed in AC1–AC3.
5. Portal: add `'busy'` to `VendorErrorCode` with the message above, and map `aborted` to it in `toVendorError`. Add a test case in `src/services/__tests__/firebase-errors.test.ts`.
6. Portal: in `useNextVendorIdQuery`, set `refetchOnWindowFocus: true` explicitly and `refetchInterval: 30_000`. Also refetch next-id when a create fails with `busy` or `duplicate`.
7. Portal: label the chip as a preview (visible text "Next ID (preview)", plus accessibilityLabel `Next vendor ID preview …`). Keep `testID="next-vendor-id"`.
8. Portal screen test (`VendorRegistrationScreen.test.tsx`): (a) a `busy` error shows its message in the form and keeps every entered value, and pressing Save again resubmits; (b) when the server returns an ID different from the preview, the success banner and the queue row show the server ID.
9. Browser check (web, Playwright or manual, against the emulators): two browser contexts signed in as officers save different vendors at the same moment. Record the result in ui-test-report.md.

## Acceptance criteria
- AC1: Given the emulators, when 30 and then 50 parallel `issueVendor` calls run, then each call either creates a vendor or fails with HttpsError `aborted` and the busy message. No call returns `internal`/500. The target is 100% created at N=30.
- AC2: After the AC1 runs, the created vendor IDs are unique and contiguous (no gaps), the QR tokens are unique, and `counters/vendor-{year}.last` equals the highest sequence.
- AC3: Given two parallel `issueVendor` calls with the same name, association and birth date, then exactly one vendor is created and the other call fails with `already-exists`.
- AC4: Given an `importVendors` call running in parallel with manual creates, then no vendor ID is duplicated, AC2 holds over the union of the vendors, and no call returns `internal`.
- AC5: Unit tests cover the retry success, the backoff/jitter, budget exhaustion mapped to `aborted`, and passthrough of other errors. The portal test maps `functions/aborted` to VendorError `busy`.
- AC6: Given the add-vendor form when the server returns `aborted`, then the form shows "Many vendors are being registered right now. Please try again." and keeps all fields and the photo, and Save works again.
- AC7: Given two browser contexts that saved at the same moment, then each success banner and queue row shows a different ID, and each matches the server's ID.
- AC8: The next-ID chip reads as a preview, and it refreshes after a save, on window focus, and every 30 s.
- AC9: Every gate passes. Portal: `npx jest` (native and web-router projects), `npx tsc --noEmit`, `npx expo lint`. Backend: `npm test`, `npm run build`, `npm run lint`.

## Alternatives considered
- Cloud Tasks / queue for creates: rejected. The transaction already serializes allocation on the counter doc, so IDs cannot collide. A queue would make the callable asynchronous (no ID in the response) and add infrastructure. Retrying the contended transaction fixes the actual failure.
- Sharded or pre-allocated counters: rejected. They break gap-free, ordered IDs, and the duplicate check would leave the transaction.

## Expected changed files
- citypass-backend/functions/src/lib/tx-retry.ts (new)
- citypass-backend/functions/src/vendors/store.ts
- citypass-backend/functions/test/unit/tx-retry.test.ts (new)
- citypass-backend/functions/test/emulator/vendors-concurrency.test.ts (new)
- citypass-portal/src/services/vendors.ts
- citypass-portal/src/services/firebase/errors.ts
- citypass-portal/src/services/__tests__/firebase-errors.test.ts
- citypass-portal/src/hooks/use-vendors.ts
- citypass-portal/src/screens/vendors/VendorRegistration/RegistrationForm/RegistrationForm.tsx
- citypass-portal/src/screens/vendors/VendorRegistration/VendorRegistrationScreen.tsx (only if the refetch-on-error is wired here)
- citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx
