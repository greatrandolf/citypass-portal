/** Sequential batched-import runner against the in-memory fake vendor service. Synthetic data only. */
import { runBatchedImport, type ImportProgress } from '@/hooks/import-orchestrator';
import { VendorError, type ImportRequest, type ImportResult } from '@/services/vendors';
import { parseAssociationWorkbook } from '@/utils/association-sheet';
import { planImportBatches, type ImportBatch } from '@/utils/import-batches';

import { HEADER_SEX } from '../../../jest/fixtures/association-workbook';
import { batchedWorkbookSpec, specToTables } from '../../../jest/fixtures/batched-workbook';
import { createFakeVendorService, FAKE_DUPLICATE_REASON } from '../../../jest/fakes/vendors';

const today = new Date(2026, 10, 25);
const SOURCE = 'batched-import.xlsx';
const BUSY = 'Many vendors were being registered at the same time. Import this row again';

function plan(rowCounts: number[]) {
  const workbook = parseAssociationWorkbook(specToTables(batchedWorkbookSpec(rowCounts, HEADER_SEX)), today);
  return { workbook, batches: planImportBatches(workbook) };
}

/** 25 sheets, 1,200 rows, one 700-row sheet. */
const AC1_COUNTS = [700, ...Array.from({ length: 24 }, (_, i) => (i < 20 ? 21 : 20))];

/** The fake service, recording each request and how many calls overlapped. */
function recordingService() {
  const service = createFakeVendorService({ vendors: [], associations: [] });
  const calls: ImportRequest[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const importRows = async (batch: ImportBatch): Promise<ImportResult> => {
    const request = { sourceName: SOURCE, associations: batch.associations, rows: batch.rows };
    calls.push(request);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      await new Promise((resolve) => setTimeout(resolve, 0)); // Let a parallel call start, if any would.
      return await service.importRows(request);
    } finally {
      inFlight--;
    }
  };
  return { service, calls, importRows, maxInFlight: () => maxInFlight };
}

function progressLog() {
  const values: ImportProgress[] = [];
  return { values, onProgress: (p: ImportProgress) => values.push(p) };
}

function expectNonDecreasing(values: readonly ImportProgress[]) {
  values.slice(1).forEach((p, i) => expect(p.percent).toBeGreaterThanOrEqual(values[i].percent));
}

