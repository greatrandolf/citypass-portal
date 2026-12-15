import type { Vendor } from '@/services';
import { isLocationVerified } from '@/utils/vendor-display-status';

/**
 * The batch queue's status filter (vendor-deactivate Amendment F, ci-pending-status D10), chosen from
 * the "Vendor" column header. Active, Pending CI and Deactivated split the list into separate groups:
 * active = not deactivated and location-verified on site; pending-ci = not deactivated and not
 * verified; deactivated = `status: 'revoked'`.
 */
export type VendorStatusFilter = 'all' | 'active' | 'pending-ci' | 'deactivated';

export const ALL_STATUSES: VendorStatusFilter = 'all';

/** Menu order. */
export const VENDOR_STATUS_FILTERS: readonly VendorStatusFilter[] = ['all', 'active', 'pending-ci', 'deactivated'];

const LABELS: Record<VendorStatusFilter, string> = {
  all: 'All Vendors',
  active: 'Active Vendors',
  'pending-ci': 'Pending CI Vendors',
  deactivated: 'Deactivated Vendors',
};

/** "All Vendors", "Active Vendors", "Pending CI Vendors" or "Deactivated Vendors" (header and menu text). */
export function vendorStatusLabel(filter: VendorStatusFilter): string {
  return LABELS[filter];
}

/** The fields the filter reads; all optional (a missing `status` counts as active, no pin as unverified). */
export type StatusFilterFields = Partial<Pick<Vendor, 'status' | 'businessLocation' | 'locationVerification'>>;

/** True when the vendor is shown under `filter` (`all` matches every vendor). */
export function matchesStatus(vendor: StatusFilterFields, filter: VendorStatusFilter): boolean {
  if (filter === 'all') return true;
  if (vendor.status === 'revoked') return filter === 'deactivated';
  const verified = isLocationVerified({
    businessLocation: vendor.businessLocation ?? null,
    locationVerification: vendor.locationVerification ?? null,
  });
  if (filter === 'active') return verified;
  if (filter === 'pending-ci') return !verified;
  return false;
}
