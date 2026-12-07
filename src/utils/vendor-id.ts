/** Vendor IDs look like `CEB-VND-2026-0418`: a year and a 4-digit sequence that restarts each year. */

export const VENDOR_ID_PATTERN = /^CEB-VND-(\d{4})-(\d{4})$/;
export const MAX_VENDOR_SEQUENCE = 9999;

export type VendorIdParts = { year: number; sequence: number };

export function formatVendorId(year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > MAX_VENDOR_SEQUENCE) {
    throw new RangeError(`Vendor sequence out of range: ${sequence}`);
  }
  return `CEB-VND-${String(year).padStart(4, '0')}-${String(sequence).padStart(4, '0')}`;
}

export function parseVendorId(id: string): VendorIdParts | null {
  const match = VENDOR_ID_PATTERN.exec(id);
  if (!match) return null;
  const sequence = Number(match[2]);
  if (sequence < 1) return null;
  return { year: Number(match[1]), sequence };
}

/**
 * The next ID for `now`'s year: highest existing sequence in that year plus 1, or 0001 if none.
 * Returns null when the year's sequence is exhausted (9999 already used).
 */
export function nextVendorId(existingIds: Iterable<string>, now: Date): string | null {
  const year = now.getFullYear();
  let highest = 0;
  for (const id of existingIds) {
    const parts = parseVendorId(id);
    if (parts && parts.year === year && parts.sequence > highest) highest = parts.sequence;
  }
  if (highest >= MAX_VENDOR_SEQUENCE) return null;
  return formatVendorId(year, highest + 1);
}

/** Sorts IDs by year then sequence; unparseable IDs sort last, alphabetically. */
export function compareVendorIds(a: string, b: string): number {
  const pa = parseVendorId(a);
  const pb = parseVendorId(b);
  if (pa && pb) return pa.year - pb.year || pa.sequence - pb.sequence;
  if (pa) return -1;
  if (pb) return 1;
  return a.localeCompare(b);
}
