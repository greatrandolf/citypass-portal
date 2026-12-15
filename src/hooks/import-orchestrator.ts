/**
 * Runs a batched vendor import: one `importVendors` call per batch, strictly one at a time (each
 * call must commit before the next so cross-batch duplicates are caught). The service is injected,
 * so this is tested with a fake.
 *
 * No automatic retry: a failing batch stops the run. The server keeps what earlier batches saved,
 * and importing the same file again skips those rows as duplicates.
 */
import type { ImportResult } from '@/services/vendors';
import { batchRowCount, mergeImportResults, type ImportBatch } from '@/utils/import-batches';

/**
 * Import progress. `batch`/`total` are 0 while the file is still being read and parsed (before the
 * batches are known); then `batch` is the 1-based batch in flight.
 */
export type ImportProgress = { percent: number; batch: number; total: number };

/** Progress before any batch is known (file being read and parsed). */
export const IMPORT_PROGRESS_START: ImportProgress = { percent: 0, batch: 0, total: 0 };

/** Where a run stopped: the failed batch (1-based), the batch count, and the percent reached. */
export type ImportStop = { batch: number; total: number; percent: number };

export type BatchedImportOutcome =
  | { status: 'complete'; result: ImportResult; completedBatches: number }
  | {
      status: 'stopped';
      /** Merged results of the batches that finished before the failure. */
      partial: ImportResult;
      completedBatches: number;
      stoppedAt: ImportStop;
      /** The failed call's error (network, `import-timeout`, `busy`, …). */
      cause: unknown;
    };

function percentOf(processed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((processed / total) * 100));
}

/**
 * Calls `importRows` for each batch in order. `onProgress` gets percent = floor(processed rows /
 * total rows × 100): 0 before the first call, and 100 only once the last call has resolved.
 * A busy-deadline partial result (busy-skipped rows) is a normal result: it is merged and the run
 * continues. Any thrown error stops the run; no later batch is called.
 */
export async function runBatchedImport(
  batches: readonly ImportBatch[],
  importRows: (batch: ImportBatch, index: number) => Promise<ImportResult>,
  onProgress: (progress: ImportProgress) => void,
  sourceName: string,
): Promise<BatchedImportOutcome> {
  const total = batches.length;
  const totalRows = batchRowCount(batches);
  const results: ImportResult[] = [];
  let processed = 0;

  for (let i = 0; i < total; i++) {
    const percent = percentOf(processed, totalRows);
    onProgress({ percent, batch: i + 1, total });
    try {
      results.push(await importRows(batches[i], i));
    } catch (cause) {
      return {
        status: 'stopped',
        partial: mergeImportResults(results, sourceName),
        completedBatches: i,
        stoppedAt: { batch: i + 1, total, percent },
        cause,
      };
    }
    processed += batches[i].rows.length;
  }
  if (total > 0) onProgress({ percent: 100, batch: total, total });
  return { status: 'complete', result: mergeImportResults(results, sourceName), completedBatches: total };
}
