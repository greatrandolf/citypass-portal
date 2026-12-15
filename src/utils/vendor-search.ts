import type { Vendor } from '@/services';
import { ALL_ASSOCIATIONS, matchesAssociation } from '@/utils/association-filter';
import { formatDisplayDate } from '@/utils/dates';
import { ALL_STATUSES, matchesStatus, type VendorStatusFilter } from '@/utils/vendor-status-filter';

/** Fields the queue search looks at. */
export type SearchableVendor = Pick<
  Vendor,
  | 'id'
  | 'fullName'
  | 'associationCode'
  | 'associationName'
  | 'businessType'
  | 'businessAddress'
  | 'contactNumber'
  | 'registeredBarangay'
  | 'residentialAddress'
  | 'birthPlace'
  | 'civilStatus'
  | 'sex'
  | 'expiryDate'
>;

const DIACRITICS = /[̀-ͯ]/g;
const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;
const WHITESPACE = /\s+/;

/** Lowercase, accents stripped ("Peña" -> "pena"). */
function fold(value: string): string {
  return value.normalize('NFD').replace(DIACRITICS, '').toLowerCase();
}

/** A query word or field reduced to letters and digits only. */
function compact(value: string): string {
  return fold(value).replace(PUNCTUATION, '').replace(/\s+/g, '');
}

/**
 * Splits a query into words. Each word is compared without punctuation ("0917-482" -> "0917482",
 * "st." -> "st"); words that are only punctuation are dropped.
 */
export function tokenizeQuery(query: string): string[] {
  return query
    .split(WHITESPACE)
    .map(compact)
    .filter((word) => word.length > 0);
}

/**
 * One searchable string per vendor: each field folded and stripped of punctuation ("Dela-Cruz St."
 * -> "delacruz st"), so query words match as substrings ("cruz", "delacruz", "dela-cruz"). Fields
 * are separated by newlines, which no query word contains, so a word never spans two fields.
 */
export function vendorSearchText(vendor: SearchableVendor): string {
  const fields = [
    vendor.id,
    vendor.fullName,
    vendor.associationCode,
    vendor.associationName,
    vendor.businessType,
    vendor.businessAddress,
    vendor.registeredBarangay,
    vendor.residentialAddress,
    vendor.birthPlace,
    vendor.civilStatus,
    vendor.sex,
    vendor.expiryDate,
    formatDisplayDate(vendor.expiryDate),
  ];
  const parts: string[] = [];
  for (const field of fields) {
    if (!field) continue;
    parts.push(fold(field).replace(PUNCTUATION, ''));
  }
  // Contact matches by digits only ("0917 000 1234", "0917-000" and "0917000" all match).
  const digits = vendor.contactNumber?.replace(/\D/g, '');
  if (digits) parts.push(digits);
  return parts.join('\n');
}

/** True when every query word appears in some field (any order). An empty query matches all. */
export function matchesWords(text: string, words: readonly string[]): boolean {
  return words.every((word) => text.includes(word));
}

/** Vendors matching every word of `query`, in their original order. */
export function filterVendors<T extends SearchableVendor>(vendors: readonly T[], query: string): readonly T[] {
  const words = tokenizeQuery(query);
  if (words.length === 0) return vendors;
  return vendors.filter((v) => matchesWords(vendorSearchText(v), words));
}

/**
 * The selected vendors a print or export sends: only the selected vendors the queue shows, meaning
 * the association filter (`association`, default ALL) and the search `query`. Selections hidden by
 * either are kept but not printed. The status filter (`status`, default all; vendor-deactivate
 * Amendment F) hides vendors the same way. Deactivated vendors (`status: 'revoked'`) are never printed
 * (vendor-deactivate AC7). List order is kept.
 */
export function selectedForPrint<T extends SearchableVendor & { status?: Vendor['status'] }>(
  vendors: readonly T[] | undefined,
  selectedIds: ReadonlySet<string>,
  query: string,
  association: string = ALL_ASSOCIATIONS,
  status: VendorStatusFilter = ALL_STATUSES,
): readonly T[] {
  return filterVendors(vendors ?? [], query).filter(
    (v) =>
      selectedIds.has(v.id) && v.status !== 'revoked' && matchesAssociation(v, association) && matchesStatus(v, status),
  );
}
