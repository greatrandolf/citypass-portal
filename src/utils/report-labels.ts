/**
 * What the Inspection Reports screens show for each result and investigation status. The result
 * labels mirror the CityPass Verifier (`citypass/src/utils/scan-status.ts`). Colour is never the
 * only signal: every result has its own icon and text. Pure.
 */
import type { BadgeVariant } from '@packages/ui/Badge';
import type { IconName } from '@packages/ui/Icon';

import type { InvestigationStatus, ReportFieldCheck, ReportStatus, ReportSummary } from '@/services/reports';

import { formatManilaTime } from './report-groups';

export type ReportStatusContent = { label: string; title: string; icon: IconName; badge: BadgeVariant };

export const REPORT_STATUS_CONTENT: Record<ReportStatus, ReportStatusContent> = {
  'not-registered': { label: 'Not Found', title: 'Unregistered / Not Found', icon: 'gpp-bad', badge: 'error' },
  tampered: { label: 'Fake ID', title: 'Fake ID', icon: 'gpp-bad', badge: 'error' },
  'id-mismatch': { label: 'Fake ID Card', title: 'Fake ID Card', icon: 'badge', badge: 'error' },
  mismatch: { label: 'Mismatch', title: 'QR Does Not Match Record', icon: 'sync-problem', badge: 'error' },
  revoked: { label: 'Revoked', title: 'Pass Revoked', icon: 'block', badge: 'error' },
  'off-site': { label: 'Off-site', title: 'Not in designated area', icon: 'location-on', badge: 'warning' },
};

export const INVESTIGATION_CONTENT: Record<InvestigationStatus, { label: string; badge: BadgeVariant }> = {
  new: { label: 'New', badge: 'warning' },
  investigating: { label: 'Under investigation', badge: 'numeric' },
  resolved: { label: 'Resolved', badge: 'success' },
};

export const statusLabel = (status: ReportStatus) => REPORT_STATUS_CONTENT[status].label;
export const investigationLabel = (status: InvestigationStatus) => INVESTIGATION_CONTENT[status].label;

/**
 * Whose QR code / Vendor ID was checked: "QR code owner: <name>", else "Unknown vendor · <checked ID>",
 * else "Fake QR code" (no readable ID). The registered owner is not necessarily the person who
 * presented the card: on a fake card it is the vendor whose QR code was copied.
 */
export function vendorLine(report: Pick<ReportSummary, 'vendorName' | 'checkedId'>): string {
  if (report.vendorName) return `QR code owner: ${report.vendorName}`;
  if (report.checkedId) return `Unknown vendor · ${report.checkedId}`;
  return 'Fake QR code';
}

export function reporterName(report: Pick<ReportSummary, 'reporter'>): string {
  return report.reporter.name || 'Unknown inspector';
}

/** "Fake ID, Juan Test, 10:42 AM, reported by Ana Test, New". */
export function reportRowLabel(report: ReportSummary): string {
  return [
    statusLabel(report.status),
    vendorLine(report),
    formatManilaTime(report.scannedAt),
    `reported by ${reporterName(report)}`,
    investigationLabel(report.investigationStatus),
  ].join(', ');
}

/**
 * Results where the card presented did not match the QR code's registered owner, so the person
 * presenting it may be using someone else's QR code. Shown on the detail so an officer does not
 * read the owner as the suspect.
 */
export function ownerCaution(status: ReportStatus): string | null {
  return status === 'id-mismatch' || status === 'mismatch'
    ? "The card shown did not match this QR code's registered owner. The person who presented it may not be the owner: check the photo for the name printed on the card."
    : null;
}

export const METHOD_LABELS: Record<'qr' | 'manual', string> = { qr: 'QR scan', manual: 'Typed Vendor ID' };

const FIELD_LABELS: Record<string, string> = {
  vendorId: 'Vendor ID',
  fullName: 'Name',
  associationName: 'Association',
  businessType: 'Type of business',
  expiryDate: 'Expiry date',
};

const CHECK_LABELS: Record<ReportFieldCheck['status'], string> = {
  match: 'Matches',
  mismatch: 'Does not match',
  unread: 'Could not be read',
};

/** "Vendor ID: Does not match" (text, never colour only). */
export function fieldCheckText(check: ReportFieldCheck): string {
  return `${FIELD_LABELS[check.field] ?? check.field}: ${CHECK_LABELS[check.status] ?? check.status}`;
}

/** The status changes an officer can make from `current` (D4). */
export type InvestigationAction = { to: InvestigationStatus; label: string };

export function investigationActions(current: InvestigationStatus): InvestigationAction[] {
  switch (current) {
    case 'new':
      return [
        { to: 'investigating', label: 'Mark under investigation' },
        { to: 'resolved', label: 'Resolve' },
      ];
    case 'investigating':
      return [{ to: 'resolved', label: 'Resolve' }];
    case 'resolved':
      return [{ to: 'investigating', label: 'Reopen' }];
  }
}

/** "New → Under investigation", or "Note" for a note-only entry. */
export function transitionText(from: InvestigationStatus | null, to: InvestigationStatus | null): string {
  if (!from || !to) return 'Note';
  return `${investigationLabel(from)} → ${investigationLabel(to)}`;
}

/** "10.29361, 123.90245 (± 12 m)". */
export function formatLocation(location: { lat: number; lng: number; accuracyM: number | null }): string {
  const coords = `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`;
  return location.accuracyM === null ? coords : `${coords} (± ${Math.round(location.accuracyM)} m)`;
}

/** Google Maps search link for the coordinates (opened only when the officer clicks it, Q5). */
export function mapsUrl(location: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${location.lat.toFixed(5)},${location.lng.toFixed(5)}`;
}

/** "1.2 km" / "450 m". */
export function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

/** "506 m from the vendor's pinned location (limit 300 m)" (off-site-vending-report). */
export function offSiteText(offSite: { distanceM: number; limitM: number }): string {
  return `${formatDistance(offSite.distanceM)} from the vendor's pinned location (limit ${offSite.limitM} m)`;
}
