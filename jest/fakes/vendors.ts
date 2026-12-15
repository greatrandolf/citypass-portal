/** TEST-ONLY in-memory VendorService (replaces Firestore + Cloud Functions in Jest). */
import {
  VendorError,
  type Association,
  type ImportResult,
  type NewVendorInput,
  type SkippedRow,
  type Vendor,
  type VendorDetails,
  type VendorLocationLive,
  type VendorLocationMeta,
  type VendorLocationPhotoVariant,
  type VendorService,
} from '@/services/vendors';
import { parseBusinessLocation } from '@/utils/business-location';
import { oneYearFrom } from '@/utils/dates';
import { compareVendorIds, nextVendorId } from '@/utils/vendor-id';

import { fakeQrToken, TEST_ASSOCIATIONS, TEST_VENDORS } from './data';

export const FAKE_DUPLICATE_REASON = 'A vendor with the same details is already registered in this association';

export type FakeVendorService = VendorService & {
  /** The next call rejects with `error`. */
  __failNext(error: Error): void;
  /** Adds or replaces a stored vendor (e.g. one verified on site by CI Location). */
  __seed(vendor: Vendor): void;
  /** `locationPhoto` calls, in order. */
  readonly __locationPhotoCalls: { id: string; variant: VendorLocationPhotoVariant }[];
  /**
   * Changes a stored vendor (e.g. a CI Location save) and emits to its `watchLocation` listeners
   * (`meta.fromCache` defaults to false: a server snapshot).
   */
  __setLocation(id: string, partial: Partial<Vendor>, meta?: Partial<VendorLocationMeta>): void;
  /** Sends `error` to the vendor's listeners and ends them (like a Firestore listen error). */
  __failWatch(id: string, error?: VendorError): void;
  /** Open `watchLocation` listeners, for one vendor or in total. */
  __activeWatches(id?: string): number;
};

type Watcher = {
  onChange: (live: VendorLocationLive | null, meta: VendorLocationMeta) => void;
  onError: (error: VendorError) => void;
};

function liveOf(vendor: Vendor | undefined): VendorLocationLive | null {
  if (!vendor) return null;
  return {
    businessAddress: vendor.businessAddress,
    businessLocation: vendor.businessLocation ?? null,
    locationVerification: vendor.locationVerification ?? null,
  };
}

/** Like the backend's `updateVendor` lock (ci-location-live-view). */
const LOCKED_MESSAGES = {
  businessAddress: "The business address can't be changed after the vendor is registered",
  businessLocation: 'The pin is set with CI Location in the app',
} as const;

/** The fake storefront photo of a vendor (a tiny synthetic data URI). */
export function fakeLocationPhotoUri(id: string, variant: VendorLocationPhotoVariant): string {
  return `data:image/jpeg;base64,RkFLRS1${variant === 'thumb' ? 'UQ' : 'Rg'}${id.replace(/[^A-Z0-9]/gi, '')}`;
}

/** Same pin value? Like the backend, compares the normalized pins (moved, added or removed = changed). */
function samePin(a: string | null | undefined, b: string | null | undefined): boolean {
  const pa = parseBusinessLocation(a);
  const pb = parseBusinessLocation(b);
  return pa === pb || (!!pa && !!pb && pa.lat.toFixed(6) === pb.lat.toFixed(6) && pa.lng.toFixed(6) === pb.lng.toFixed(6));
}

export type FakeVendorOptions = {
  vendors?: readonly Vendor[];
  associations?: readonly Association[];
  now?: () => Date;
};

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** Mirrors the backend rule (`DUPLICATE_FIELDS` in functions/src/lib/validation.ts): every detail equal. */
const DUPLICATE_FIELDS = [
  'fullName',
  'associationCode',
  'businessType',
  'businessAddress',
  'contactNumber',
  'sex',
  'birthDate',
  'civilStatus',
  'birthPlace',
  'residentialAddress',
  'registeredBarangay',
  'emergencyContactName',
  'emergencyContactAddress',
  'emergencyContactNumber',
] as const;

type DuplicateDetails = Partial<Record<(typeof DUPLICATE_FIELDS)[number], string | null>>;

