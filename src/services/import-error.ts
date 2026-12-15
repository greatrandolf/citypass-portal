/** File-level import problems (row-level problems are reported as skipped rows or warnings). */
export type ImportErrorCode =
  | 'unsupported-platform'
  | 'unsupported-type'
  | 'too-large'
  | 'too-many-rows'
  | 'unreadable'
  | 'missing-headers'
  | 'empty';

export class ImportError extends Error {
  readonly code: ImportErrorCode;

  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
  }
}

/** Largest spreadsheet accepted (bytes). */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
/** Most rows sent in one `importVendors` call (the backend's per-call limit); larger files are batched. */
export const MAX_IMPORT_ROWS = 500;
/** Most vendor rows accepted in one file across all sheets (imported in batches of `MAX_IMPORT_ROWS`). */
export const MAX_FILE_IMPORT_ROWS = 10_000;

/** `10000` → `10,000` (no Intl dependency). */
export function formatCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
