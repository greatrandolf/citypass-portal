/** Pure batch planning and result merging for batched imports. Synthetic data only. */
import type { ImportResult, ImportRow, Vendor } from '@/services/vendors';
import { parseAssociationWorkbook } from '@/utils/association-sheet';
import {
  batchRowCount,
  describeBatch,
  IMPORT_BATCH_LIMITS,
  mergeImportResults,
  planImportBatches,
} from '@/utils/import-batches';

import { HEADER_SEX } from '../../../jest/fixtures/association-workbook';
import { batchedAssociationCode, batchedWorkbookSpec, specToTables } from '../../../jest/fixtures/batched-workbook';

const today = new Date(2026, 10, 25);

function parsed(rowCounts: number[]) {
  return parseAssociationWorkbook(specToTables(batchedWorkbookSpec(rowCounts, HEADER_SEX)), today);
}

/** 25 sheets, 1,200 rows: one 700-row sheet, then 24 sheets of about 21 rows. */
const AC1_COUNTS = [700, ...Array.from({ length: 24 }, (_, i) => (i < 20 ? 21 : 20))];

const key = (r: Pick<ImportRow, 'sheet' | 'row'>) => `${r.sheet}#${r.row}`;

describe('planImportBatches', () => {
  it('uses 10 sheets and 500 rows per call by default', () => {
    expect(IMPORT_BATCH_LIMITS).toEqual({ maxSheets: 10, maxRows: 500 });
  });

  it('AC1: 1,200 rows in 25 sheets → calls of at most 10 sheets / 500 rows, in sheet order, each row once', () => {
    expect(AC1_COUNTS.reduce((a, b) => a + b, 0)).toBe(1200);
    const workbook = parsed(AC1_COUNTS);
    expect(workbook.rows).toHaveLength(1200);
    const batches = planImportBatches(workbook);

    for (const batch of batches) {
      expect(batch.rows.length).toBeLessThanOrEqual(500);
      expect(new Set(batch.rows.map((r) => r.sheet)).size).toBeLessThanOrEqual(10);
      expect(batch.sheets.length).toBeLessThanOrEqual(10);
      // Only the associations the batch's rows reference, each once.
      const codes = [...new Set(batch.rows.map((r) => r.associationCode))].sort();
      expect(batch.associations.map((a) => a.code).sort()).toEqual(codes);
    }
    // Concatenated in call order, the batches are exactly the file's rows in file order.
    expect(batches.flatMap((b) => b.rows).map(key)).toEqual(workbook.rows.map(key));
    expect(batchRowCount(batches)).toBe(1200);
    // 500 (Sheet1) / 200 (Sheet1) + 9 sheets / then 10 + 5 sheets.
    expect(batches.map((b) => b.rows.length)).toEqual([500, 200 + 9 * 21, 10 * 21, 21 + 4 * 20]);
    expect(batches.map((b) => b.sheets.length)).toEqual([1, 10, 10, 5]);
  });

  it('AC3: a 700-row sheet → exactly 2 calls (500 + 200), both carrying its association', () => {
    const batches = planImportBatches(parsed([700]));
    expect(batches.map((b) => b.rows.length)).toEqual([500, 200]);
    for (const batch of batches) {
      expect(batch.associations).toEqual([{ code: batchedAssociationCode(0), name: 'BATCH TEST ASSOCIATION A' }]);
    }
    expect(batches.map(describeBatch)).toEqual(['Sheet1 rows 4–503', 'Sheet1 rows 504–703']);
  });

  it('AC4: a 300-row file → exactly 1 call', () => {
    expect(planImportBatches(parsed([300]))).toHaveLength(1);
    expect(planImportBatches(parsed([150, 150]))).toHaveLength(1);
  });

  it('opens a new call for the 11th sheet even when rows are few', () => {
    const batches = planImportBatches(parsed(Array.from({ length: 11 }, () => 1)));
    expect(batches.map((b) => b.sheets.map((s) => s.sheet))).toEqual([
      Array.from({ length: 10 }, (_, i) => `Sheet${i + 1}`),
      ['Sheet11'],
    ]);
  });

  it('fills exactly 500 rows into one call and splits at 501', () => {
    expect(planImportBatches(parsed([250, 250]))).toHaveLength(1);
    expect(planImportBatches(parsed([250, 251])).map((b) => b.rows.length)).toEqual([500, 1]);
  });

  it('plans nothing for no rows and honours custom limits', () => {
    expect(planImportBatches({ associations: [], rows: [] })).toEqual([]);
    const batches = planImportBatches(parsed([5, 5]), { maxSheets: 1, maxRows: 3 });
    expect(batches.map((b) => `${b.sheets[0].sheet}:${b.rows.length}`)).toEqual(['Sheet1:3', 'Sheet1:2', 'Sheet2:3', 'Sheet2:2']);
    expect(() => planImportBatches(parsed([1]), { maxSheets: 0, maxRows: 1 })).toThrow(RangeError);
  });
});