function isDuplicate(a: DuplicateDetails, b: DuplicateDetails): boolean {
  return DUPLICATE_FIELDS.every((f) => key(a[f] ?? '') === key(b[f] ?? ''));
}

export function createFakeVendorService({
  vendors: seed = TEST_VENDORS,
  associations: seedAssociations = TEST_ASSOCIATIONS,
  now = () => new Date(),
}: FakeVendorOptions = {}): FakeVendorService {
  const vendors = new Map<string, Vendor>(seed.map((v) => [v.id, { ...v }]));
  const associations = new Map<string, Association>(seedAssociations.map((a) => [a.code, { ...a }]));
  let pendingFailure: Error | null = null;
  const locationPhotoCalls: { id: string; variant: VendorLocationPhotoVariant }[] = [];
  const watchers = new Map<string, Set<Watcher>>();

  /** Emits the vendor's current location to its listeners on a microtask (like a snapshot). */
  function notify(id: string, meta: VendorLocationMeta = { fromCache: false }, only?: Watcher) {
    queueMicrotask(() => {
      const set = watchers.get(id);
      if (!set) return;
      const live = liveOf(vendors.get(id));
      for (const watcher of [...set]) {
        if ((!only || watcher === only) && set.has(watcher)) watcher.onChange(live && { ...live }, meta);
      }
    });
  }

  async function begin() {
    const failure = pendingFailure;
    pendingFailure = null;
    if (failure) throw failure;
  }

  function insert(details: VendorDetails, expiryDate: string, source: Vendor['source'], at: Date, importName?: string): Vendor {
    const id = nextVendorId(vendors.keys(), at);
    if (!id) throw new VendorError('sequence-exhausted');
    const association = associations.get(details.associationCode);
    const vendor: Vendor = {
      id,
      ...details,
      associationName: association?.name ?? '',
      expiryDate,
      photoUri: null,
      issuedAt: at.toISOString(),
      source,
      status: 'active',
      qrToken: fakeQrToken(id, expiryDate),
      ...(importName ? { importName } : {}),
    };
    vendors.set(id, vendor);
    return vendor;
  }

  return {
    __failNext(error) {
      pendingFailure = error;
    },
    __seed(vendor) {
      vendors.set(vendor.id, { ...vendor });
    },
    __locationPhotoCalls: locationPhotoCalls,
    __setLocation(id, partial, meta) {
      const vendor = vendors.get(id);
      if (vendor) vendors.set(id, { ...vendor, ...partial });
      notify(id, { fromCache: meta?.fromCache ?? false });
    },
    __failWatch(id, error = new VendorError('unknown')) {
      const set = watchers.get(id);
      if (!set) return;
      watchers.delete(id);
      for (const watcher of set) watcher.onError(error);
    },
    __activeWatches(id) {
      if (id !== undefined) return watchers.get(id)?.size ?? 0;
      let total = 0;
      for (const set of watchers.values()) total += set.size;
      return total;
    },

    watchLocation(id, onChange, onError) {
      const watcher: Watcher = { onChange, onError };
      let set = watchers.get(id);
      if (!set) {
        set = new Set();
        watchers.set(id, set);
      }
      set.add(watcher);
      notify(id, { fromCache: false }, watcher);
      return () => {
        const current = watchers.get(id);
        if (!current) return;
        current.delete(watcher);
        if (current.size === 0) watchers.delete(id);
      };
    },

    async locationPhoto(id, variant) {
      locationPhotoCalls.push({ id, variant });
      await begin();
      const vendor = vendors.get(id);
      if (!vendor) throw new VendorError('not-found');
      return vendor.locationVerification?.hasPhoto ? fakeLocationPhotoUri(id, variant) : null;
    },

    async list() {
      await begin();
      return [...vendors.values()].sort((a, b) => compareVendorIds(a.id, b.id));
    },

    async get(id) {
      await begin();
      const vendor = vendors.get(id);
      return vendor ? { ...vendor } : null;
    },

    async peekNextId(at = now()) {
      return nextVendorId(vendors.keys(), at);
    },

    async listAssociations() {
      await begin();
      return [...associations.values()].sort((a, b) => a.code.localeCompare(b.code));
    },

    async create(input: NewVendorInput) {
      await begin();
      if (!associations.has(input.associationCode)) {
        throw new VendorError('validation', undefined, { associationCode: 'Select an association' });
      }
      if ([...vendors.values()].some((v) => isDuplicate(v, input))) throw new VendorError('duplicate');
      // Like the backend (ci-location-live-view): a new vendor never gets a pin from the portal.
      const { photoUri, expiryDate, businessLocation: _pin, ...details } = input as NewVendorInput & { businessLocation?: unknown };
      const vendor = insert(details, expiryDate, 'manual', now());
      if (photoUri) {
        vendor.photoUri = photoUri;
        vendors.set(vendor.id, vendor);
      }
      return { ...vendor };
    },

    async updatePhoto(id, photoUri) {
      await begin();
      const vendor = vendors.get(id);
      if (!vendor) throw new VendorError('not-found');
      const updated = { ...vendor, photoUri };
      vendors.set(id, updated);
      notify(id);
      return { ...updated };
    },

    async update(id, input) {
      await begin();
      const vendor = vendors.get(id);
      if (!vendor) throw new VendorError('not-found');
      const association = associations.get(input.associationCode);
      if (!association) throw new VendorError('validation', undefined, { associationCode: 'Select an association' });
      // Like the backend's lock (ci-location-live-view): the address and pin may be left out or repeated, never changed.
      const raw = input as typeof input & { businessAddress?: string | null; businessLocation?: string | null };
      const locked: Record<string, string> = {};
      if ('businessAddress' in raw && key(raw.businessAddress ?? '') !== key(vendor.businessAddress)) {
        locked.businessAddress = LOCKED_MESSAGES.businessAddress;
      }
      const malformedPin = !!raw.businessLocation?.trim() && !parseBusinessLocation(raw.businessLocation);
      if ('businessLocation' in raw && (malformedPin || !samePin(vendor.businessLocation, raw.businessLocation))) {
        locked.businessLocation = LOCKED_MESSAGES.businessLocation;
      }
      if (Object.keys(locked).length > 0) throw new VendorError('validation', undefined, locked);
      const { businessAddress: _address, businessLocation: _pin, ...editable } = raw;
      const merged = { ...vendor, ...editable };
      if ([...vendors.values()].some((v) => v.id !== id && isDuplicate(v, merged))) throw new VendorError('duplicate');
      const updated: Vendor = {
        ...merged,
        associationName: association.name,
        // Like the backend: a new expiry means a newly signed token.
        qrToken: input.expiryDate === vendor.expiryDate ? vendor.qrToken : fakeQrToken(id, input.expiryDate),
      };
      vendors.set(id, updated);
      notify(id);
      return { ...updated };
    },

    async setStatus(id, active) {
      await begin();
      const vendor = vendors.get(id);
      if (!vendor) throw new VendorError('not-found');
      const updated: Vendor = { ...vendor, status: active ? 'active' : 'revoked' };
      vendors.set(id, updated);
      notify(id);
      return { ...updated };
    },

    async importRows({ sourceName, associations: incoming, rows }) {
      await begin();
      const at = now();
      for (const a of incoming) associations.set(a.code, { ...a });
      const expiryDate = oneYearFrom(at);
      const created: Vendor[] = [];
      const skipped: SkippedRow[] = [];
      // Like the backend: a match created earlier in this call is reported as that row, not its ID.
      const createdRefs = new Map<string, { sheet: string; row: number }>();
      for (const { sheet, row, ...details } of rows) {
        const match = [...vendors.values()].find((v) => isDuplicate(v, details));
        if (match) {
          const earlier = createdRefs.get(match.id);
          skipped.push({
            sheet,
            row,
            reason: FAKE_DUPLICATE_REASON,
            fullName: details.fullName,
            duplicateOf: earlier
              ? { id: null, fullName: match.fullName, ...earlier }
              : { id: match.id, fullName: match.fullName },
          });
          continue;
        }
        const vendor = insert(details, expiryDate, 'import', at, sourceName);
        createdRefs.set(vendor.id, { sheet, row });
        created.push({ ...vendor });
      }
      const result: ImportResult = { created, skipped, warnings: [], associations: incoming, sourceName };
      return result;
    },
  };
}
