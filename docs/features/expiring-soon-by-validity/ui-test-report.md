# UI test report — expiring-soon-by-validity (2026-12-11, web + emulators, synthetic vendors, removed after)
| Check | Result | Evidence |
|---|---|---|
| AC1 one-year ID, 11 days left | PASS: Active | es-queue.png |
| AC1 one-year ID, 10 days left | PASS: Expiring soon | es-queue.png |
| AC2 10-day ID, 4 days left | PASS: Active | es-queue.png |
| AC2 10-day ID, 3 days left | PASS: Expiring soon | es-queue.png |
| AC4 card preview status | PASS: "Expiring Soon" (10-day, 3 left), "Active" (1-year, 11 left) | script output |
| AC3, AC5 | PASS (unit tests) | expiry.test.ts |
Gates: native 1316/1316, web-router 24/24, tsc, lint. Reviews paused (usage limit until 2026-12-13 11:00).