describe('runBatchedImport', () => {
  it('AC1/AC2: imports 1,200 rows in sequential calls, each row created once; progress 0 → 100 only at the end', async () => {
    const { workbook, batches } = plan(AC1_COUNTS);
    const fake = recordingService();
    const log = progressLog();
    let resolvedCalls = 0;
    const outcome = await runBatchedImport(
      batches,
      async (batch) => {
        // 100% must never be reported while a call is still pending.
        expect(log.values.at(-1)?.percent).toBeLessThan(100);
        const result = await fake.importRows(batch);
        resolvedCalls++;
        return result;
      },
      log.onProgress,
      SOURCE,
    );

    expect(outcome.status).toBe('complete');
    if (outcome.status !== 'complete') return;
    expect(fake.maxInFlight()).toBe(1);
    expect(fake.calls).toHaveLength(batches.length);
    for (const call of fake.calls) {
      expect(call.rows.length).toBeLessThanOrEqual(500);
      expect(new Set(call.rows.map((r) => r.sheet)).size).toBeLessThanOrEqual(10);
    }
    // Sheet order: the calls' rows, concatenated, are the file's rows in order.
    expect(fake.calls.flatMap((c) => c.rows).map((r) => `${r.sheet}#${r.row}`)).toEqual(
      workbook.rows.map((r) => `${r.sheet}#${r.row}`),
    );
    expect(outcome.result.created).toHaveLength(1200);
    expect(new Set(outcome.result.created.map((v) => `${v.associationCode}|${v.fullName}`)).size).toBe(1200);
    expect(outcome.result.skipped).toEqual([]);
    expect(outcome.result.associations).toHaveLength(25);

    // AC2
    expect(log.values[0]).toEqual({ percent: 0, batch: 1, total: batches.length });
    expectNonDecreasing(log.values);
    expect(log.values.filter((p) => p.percent === 100)).toEqual([{ percent: 100, batch: batches.length, total: batches.length }]);
    expect(log.values.at(-1)?.percent).toBe(100);
    expect(resolvedCalls).toBe(batches.length);
    // Before batch 2: 500 of 1,200 rows → 41%.
    expect(log.values[1]).toEqual({ percent: 41, batch: 2, total: 4 });
  });

  it('AC3: one 700-row sheet → 2 calls (500 + 200), both with the association', async () => {
    const fake = recordingService();
    const { batches } = plan([700]);
    const outcome = await runBatchedImport(batches, fake.importRows, () => {}, SOURCE);
    expect(fake.calls.map((c) => c.rows.length)).toEqual([500, 200]);
    expect(fake.calls.map((c) => c.associations.map((a) => a.code))).toEqual([['BTA'], ['BTA']]);
    expect(outcome.status === 'complete' && outcome.result.created).toHaveLength(700);
  });

  it('AC4: a 300-row file → exactly 1 call', async () => {
    const fake = recordingService();
    const log = progressLog();
    await runBatchedImport(plan([300]).batches, fake.importRows, log.onProgress, SOURCE);
    expect(fake.calls).toHaveLength(1);
    expect(log.values).toEqual([
      { percent: 0, batch: 1, total: 1 },
      { percent: 100, batch: 1, total: 1 },
    ]);
  });

  it.each([
    ['network', new VendorError('unknown')],
    ['timeout', new VendorError('import-timeout')],
    ['busy', new VendorError('busy')],
  ])('AC5: batch 3 of 5 fails (%s) → stops, keeps batches 1–2; re-import skips them and creates the rest', async (_kind, error) => {
    const { batches } = plan([500, 500, 500, 500, 500]);
    expect(batches).toHaveLength(5);
    const fake = recordingService();
    const log = progressLog();
    const outcome = await runBatchedImport(
      batches,
      (batch, index) => (index === 2 ? Promise.reject(error) : fake.importRows(batch)),
      log.onProgress,
      SOURCE,
    );

    expect(outcome.status).toBe('stopped');
    if (outcome.status !== 'stopped') return;
    expect(fake.calls).toHaveLength(2); // No later batch ran.
    expect(outcome.stoppedAt).toEqual({ batch: 3, total: 5, percent: 40 });
    expect(outcome.completedBatches).toBe(2);
    expect(outcome.cause).toBe(error);
    expect(outcome.partial.created).toHaveLength(1000);
    expectNonDecreasing(log.values);
    expect(log.values.some((p) => p.percent === 100)).toBe(false);

    // Re-import the same file (no retry inside the run): saved rows are duplicates, the rest are created.
    const again = await runBatchedImport(batches, fake.importRows, () => {}, SOURCE);
    expect(again.status).toBe('complete');
    if (again.status !== 'complete') return;
    expect(again.result.created).toHaveLength(1500);
    expect(again.result.skipped).toHaveLength(1000);
    expect(again.result.skipped.every((s) => s.reason === FAKE_DUPLICATE_REASON && !!s.duplicateOf?.id)).toBe(true);
  });

  it('a busy-deadline partial result is merged and the run continues', async () => {
    const { batches } = plan([500, 500, 200]);
    const fake = recordingService();
    const outcome = await runBatchedImport(
      batches,
      async (batch, index) => {
        if (index !== 1) return fake.importRows(batch);
        // The server reached 300 rows before its contention deadline; the rest are busy-skipped.
        const done = await fake.importRows({ ...batch, rows: batch.rows.slice(0, 300) });
        return { ...done, skipped: batch.rows.slice(300).map((r) => ({ sheet: r.sheet, row: r.row, reason: BUSY })) };
      },
      () => {},
      SOURCE,
    );
    expect(outcome.status).toBe('complete');
    if (outcome.status !== 'complete') return;
    expect(fake.calls).toHaveLength(3);
    expect(outcome.result.created).toHaveLength(1000);
    expect(outcome.result.skipped.filter((s) => s.reason === BUSY)).toHaveLength(200);
  });

  it('a failure in the first batch stops at 0% and makes no further call', async () => {
    const { batches } = plan([500, 10]);
    const importRows = jest.fn().mockRejectedValue(new VendorError('busy'));
    const outcome = await runBatchedImport(batches, importRows, () => {}, SOURCE);
    expect(importRows).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ status: 'stopped', stoppedAt: { batch: 1, total: 2, percent: 0 }, completedBatches: 0 });
  });

  it('no batches → no call, no progress, an empty result', async () => {
    const importRows = jest.fn();
    const log = progressLog();
    const outcome = await runBatchedImport([], importRows, log.onProgress, SOURCE);
    expect(importRows).not.toHaveBeenCalled();
    expect(log.values).toEqual([]);
    expect(outcome).toEqual({
      status: 'complete',
      completedBatches: 0,
      result: { created: [], skipped: [], warnings: [], associations: [], sourceName: SOURCE },
    });
  });
});
