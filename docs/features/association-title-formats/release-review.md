# Release review — association-title-formats (2026-12-11): RELEASE READY
Gates this cycle: portal native 1275/1275, web-router 23/23, tsc, lint; backend 634/634, build, lint. Acceptance cycle 2 PASS (AC1–AC9). No debug code, secrets or focused/skipped tests.
Deploy: backend issueVendor, updateVendor, importVendors (the only users of the association-code check; no street-sweeper functions) + portal.
Low, open: dashless text dates ("15JAN2024") pass as one-word codes; month-only codes need "(CODE) NAME".
