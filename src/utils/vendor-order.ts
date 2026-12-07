import { compareVendorIds } from '@/utils/vendor-id';

type Ordered = { id: string; issuedAt: string };

function issuedMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Newest first: `issuedAt` descending, then ID descending. An import batch shares one timestamp,
 * so its last imported row (highest ID) comes first.
 */
export function compareNewestFirst(a: Ordered, b: Ordered): number {
  return issuedMs(b.issuedAt) - issuedMs(a.issuedAt) || compareVendorIds(b.id, a.id);
}

/** A sorted copy (newest first). */
export function sortNewestFirst<T extends Ordered>(vendors: readonly T[]): T[] {
  return [...vendors].sort(compareNewestFirst);
}
