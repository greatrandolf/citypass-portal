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
/** Most data rows accepted across all sheets (same limit as `importVendors`). */
export const MAX_IMPORT_ROWS = 500;
