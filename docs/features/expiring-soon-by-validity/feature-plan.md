# Feature plan: expiring-soon-by-validity (2026-12-11)

## Request
"if more than 1 month expiration date, then less than 10 will show the expiring soon. if the ID issued only for 10 days then 3 days will show the expiring soon"

## Rule
Validity = days from the issue date (Manila/local date of `issuedAt`; today for a vendor not yet issued) to the expiry date.
- Validity more than 30 days: "Expiring soon" when 10 or fewer days are left.
- Validity 30 days or less: "Expiring soon" when 30% of the validity (rounded, at least 1 day) or fewer days are left; 10-day ID: 3 days. Never more than 10.
- Past the expiry date: "Expired" (unchanged). Replaces the fixed 60-day window.

## Steps
1. `src/utils/expiry.ts`: `expiringSoonDays(validityDays)`, `getExpiryStatus(expiryDate, today, issuedAt?)`.
2. Pass `issuedAt` from the queue rows, the pass view and the registration preview; the add dialog uses today.
3. Tests for the rule and the callers.

## Acceptance criteria
- **AC1** 1-year ID: Active with 11 days left, Expiring soon with 10, Expired after the date.
- **AC2** 10-day ID: Active with 4 days left, Expiring soon with 3.
- **AC3** 30-day ID: Expiring soon from 9 days left; 31-day ID from 10.
- **AC4** Queue badge, card preview status and Profile & QR Pass view all use the same rule.
- **AC5** A new vendor in the add dialog uses today as the issue date.
