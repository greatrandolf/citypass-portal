/**
 * Wire shapes of the CityPass callables (mirrors `citypass-backend/functions/src/lib/types.ts`).
 * Keep in sync with the backend; the app maps these to its own `Vendor` / `Officer` types.
 */
import type { AccountRole } from '@/services/auth';
import type { PublicPass } from '@/services/public-pass';
import type { InvestigationStatus, ReportDetail, ReportList, ReportPhotoVariant } from '@/services/reports';
import type { IsoWeekday } from '@/services/sweepers';
import type {
  Association,
  ImportRow,
  RowWarning,
  SkippedRow,
  VendorDetails,
  VendorLocationPhotoVariant,
  VendorLocationVerification,
  VendorSource,
  VendorStatus,
} from '@/services/vendors';

export type VendorDto = VendorDetails & {
  id: string;
  associationName: string;
  expiryDate: string;
  businessLocation?: string | null;
  /** Storage path under `vendor-photos/{id}/`, resolved with `getDownloadURL`. */
  photoPath: string | null;
  /** ISO timestamp. */
  issuedAt: string;
  source: VendorSource;
  importName?: string;
  status: VendorStatus;
  /** Signed pass token encoded in the ID card QR. */
  qrToken: string | null;
  /** ci-location-verification: the on-site verification of the pin, or null (absent on older backends). */
  locationVerification?: VendorLocationVerification | null;
};

export type ImportResultDto = {
  created: VendorDto[];
  skipped: SkippedRow[];
  warnings: RowWarning[];
  associations: Association[];
  sourceName: string;
  /** Expiry given to every created vendor (import date + 1 year, Asia/Manila). */
  expiryDate: string;
};

export type OfficerProfileDto = {
  uid: string;
  name: string;
  email: string;
  desk: string;
  deskPrinter: string;
  active: boolean;
  createdAt: string | null;
  /**
   * Effective roles (claims ∩ doc roles). Optional only for an older backend, which allowed
   * officers alone; the app then assumes `['officer']`.
   */
  roles?: AccountRole[];
};

export type { ModuleRole } from '@/services/auth';

/**
 * Roles a create/update request may name: the account's full role set (Amendment A). Whether the
 * caller may grant them is decided by the server (scope).
 */
export type GrantableRole = AccountRole;

export type AccountStatusDto = 'pending' | 'activation-expired' | 'active' | 'deactivated';

export type AccountDto = {
  uid: string;
  name: string;
  email: string;
  roles: AccountRole[];
  status: AccountStatusDto;
  active: boolean;
  /** ISO timestamps or null. */
  createdAt: string | null;
  activatedAt: string | null;
  activationExpiresAt: string | null;
  enrolledDevice: { label: string; lastSignInAt: string | null; status: 'active' | 'locked' | 'revoked' } | null;
  createdVia: 'cli' | 'admin';
};

/** Returned once by `createAccount` / `regenerateActivation`; the server keeps only its hash. */
export type ActivationDto = { token: string; expiresAt: string };

export type AccountWithActivationDto = { account: AccountDto; activation: ActivationDto };

export type CheckActivationDto = { name: string; email: string; emailMasked: string; roles: AccountRole[]; expiresAt: string };

/** No `businessLocation`: `issueVendor` refuses a pin (ci-location-live-view). */
export type IssueVendorRequest = VendorDetails & { expiryDate: string };

export type ImportVendorsRequest = {
  sourceName: string;
  associations: Association[];
  rows: ImportRow[];
};

/** `patch` holds the editable fields to change (`null` clears an optional one). */
/** No `businessAddress` or `businessLocation`: both are locked (ci-location-live-view Q5). */
export type UpdateVendorRequest = { vendorId: string; patch: Partial<Omit<VendorDetails, 'businessAddress'> & { expiryDate: string }> };

export type SetVendorPhotoRequest = { vendorId: string; photoPath: string | null };

export type PassStatus = 'valid' | 'expired' | 'tampered' | 'not-registered' | 'revoked' | 'mismatch';

export type VerifyPassDto = {
  status: PassStatus;
  /** Scanner-safe summary: never birth date, addresses, contact number or emergency contact. */
  vendor?: Pick<VendorDto, 'id' | 'fullName' | 'associationName' | 'businessType' | 'expiryDate' | 'photoPath'>;
  checkedAt: string;
};

/** Public details only: what is printed on the card, the photo and the live status. */
export type PublicPassDto = PublicPass;

/** Street Sweepers v2 wire shapes (mirror `citypass-backend/functions/src/sweepers/store.ts`). */
export type PointDto = { lat: number; lng: number };

export type SweeperCleanerDto = {
  id: string;
  fullName: string;
  status: 'active' | 'inactive';
  createdAt: string | null;
  updatedAt: string | null;
  deactivatedAt: string | null;
};

export type SweeperDistrictDto = {
  id: string;
  name: string;
  outline: PointDto[];
  landmarks: { name: string; lat: number; lng: number }[];
  createdAt: string | null;
  updatedAt: string | null;
};