describe('describeBatch', () => {
  it('lists each sheet slice', () => {
    expect(
      describeBatch({
        sheets: [
          { sheet: 'A', firstRow: 4, lastRow: 9, count: 6 },
          { sheet: 'B', firstRow: 7, lastRow: 7, count: 1 },
        ],
      }),
    ).toBe('A rows 4–9, B row 7');
  });
});

describe('mergeImportResults', () => {
  const vendor = (id: string) => ({ id }) as Vendor; // Only the identity matters here.
  const BUSY = 'Many vendors were being registered at the same time. Import this row again';

  it('concatenates created, skipped (busy included) and warnings in call order; dedupes associations', () => {
    const a: ImportResult = {
      created: [vendor('V1'), vendor('V2')],
      skipped: [{ sheet: 'S1', row: 5, reason: 'dup', duplicateOf: { id: 'V0', fullName: 'X' } }],
      warnings: [{ sheet: 'S1', row: 4, message: 'w1' }],
      associations: [{ code: 'BTA', name: 'BTA' }],
      sourceName: 'f.xlsx',
    };
    const b: ImportResult = {
      created: [vendor('V3')],
      skipped: [{ sheet: 'S2', row: 9, reason: BUSY }],
      warnings: [{ sheet: 'S2', row: 4, message: 'w2' }],
      associations: [
        { code: 'BTA', name: 'BATCH TEST ASSOCIATION A' },
        { code: 'BTB', name: 'BATCH TEST ASSOCIATION B' },
      ],
      sourceName: 'f.xlsx',
    };
    const merged = mergeImportResults([a, b], 'f.xlsx');
    expect(merged.created.map((v) => v.id)).toEqual(['V1', 'V2', 'V3']);
    expect(merged.skipped.map((s) => s.reason)).toEqual(['dup', BUSY]);
    expect(merged.warnings.map((w) => w.message)).toEqual(['w1', 'w2']);
    // A real name replaces a code-only placeholder; each code appears once.
    expect(merged.associations).toEqual([
      { code: 'BTA', name: 'BATCH TEST ASSOCIATION A' },
      { code: 'BTB', name: 'BATCH TEST ASSOCIATION B' },
    ]);
    expect(merged.sourceName).toBe('f.xlsx');
  });

  it('keeps the first real association name and returns an empty result for no calls', () => {
    const one = (name: string): ImportResult => ({ created: [], skipped: [], warnings: [], associations: [{ code: 'BTA', name }], sourceName: 's' });
    expect(mergeImportResults([one('FIRST'), one('SECOND')], 's').associations).toEqual([{ code: 'BTA', name: 'FIRST' }]);
    expect(mergeImportResults([], 'none.xlsx')).toEqual({ created: [], skipped: [], warnings: [], associations: [], sourceName: 'none.xlsx' });
  });
});
