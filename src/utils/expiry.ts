import { daysFromToday } from '@/utils/dates';

export type ExpiryStatus = 'active' | 'expiring-soon' | 'expired';

/** An ID valid for more than this many days is "expiring soon" in its last `EXPIRING_SOON_MAX_DAYS`. */
export const LONG_VALIDITY_DAYS = 30;
/** "Expiring soon" window for long IDs, and the cap for short ones (days left, inclusive). */
export const EXPIRING_SOON_MAX_DAYS = 10;
/** Short IDs (30 days or less) are "expiring soon" in the last 30% of their validity (10 days -> 3). */
export const SHORT_VALIDITY_SOON_SHARE = 0.3;

/**
 * Days left (inclusive) from which an ID valid for `validityDays` (issue date to expiry date) counts
 * as "expiring soon": 10 for more than a month, otherwise 30% of the validity (at least 1, at most 10).
 */
export function expiringSoonDays(validityDays: number): number {
  if (validityDays > LONG_VALIDITY_DAYS) return EXPIRING_SOON_MAX_DAYS;
  return Math.min(EXPIRING_SOON_MAX_DAYS, Math.max(1, Math.round(validityDays * SHORT_VALIDITY_SOON_SHARE)));
}

export const EXPIRY_STATUS_LABEL: Record<ExpiryStatus, string> = {
  active: 'Active',
  'expiring-soon': 'Expiring Soon',
  expired: 'Expired',
};

/** Short inline label used next to dates in the queue (sentence case). */
export const EXPIRY_INLINE_LABEL: Record<Exclude<ExpiryStatus, 'active'>, string> = {
  'expiring-soon': 'Expiring soon',
  expired: 'Expired',
};

/**
 * Returns the accreditation status for an expiry date, or null if the date is invalid. `issuedAt`
 * (ISO timestamp) sets the validity the "expiring soon" window depends on; a vendor not yet issued
 * (no `issuedAt`, or an invalid one) counts from `today`.
 */
export function getExpiryStatus(expiryDate: string, today: Date, issuedAt?: string | null): ExpiryStatus | null {
  const days = daysFromToday(expiryDate, today);
  if (days === null) return null;
  if (days < 0) return 'expired';
  const issued = issuedAt ? new Date(issuedAt) : null;
  const validity = (issued && !Number.isNaN(issued.getTime()) ? daysFromToday(expiryDate, issued) : null) ?? days;
  if (days <= expiringSoonDays(validity)) return 'expiring-soon';
  return 'active';
}
