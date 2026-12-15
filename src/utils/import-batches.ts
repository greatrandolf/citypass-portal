/**
 * Splits a parsed workbook into `importVendors` calls and merges the calls' results. Pure (no
 * service, no React): the runner is `src/hooks/import-orchestrator.ts`.
 *
 * The backend accepts at most 500 rows per call, so larger files are sent in sequential batches.
 * Each call commits before the next starts, which is what lets the backend report rows of a later
 * batch as duplicates of rows saved by an earlier one.
 */
import { MAX_IMPORT_ROWS } from '@/services/import-error';
import type { Association, ImportResult, ImportRow } from '@/services/vendors';

export type ImportBatchLimits = { maxSheets: number; maxRows: number };

/** At most 10 sheets and 500 rows per `importVendors` call. */
export const IMPORT_BATCH_LIMITS: ImportBatchLimits = { maxSheets: 10, maxRows: MAX_IMPORT_ROWS };

/** The rows of one sheet that a batch carries (1-based sheet rows, inclusive). */
export type BatchSheetRef = { sheet: string; firstRow: number; lastRow: number; count: number };

export type ImportBatch = {
  /** Only the associations this batch's rows reference. */
  associations: Association[];
  rows: ImportRow[];
  /** The sheet slices in this batch, in file order. */
  sheets: BatchSheetRef[];
};

/**
 * Groups rows into batches in sheet order. A batch is closed when it holds `maxRows` rows or when
 * the next row's sheet would be its `maxSheets + 1`-th sheet. A sheet larger than the room left is
 * split across batches, and each part carries that sheet's association.
 */
export function planImportBatches(
  parsed: { associations: readonly Association[]; rows: readonly ImportRow[] },
  limits: ImportBatchLimits = IMPORT_BATCH_LIMITS,
): ImportBatch[] {
  if (limits.maxRows < 1 || limits.maxSheets < 1) throw new RangeError('Batch limits must be at least 1.');
  const batches: ImportBatch[] = [];
  let current: ImportBatch | null = null;

  for (const row of parsed.rows) {
    const lastSheet: BatchSheetRef | undefined = current?.sheets[current.sheets.length - 1];
    const newSheet = lastSheet?.sheet !== row.sheet;
    if (!current || current.rows.length >= limits.maxRows || (newSheet && current.sheets.length >= limits.maxSheets)) {
      current = { associations: [], rows: [], sheets: [] };
      batches.push(current);
    }
    current.rows.push(row);
    const tail = current.sheets[current.sheets.length - 1];
    if (tail && tail.sheet === row.sheet) {
      tail.lastRow = row.row;
      tail.count++;
    } else {
      current.sheets.push({ sheet: row.sheet, firstRow: row.row, lastRow: row.row, count: 1 });
    }
  }

  for (const batch of batches) {
    const codes = new Set(batch.rows.map((r) => r.associationCode));
    batch.associations = parsed.associations.filter((a) => codes.has(a.code));
  }
  return batches;
}

/** Total rows across batches. */
export function batchRowCount(batches: readonly ImportBatch[]): number {
  return batches.reduce((sum, b) => sum + b.rows.length, 0);
}

/** "Sheet1 rows 4–503, Sheet2 rows 4–10" for the summary's batch list. */
export function describeBatch(batch: Pick<ImportBatch, 'sheets'>): string {
  return batch.sheets
    .map((s) => (s.firstRow === s.lastRow ? `${s.sheet} row ${s.firstRow}` : `${s.sheet} rows ${s.firstRow}–${s.lastRow}`))
    .join(', ');
}

/**
 * Combines the results of the batches that ran: created, skipped (duplicates and busy-skipped rows
 * alike) and warnings are concatenated in call order; associations are deduplicated by code, a
 * later real name replacing a code-only placeholder.
 */
export function mergeImportResults(results: readonly ImportResult[], sourceName: string): ImportResult {
  const associations: Association[] = [];
  const index = new Map<string, number>();
  for (const result of results) {
    for (const a of result.associations) {
      const known = index.get(a.code);
      if (known === undefined) {
        index.set(a.code, associations.length);
        associations.push(a);
      } else if (associations[known].name === a.code && a.name !== a.code) {
        associations[known] = a;
      }
    }
  }
  return {
    created: results.flatMap((r) => r.created),
    skipped: results.flatMap((r) => r.skipped),
    warnings: results.flatMap((r) => r.warnings),
    associations,
    sourceName: results[0]?.sourceName ?? sourceName,
  };
}
