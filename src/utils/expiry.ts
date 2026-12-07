import { daysFromToday } from '@/utils/dates';

export type ExpiryStatus = 'active' | 'expiring-soon' | 'expired';

/** Expiry within this many days (inclusive) counts as "expiring soon". */
export const EXPIRING_SOON_DAYS = 60;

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

/** Returns the accreditation status for an expiry date, or null if the date is invalid. */
export function getExpiryStatus(expiryDate: string, today: Date): ExpiryStatus | null {
  const days = daysFromToday(expiryDate, today);
  if (days === null) return null;
  if (days < 0) return 'expired';
  if (days <= EXPIRING_SOON_DAYS) return 'expiring-soon';
  return 'active';
}
