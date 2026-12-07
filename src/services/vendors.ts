/**
 * Vendor service contract. Screens and hooks use this through `@/services`. The implementation is
 * `vendors.firebase.ts` (Firestore reads + Cloud Functions writes); Jest swaps in an in-memory fake
 * from `jest/fakes/`.
 *
 * Vendors belong to an association (`associations/{code}`, created by importing the association
 * vendor lists) and carry the list's columns: type of business, business address and optional
 * personal details. Mirrors `citypass-backend/functions/src/lib/types.ts`.
 */

export type Sex = 'F' | 'M';

export const SEX_OPTIONS: readonly Sex[] = ['F', 'M'];

/** `associations/{code}`, e.g. `{ code: 'ABC', name: 'ABC VENDORS ASSOCIATION' }`. */
export type Association = { code: string; name: string };

export type VendorSource = 'manual' | 'import';

export type VendorStatus = 'active' | 'revoked';

export type Vendor = {
  id: string;
  fullName: string;
  associationCode: string;
  associationName: string;
  businessType: string;
  businessAddress: string;
  /** Normalized PH mobile number (spaces and dashes removed), or null. */
  contactNumber: string | null;
  sex: Sex | null;
  /** `YYYY-MM-DD` or null. Age is computed from it. */
  birthDate: string | null;
  civilStatus: string | null;
  birthPlace: string | null;
  residentialAddress: string | null;
  registeredBarangay: string | null;
  /** Emergency contact printed on the back of the ID card (never shown to scanners). */
  emergencyContactName: string | null;
  emergencyContactAddress: string | null;
  /** Normalized PH mobile number, or null. */
  emergencyContactNumber: string | null;
  /** `YYYY-MM-DD` */
  expiryDate: string;
  /**
   * Displayable photo: a Storage download URL or a `data:` URI (fresh picks).
   * Print converts it to a `data:` URI at print time.
   */
  photoUri: string | null;
  /** ISO timestamp. */
  issuedAt: string;
  source: VendorSource;
  /** File name of the import that created the vendor. */
  importName?: string;
  status: VendorStatus;
  /**
   * Signed pass token (`CP1.<payload>.<signature>`) that the ID card QR encodes. Issued by the
   * backend; null only if the backend has not signed one yet.
   */
  qrToken: string | null;
};

/** `create` result: the issued vendor, plus a warning when the photo could not be attached. */
export type IssuedVendor = Vendor & { photoWarning?: string };

/** Fields shared by the registration form and imported rows (optional ones are null when empty). */
export type VendorDetails = {
  fullName: string;
  associationCode: string;
  businessType: string;
  businessAddress: string;
  contactNumber: string | null;
  sex: Sex | null;
  birthDate: string | null;
  civilStatus: string | null;
  birthPlace: string | null;
  residentialAddress: string | null;
  registeredBarangay: string | null;
  emergencyContactName: string | null;
  emergencyContactAddress: string | null;
  emergencyContactNumber: string | null;
};

export type NewVendorInput = VendorDetails & {
  expiryDate: string;
  photoUri: string | null;
};

/** Editable details of an issued vendor (`updateVendor`). Photos go through `updatePhoto`. */
export type VendorUpdateInput = VendorDetails & { expiryDate: string };

/** Identifies a spreadsheet row: sheet name and 1-based row number in that sheet. */
export type RowRef = { sheet: string; row: number };

/** A parsed spreadsheet row. The backend sets the expiry (import date + 1 year). */
export type ImportRow = VendorDetails & RowRef;

/** The vendor (or earlier row in the same file) a skipped duplicate row matched. */
export type DuplicateOf = {
  /** Stored vendor ID, or null when the match is an earlier row in the same file. */
  id: string | null;
  fullName: string;
  /** Set when `id` is null: the earlier row's sheet and row number. */
  sheet?: string;
  row?: number;
};

export type SkippedRow = RowRef & {
  reason: string;
  /** The skipped row's name from the sheet (set by the backend for duplicate skips). */
  fullName?: string;
  /** Only set for duplicate skips; older backends omit it (the row is then listed as a plain skip). */
  duplicateOf?: DuplicateOf;
};

export type RowWarning = RowRef & { message: string };

/** What the portal sends to `importVendors`. */
export type ImportRequest = {
  sourceName: string;
  associations: Association[];
  rows: ImportRow[];
};

export type ImportResult = {
  created: Vendor[];
  skipped: SkippedRow[];
  warnings: RowWarning[];
  associations: Association[];
  sourceName: string;
};

export type VendorErrorCode = 'duplicate' | 'validation' | 'sequence-exhausted' | 'not-found' | 'photo' | 'unknown';

export const VENDOR_ERROR_MESSAGES: Record<VendorErrorCode, string> = {
  duplicate: 'A vendor with this name is already registered in this association.',
  validation: 'Some vendor details are invalid. Check the form and try again.',
  'sequence-exhausted': 'No more vendor IDs are available for this year.',
  'not-found': 'Vendor not found.',
  photo: 'The photo could not be uploaded. Use a JPG or PNG under 2 MB and try again.',
  unknown: 'Something went wrong. Please try again.',
};

export class VendorError extends Error {
  readonly code: VendorErrorCode;
  /** Server-side validation messages per field (`invalid-argument` details), when available. */
  readonly fieldErrors?: Readonly<Record<string, string>>;

  constructor(code: VendorErrorCode, message: string = VENDOR_ERROR_MESSAGES[code], fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'VendorError';
    this.code = code;
    if (fieldErrors) this.fieldErrors = fieldErrors;
  }
}

export interface VendorService {
  /** All vendors, sorted by ID. */
  list(): Promise<Vendor[]>;
  get(id: string): Promise<Vendor | null>;
  /** The ID the next created vendor will receive, or null if the year's sequence is exhausted. */
  peekNextId(now?: Date): Promise<string | null>;
  /** Issues the vendor; a photo in `input.photoUri` is attached after the ID is assigned. */
  create(input: NewVendorInput): Promise<IssuedVendor>;
  updatePhoto(id: string, photoUri: string | null): Promise<Vendor>;
  /**
   * Saves edited details. The backend validates them like `create`, rejects duplicates of other
   * vendors, and re-signs the QR token when the expiry changes.
   */
  update(id: string, input: VendorUpdateInput): Promise<Vendor>;
  /** Associations created by imports, sorted by code. */
  listAssociations(): Promise<Association[]>;
  importRows(request: ImportRequest): Promise<ImportResult>;
}
