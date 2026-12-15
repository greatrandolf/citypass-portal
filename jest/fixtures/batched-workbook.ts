/**
 * TEST-ONLY synthetic multi-sheet workbook for batched imports. Invented values only:
 *   - one association per sheet with fake codes `BTA`, `BTB`, … (`(BTA) BATCH TEST ASSOCIATION A`);
 *   - letters-only, file-unique vendor names (`TESTER BA CAB`), which pass the backend name rule
 *     (letters, spaces and . , ' -);
 *   - the same sheet layout as `association-workbook.ts` (title, blank row, header, data rows).
 * Only type imports, so a plain Node script can load it to write an .xlsx with
 * `buildAssociationWorkbook`.
 */
import type { SheetSpec } from './association-workbook';
import type { SheetTable } from '@/utils/association-sheet';

/** 0 → A, 25 → Z, 26 → AA (bijective base 26). */
export function letters(n: number): string {
  let out = '';
  let rest = n + 1;
  while (rest > 0) {
    const digit = (rest - 1) % 26;
    out = String.fromCharCode(65 + digit) + out;
    rest = Math.floor((rest - 1) / 26);
  }
  return out;
}

/** First data row of each sheet (title row 1, blank row 2, header row 3). */
export const FIRST_DATA_ROW = 4;

export function batchedSheetName(sheetIndex: number): string {
  return `Sheet${sheetIndex + 1}`;
}

export function batchedAssociationCode(sheetIndex: number): string {
  return `BT${letters(sheetIndex)}`;
}

/**
 * One sheet per entry of `rowCounts`. `header` is the 12-column `HEADER_SEX` from
 * `association-workbook.ts` (passed in to keep this file free of value imports).
 */
export function batchedWorkbookSpec(rowCounts: readonly number[], header: string[]): SheetSpec[] {
  let serial = 0;
  return rowCounts.map((count, s) => ({
    name: batchedSheetName(s),
    title: `(${batchedAssociationCode(s)}) BATCH TEST ASSOCIATION ${letters(s)}`,
    header,
    rows: Array.from({ length: count }, (_, r) => {
      serial++;
      return [
        r + 1,
        `TESTER ${letters(s + 26)} ${letters(r + 676)}`,
        40,
        r % 2 === 0 ? 'F' : 'M',
        `${(r % 12) + 1}/${(r % 28) + 1}/${1960 + (r % 40)}`,
        'SINGLE',
        'TEST TOWN',
        `TEST ROAD ${serial}`,
        `TEST MARKET STALL ${serial}`,
        'DRY GOODS',
        `0917${String(serial).padStart(7, '0')}`,
        'TEST BARANGAY',
      ];
    }),
  }));
}

/** The cells `readWorkbook` would return for `spec` (for the pure parser, without SheetJS). */
export function specToTables(spec: readonly SheetSpec[]): SheetTable[] {
  return spec.map((sheet) => ({ name: sheet.name, firstRow: 1, cells: [[sheet.title], [], sheet.header, ...sheet.rows] }));
}
