# Acceptance review — vendor-concurrent-create

## Cycle 1 (2026-12-11): FAIL
Gates: portal native 1241/1241, web-router 23/23, tsc, lint; backend 592/592, build, lint; emulator suite (offset ports) 826 tests incl. vendors-concurrency.
AC1–AC9 MET (AC1 note: on the emulator 100% is not reached at N=30 — QA 9/30, dev 30/30 — but every non-created call is the clean `aborted` busy error).
Defects:
1. High — importVendors has the 60 s default timeout (no timeoutSeconds anywhere) but up to 5 chunks × 30 s budget; a contended import can time out after committing some chunks and show "Something went wrong".
2. Medium — issueVendor worst case ≈ 30 s budget + ≤25.6 s jittered backoff + one attempt ≈ 56 s+, not "well under" 60 s; a timeout after commit would report an error for a created vendor.
3. Low — cc-form.png shows the preview chip still loading ("…"), not 0540.
4. Low — the emulator AC1 test only asserts created > 0.

## Cycle 2 (2026-12-11): FAIL
Gates: backend 600/600, build, lint, emulator 834/834; portal native 1241/1241, web-router 23/23, tsc, lint. AC1–AC9 MET. Timing math verified against @google-cloud/firestore 9.4.1 (max SDK sleep 5.06 s at 5 attempts). D2, D3 FIXED.
Defects:
1. Major (D1 end to end) — portal `httpsCallable` has the 70 s client default, but a contended import can run ~130–170 s; the client gets `deadline-exceeded` → "Something went wrong" while the server keeps committing. Fix: importVendors client timeout ≥ 310 s (or keep the server deadline < ~60 s); map `deadline-exceeded` to a "some rows may have been saved" message.
2. Minor (D4) — the emulator test no longer asserts any creates; assert created ≥ 1 per N.
3. Minor — busy-skipped import rows are only counted inside the collapsed details; add "N not imported — busy, import again" to the summary.

## Cycle 3 (2026-12-11): PASS
Gates: portal native 1245/1245, web-router 23/23, tsc, lint; backend 600/600, build, lint, emulator 834/834. AC1–AC9 MET; cycle-2 defects 1–3 FIXED (import client timeout 310 s + import-timeout message; created ≥ 1 per N; busy count in the summary).
Non-blocking: N1 busy rows matched by reason text (portal BUSY_SKIP_REASON = backend BUSY_REASON); N2 rows saved before an import timeout appear in the list only after a refetch.
