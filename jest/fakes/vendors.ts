/** TEST-ONLY in-memory VendorService (replaces Firestore + Cloud Functions in Jest). */
import {
  VendorError,
  type Association,
  type ImportResult,
  type NewVendorInput,
  type SkippedRow,
  type Vendor,
  type VendorDetails,
  type VendorService,
} from '@/services/vendors';
import { oneYearFrom } from '@/utils/dates';
import { compareVendorIds, nextVendorId } from '@/utils/vendor-id';

import { fakeQrToken, TEST_ASSOCIATIONS, TEST_VENDORS } from './data';

export const FAKE_DUPLICATE_REASON = 'A vendor with this name is already registered in this association';

export type FakeVendorService = VendorService & {
  /** The next call rejects with `error`. */
  __failNext(error: Error): void;
};

export type FakeVendorOptions = {
  vendors?: readonly Vendor[];
  associations?: readonly Association[];
  now?: () => Date;
};

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

function isDuplicate(a: Pick<Vendor, 'fullName' | 'associationCode' | 'birthDate'>, b: typeof a): boolean {
  if (key(a.fullName) !== key(b.fullName) || a.associationCode !== b.associationCode) return false;
  return !a.birthDate || !b.birthDate || a.birthDate === b.birthDate;
}

export function createFakeVendorService({
  vendors: seed = TEST_VENDORS,
  associations: seedAssociations = TEST_ASSOCIATIONS,
  now = () => new Date(),
}: FakeVendorOptions = {}): FakeVendorService {
  const vendors = new Map<string, Vendor>(seed.map((v) => [v.id, { ...v }]));
  const associations = new Map<string, Association>(seedAssociations.map((a) => [a.code, { ...a }]));
  let pendingFailure: Error | null = null;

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
      const { photoUri, expiryDate, ...details } = input;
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
      return { ...updated };
    },

    async update(id, input) {
      await begin();
      const vendor = vendors.get(id);
      if (!vendor) throw new VendorError('not-found');
      const association = associations.get(input.associationCode);
      if (!association) throw new VendorError('validation', undefined, { associationCode: 'Select an association' });
      if ([...vendors.values()].some((v) => v.id !== id && isDuplicate(v, input))) throw new VendorError('duplicate');
      const updated: Vendor = {
        ...vendor,
        ...input,
        associationName: association.name,
        // Like the backend: a new expiry means a newly signed token.
        qrToken: input.expiryDate === vendor.expiryDate ? vendor.qrToken : fakeQrToken(id, input.expiryDate),
      };
      vendors.set(id, updated);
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
