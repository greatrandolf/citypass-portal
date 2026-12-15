# Acceptance review — association-title-formats

## Cycle 1 (2026-12-11): FAIL
Gates: portal native 1274/1274, web-router 23/23, tsc, lint; backend 633/633, build, lint. AC1, AC3–AC9 MET.
Defects:
1. Medium (AC2) — `parseOneWordTitle` accepts dates typed as text ("15-JAN-2024", "JAN-2024", "DEC-11-2026") as a one-word code, so a sheet with such a cell above the header imports under a fake association.
2. Low — backend `readAssociations` keeps the first entry for a repeated code, so a code-only name sent first beats a real name sent later (the portal already de-duplicates).

## Cycle 2 (2026-12-11): PASS
Gates: portal native 1275/1275, web-router 23/23, tsc, lint; backend 634/634, build, lint. AC1–AC9 MET. Defects 1–2 FIXED (dashed dates and bare month names rejected as one-word titles; a real name beats a code-only entry in readAssociations).
Low, non-blocking: dashless text dates such as "15JAN2024" would still pass as a one-word code; codes made only of month + digits (MAR-1) or a bare month (MAY) need the "(CODE) NAME" form.
