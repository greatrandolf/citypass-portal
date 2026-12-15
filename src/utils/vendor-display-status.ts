/**
 * ci-pending-status: what the portal shows as a vendor's status. A vendor is "Active" only once an
 * inspector verified its location on site (CI Location); until then a non-deactivated vendor is
 * "Pending CI". Display only: the stored `status` and every expiry rule are unchanged. Pure.
 */
import type { Vendor } from '@/services/vendors';
import { EXPIRY_STATUS_LABEL, type ExpiryStatus } from '@/utils/expiry';
import { locationSource } from '@/utils/location-source';

type LocationFields = Pick<Vendor, 'businessLocation' | 'locationVerification'>;

/** D1: the same rule as "Verified on site" (a pin plus an on-site verification). */
export function isLocationVerified(vendor: LocationFields): boolean {
  return locationSource(vendor) === 'on-site';
}

/** D2: not deactivated and not location-verified. */
export function isPendingCi(vendor: Pick<Vendor, 'status'> & LocationFields): boolean {
  return vendor.status !== 'revoked' && !isLocationVerified(vendor);
}

/** The single-status chip: the expiry status, with Active split into Pending CI / Active. */
export type CardStatus = ExpiryStatus | 'pending-ci';

/** "Pending CI" only where the chip would say Active; expiry statuses keep priority (Q2). */
export function cardStatus(expiry: ExpiryStatus | null, verified: boolean): CardStatus | null {
  return expiry === 'active' && !verified ? 'pending-ci' : expiry;
}

export const CARD_STATUS_LABEL: Record<CardStatus, string> = {
  ...EXPIRY_STATUS_LABEL,
  'pending-ci': 'Pending CI',
};