export type SweeperLastCheckInDto = {
  checkInId: string;
  assignmentId: string;
  cleanerId: string;
  occurrenceDate: string;
  occurrenceStart: string;
  occurrenceEnd: string;
  at: string;
};

export type SweeperRouteDto = {
  id: string;
  districtId: string;
  number: number;
  label: string;
  street: string;
  polygon: PointDto[];
  lastCheckIn: SweeperLastCheckInDto | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type SweeperAssignmentDto = {
  id: string;
  cleanerId: string;
  routeId: string;
  districtId: string;
  daysOfWeek: IsoWeekday[];
  startMinute: number;
  endMinute: number;
  timezone: 'Asia/Manila';
  startDate: string;
  endDate: string | null;
  status: 'active' | 'ended';
  endedReason: 'ended-by-staff' | 'cleaner-deactivated' | null;
  createdAt: string | null;
  endedAt: string | null;
};

/** The future sweeper inspector app's check-in (the portal never calls it; typed for completeness). */
export type SubmitRouteCheckInRequest = {
  clientRequestId: string;
  routeId: string;
  location: { lat: number; lng: number; accuracyM: number };
  photo: { contentType: 'image/jpeg'; data: string };
  capturedAt?: string;
};

export type SubmitRouteCheckInDto = {
  checkInId: string;
  routeId: string;
  assignmentId: string;
  cleanerId: string;
  occurrence: { date: string; start: string; end: string };
  receivedAt: string;
  duplicate: boolean;
};

/** Callable name → request and response types. */
/** Inspection Reports (inspector-reports-log): the backend's DTOs have the app's shapes. */
export type ListScanReportsDto = ReportList;
export type ScanReportDetailDto = ReportDetail;

export type CallableContract = {
  issueVendor: { req: IssueVendorRequest; res: VendorDto };
  importVendors: { req: ImportVendorsRequest; res: ImportResultDto };
  setVendorPhoto: { req: SetVendorPhotoRequest; res: VendorDto };
  getOfficerProfile: { req: void; res: OfficerProfileDto };
  peekNextVendorId: { req: void; res: { id: string | null } };
  regenerateVendorQr: { req: { vendorId: string }; res: VendorDto };
  updateVendor: { req: UpdateVendorRequest; res: VendorDto };
  setVendorStatus: { req: { vendorId: string; active: boolean }; res: VendorDto };
  getVendorLocationPhoto: { req: { vendorId: string; variant: VendorLocationPhotoVariant }; res: { photo: string | null } };
  verifyPass: { req: { token: string }; res: VerifyPassDto };
  getPublicPass: { req: { token: string }; res: PublicPassDto };
  listAccounts: { req: void; res: { accounts: AccountDto[] } };
  createAccount: { req: { name: string; email: string; roles: GrantableRole[] }; res: AccountWithActivationDto };
  updateAccount: { req: { uid: string; name?: string; roles?: GrantableRole[] }; res: AccountDto };
  setAccountActive: { req: { uid: string; active: boolean }; res: AccountDto };
  regenerateActivation: { req: { uid: string }; res: AccountWithActivationDto };
  checkActivation: { req: { token: string }; res: CheckActivationDto };
  redeemActivationWeb: { req: { token: string; password: string }; res: { email: string; roles: AccountRole[] } };
  createCleaner: { req: { fullName: string }; res: SweeperCleanerDto };
  updateCleaner: { req: { cleanerId: string; fullName: string }; res: SweeperCleanerDto };
  setCleanerActive: { req: { cleanerId: string; active: boolean }; res: { cleaner: SweeperCleanerDto; endedAssignmentIds: string[] } };
  saveSweeperDistrict: { req: { districtId?: string; name: string; outline: PointDto[] }; res: SweeperDistrictDto };
  saveSweeperRoute: {
    req: { routeId?: string; districtId: string; number: number; label: string; street: string; polygon: PointDto[] };
    res: SweeperRouteDto;
  };
  createSweeperAssignment: {
    req: { cleanerId: string; routeId: string; daysOfWeek: IsoWeekday[]; startMinute: number; endMinute: number; startDate: string; endDate: string | null };
    res: SweeperAssignmentDto;
  };
  endSweeperAssignment: { req: { assignmentId: string }; res: SweeperAssignmentDto };
  submitRouteCheckIn: { req: SubmitRouteCheckInRequest; res: SubmitRouteCheckInDto };
  listScanReports: { req: { from: string; to: string }; res: ListScanReportsDto };
  getScanReport: { req: { scanId: string }; res: ScanReportDetailDto };
  getScanReportPhoto: { req: { scanId: string; variant: ReportPhotoVariant }; res: { photo: string | null } };
  updateScanReport: { req: { scanId: string; status?: InvestigationStatus; note?: string }; res: ScanReportDetailDto };
};

export type CallableName = keyof CallableContract;
