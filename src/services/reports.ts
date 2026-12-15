/**
 * Inspection Reports service contract (inspector-reports-log): the reports inspectors filed from the
 * CityPass Verifier, their ID-card photos and the investigation workflow. Officers only. The
 * implementation is `reports.firebase.ts` (callables); Jest swaps in an in-memory fake.
 */

/** The scan results an inspector can report (the backend's `reported` statuses). */
/** A failed check, or `off-site`: a genuine card checked more than 300 m from the vendor's pin (logged automatically). */
export type ReportStatus = 'not-registered' | 'tampered' | 'mismatch' | 'revoked' | 'id-mismatch' | 'off-site';

export const REPORT_STATUSES: readonly ReportStatus[] = ['not-registered', 'tampered', 'id-mismatch', 'mismatch', 'revoked', 'off-site'];

export type InvestigationStatus = 'new' | 'investigating' | 'resolved';

export const INVESTIGATION_STATUSES: readonly InvestigationStatus[] = ['new', 'investigating', 'resolved'];

export type ReportLocation = { lat: number; lng: number; accuracyM: number | null };

export type ReportFieldCheck = {
  field: 'vendorId' | 'fullName' | 'associationName' | 'businessType' | 'expiryDate' | (string & {});
  status: 'match' | 'mismatch' | 'unread';
};

/** One row of the log. Never carries private vendor fields or photo bytes. */
export type ReportSummary = {
  scanId: string;
  /** ISO time of the check (the incident). The log groups and sorts by it. */
  scannedAt: string;
  /** ISO time the report was sent. */
  reportedAt: string;
  status: ReportStatus;
  /** The Vendor ID that was checked (`tokenId ?? printedId`), or null for an unreadable QR. */
  checkedId: string | null;
  printedId: string | null;
  vendorName: string | null;
  reporter: { uid: string; name: string };
  /** First 140 characters of the inspector's note. */
  notePreview: string | null;
  hasPhoto: boolean;
  hasLocation: boolean;
  investigationStatus: InvestigationStatus;
};

export type ReportVendor = {
  id: string;
  fullName: string;
  associationName: string;
  businessType: string;
  expiryDate: string;
  status: 'active' | 'revoked';
  /**
   * ci-pending-status: false = the location is not verified on site yet (Pending CI). Absent from
   * older backends, then shown as before ("Active pass").
   */
  locationVerified?: boolean;
};

export type InvestigationNote = {
  at: string;
  byName: string;
  /** "" for a status change without a note. */
  text: string;
  from: InvestigationStatus | null;
  to: InvestigationStatus | null;
};

export type ReportDetail = ReportSummary & {
  method: 'qr' | 'manual';
  note: string | null;
  location: ReportLocation | null;
  /** Only on an off-site report: distance from the vendor's pin, the limit, and the pin. */
  offSite?: { distanceM: number; limitM: number; designated: { lat: number; lng: number } } | null;
  fieldChecks: ReportFieldCheck[] | null;
  vendor: ReportVendor | null;
  investigation: { status: InvestigationStatus; updatedAt: string | null; updatedByName: string | null };
  /** Newest first. */
  notes: InvestigationNote[];
};

/** Asia/Manila calendar dates, both included, at most 31 days. */
export type ReportRange = { from: string; to: string };

export type ReportList = { reports: ReportSummary[]; truncated: boolean };

export type ReportPhotoVariant = 'thumb' | 'full';

export type ReportUpdateInput = { status?: InvestigationStatus; note?: string };

export type ReportErrorCode = 'network' | 'not-authorized' | 'not-found' | 'invalid' | 'unknown';

export const REPORT_ERROR_MESSAGES: Record<ReportErrorCode, string> = {
  network: 'Could not reach the server. Check your connection and try again.',
  'not-authorized': 'Only Vendor Management officers can view inspection reports.',
  'not-found': 'This report is no longer available.',
  invalid: 'This change could not be saved. Check the status and note.',
  unknown: 'Something went wrong. Please try again.',
};

export class ReportError extends Error {
  readonly code: ReportErrorCode;

  constructor(code: ReportErrorCode, message: string = REPORT_ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'ReportError';
    this.code = code;
  }
}

/** A Firestore document ID as the backend accepts it; anything else is "not found" without a call. */
export function isValidScanId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export interface ReportService {
  /** Reports scanned in the range, newest first (at most 500; `truncated` beyond). */
  list(range: ReportRange): Promise<ReportList>;
  get(scanId: string): Promise<ReportDetail>;
  /** A JPEG data URI (never a URL), or null when the report has no photo. */
  photo(scanId: string, variant: ReportPhotoVariant): Promise<string | null>;
  update(scanId: string, input: ReportUpdateInput): Promise<ReportDetail>;
}
