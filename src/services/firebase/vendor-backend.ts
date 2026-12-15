/**
 * Firebase SDK access for vendors: Firestore reads (`vendors` ordered by id, `associations` ordered
 * by code), Storage photo upload
 * and download URLs, and the typed callables. `vendors.firebase.ts` holds the logic and takes this
 * as an injectable dependency so it is unit tested without Firebase.
 */
import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, type DocumentData, type Unsubscribe } from 'firebase/firestore';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';

import type { Association, Sex, VendorLocationVerification } from '@/services/vendors';

import { callFunction, type CallFn } from './callables';
import type { VendorDto } from './dto';
import { getDb, getPhotoStorage } from './sdk';

export type VendorBackend = {
  listVendors(): Promise<VendorDto[]>;
  listAssociations(): Promise<Association[]>;
  getVendor(id: string): Promise<VendorDto | null>;
  call: CallFn;
  /** Uploads base64 image bytes to `path` with the given content type. */
  uploadPhoto(path: string, base64: string, contentType: string): Promise<void>;
  downloadUrl(path: string): Promise<string>;
  /**
   * Listens to `vendors/{id}` (ci-location-live-view). `onNext` gets null when the doc does not exist,
   * and `fromCache` from the snapshot metadata. Firestore ends the listener after an error.
   */
  watchVendor(id: string, onNext: (dto: VendorDto | null, fromCache: boolean) => void, onError: (error: unknown) => void): Unsubscribe;
};

const VENDORS = 'vendors';
const ASSOCIATIONS = 'associations';

function isoOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const date: unknown = value.toDate();
    if (date instanceof Date) return date.toISOString();
  }
  return new Date(0).toISOString();
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** A non-empty string, or null. */
function optional(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function sexOf(value: unknown): Sex | null {
  return value === 'F' || value === 'M' ? value : null;
}

/**
 * `vendors/{id}.locationVerification` (ci-location-verification) as officers see it: who, when
 * (Timestamp → ISO), the accuracy, and whether a photo is stored. Null when absent or malformed. The
 * verifier's uid and the photo's Storage path never leave this function.
 */
export function locationVerificationFromDoc(value: unknown): VendorLocationVerification | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.method !== 'on-site' || typeof v.byName !== 'string' || typeof v.accuracyM !== 'number' || !Number.isFinite(v.accuracyM)) {
    return null;
  }
  const at = v.at;
  if (!at || typeof at !== 'object' || !('toDate' in at) || typeof at.toDate !== 'function') return null;
  const date: unknown = at.toDate();
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return { byName: v.byName, at: date.toISOString(), accuracyM: v.accuracyM, hasPhoto: typeof v.photoPath === 'string' && v.photoPath.length > 0 };
}

/**
 * Maps a `vendors/{id}` document to the callable `VendorDto` shape (Timestamp → ISO string).
 * Missing fields read as empty/null, so older documents still list.
 */
export function vendorFromDoc(id: string, data: DocumentData): VendorDto {
  const dto: VendorDto = {
    id: str(data.id) || id,
    fullName: str(data.fullName),
    associationCode: str(data.associationCode),
    associationName: str(data.associationName),
    businessType: str(data.businessType),
    businessAddress: str(data.businessAddress),
    contactNumber: optional(data.contactNumber),
    sex: sexOf(data.sex),
    birthDate: optional(data.birthDate),
    civilStatus: optional(data.civilStatus),
    birthPlace: optional(data.birthPlace),
    residentialAddress: optional(data.residentialAddress),
    registeredBarangay: optional(data.registeredBarangay),
    emergencyContactName: optional(data.emergencyContactName),
    emergencyContactAddress: optional(data.emergencyContactAddress),
    emergencyContactNumber: optional(data.emergencyContactNumber),
    expiryDate: str(data.expiryDate),
    businessLocation: optional(data.businessLocation),
    photoPath: typeof data.photoPath === 'string' && data.photoPath ? data.photoPath : null,
    issuedAt: isoOf(data.issuedAt),
    source: data.source === 'import' ? 'import' : 'manual',
    status: data.status === 'revoked' ? 'revoked' : 'active',
    qrToken: typeof data.qrToken === 'string' && data.qrToken ? data.qrToken : null,
    locationVerification: locationVerificationFromDoc(data.locationVerification),
  };
  if (typeof data.importName === 'string') dto.importName = data.importName;
  return dto;
}

/** Maps an `associations/{code}` document; null when it has no usable name. */
export function associationFromDoc(id: string, data: DocumentData): Association | null {
  const code = str(data.code) || id;
  const name = str(data.name).trim();
  return code && name ? { code, name } : null;
}

export const firebaseVendorBackend: VendorBackend = {
  async listVendors() {
    const snap = await getDocs(query(collection(getDb(), VENDORS), orderBy('id')));
    return snap.docs.map((d) => vendorFromDoc(d.id, d.data()));
  },

  async listAssociations() {
    const snap = await getDocs(query(collection(getDb(), ASSOCIATIONS), orderBy('code')));
    return snap.docs.flatMap((d) => associationFromDoc(d.id, d.data()) ?? []);
  },

  async getVendor(id) {
    const snap = await getDoc(doc(getDb(), VENDORS, id));
    return snap.exists() ? vendorFromDoc(snap.id, snap.data()) : null;
  },

  call: callFunction,

  async uploadPhoto(path, base64, contentType) {
    await uploadString(ref(getPhotoStorage(), path), base64, 'base64', { contentType });
  },

  downloadUrl(path) {
    return getDownloadURL(ref(getPhotoStorage(), path));
  },

  watchVendor(id, onNext, onError) {
    return onSnapshot(
      doc(getDb(), VENDORS, id),
      { includeMetadataChanges: true },
      (snap) => onNext(snap.exists() ? vendorFromDoc(snap.id, snap.data()) : null, snap.metadata.fromCache),
      onError,
    );
  },
};
