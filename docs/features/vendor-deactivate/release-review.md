# Release review: vendor-deactivate (2026-12-11): RELEASE READY

Gates this cycle: portal native 1201/1201, web-router 19/19, tsc, lint exit 0; backend 568 tests, build OK. AC1–AC8 met; minor defects 1–2 fixed; defect 3 (test for preview Print block) non-blocking follow-up. No debug code, secrets or focused/skipped tests.
Deploy: backend `setVendorStatus` and the portal together (staging, then prod + EAS), only when asked.

## Final spec (AC1–AC8, AC11, AC12, AC14), 2026-12-11: RELEASE READY
Gates this cycle: portal native 1204/1204, web-router 19/19, tsc, lint; backend 568/568, build. Acceptance cycle 3 PASS; cycle-3 comments fixed. No debug code, secrets or focused/skipped tests.
Non-blocking: no test yet for the preview Print block on a deactivated vendor. Deploy backend `setVendorStatus` and the portal together, only when asked.

## Through Amendment F (AC1–AC19), 2026-12-11: RELEASE READY
Gates this cycle: portal native 1234/1234, web-router 23/23, tsc, lint; backend 578/578, build, lint. Acceptance cycles 4 and 5 PASS. UI retests through F part 2 PASS. No debug code, secrets or focused/skipped tests.
Follow-ups (non-blocking): tests for Export + queueStatus, unmount with a pending close timer, and the preview Print block; the preview may show a vendor hidden by the status filter (same as the association filter).
Deploy the backend (setVendorStatus, guarded updateVendor / regenerateVendorQr / setVendorPhoto) together with the portal, only when asked. Commit only this feature's files.
