/**
 * Where a vendor's map pin came from (ci-location-verification): verified on site by an inspector
 * (CityPass Verifier's CI Location tab), set in the portal, or no pin. Pure.
 */
import type { Vendor, VendorLocationVerification } from '@/services/vendors';
import { parseBusinessLocation } from '@/utils/business-location';

export type LocationSource = 'on-site' | 'portal' | 'none';

/** "on-site" with a pin and a verification, "portal" for a pin without one, "none" without a pin. */
export function locationSource(vendor: Pick<Vendor, 'businessLocation' | 'locationVerification'>): LocationSource {
  if (!parseBusinessLocation(vendor.businessLocation)) return 'none';
  return vendor.locationVerification ? 'on-site' : 'portal';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** An ISO timestamp as "14 Dec 2026" (Asia/Manila); null when invalid. */
export function verifiedDate(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms + MANILA_OFFSET_MS);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Verified on site by Ana Cruz · 14 Dec 2026 · ±12 m" (the accuracy rounded up). */
export function verifiedText(v: Pick<VendorLocationVerification, 'byName' | 'at' | 'accuracyM'>): string {
  const by = v.byName.trim() || 'an inspector';
  const date = verifiedDate(v.at);
  return [`Verified on site by ${by}`, ...(date ? [date] : []), `±${Math.ceil(v.accuracyM)} m`].join(' · ');
}

/** An ISO timestamp as "14 Dec 2026, 10:05 AM" (Asia/Manila); null when invalid. */
export function verifiedDateTime(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms + MANILA_OFFSET_MS);
  const hours = d.getUTCHours();
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${verifiedDate(iso)}, ${hour12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}
