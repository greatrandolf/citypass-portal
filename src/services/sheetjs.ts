/**
 * Lazy SheetJS loader. Kept in its own module so the ~1 MB parser stays out of the initial bundle
 * and the server render, and so tests can replace the dynamic import (Jest cannot run `import()`).
 */
export type SheetJs = typeof import('xlsx');

export function loadSheetJs(): Promise<SheetJs> {
  return import('xlsx');
}
