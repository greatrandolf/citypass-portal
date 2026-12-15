/**
 * batched-import-progress: `useImportVendors` wiring (pick → parse → batches → summary) against the
 * fake vendor service, with the picker and SheetJS reader replaced by synthetic sheets.
 */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';

import { createQueryClient, QueryClient, QueryProvider } from '@packages/tanstack/query';

import type { ImportProgress } from '@/hooks/import-orchestrator';
import { useImportVendors, vendorKeys, type WorkbookImportResult } from '@/hooks/use-vendors';
import { ImportError, VendorError, vendorService, type ImportRequest } from '@/services';
import type { SheetTable } from '@/utils/association-sheet';

import { HEADER_SEX } from '../../../jest/fixtures/association-workbook';
import { batchedWorkbookSpec, specToTables } from '../../../jest/fixtures/batched-workbook';

// The in-memory fake scans every stored vendor per row, so thousands of rows take a few seconds.
jest.setTimeout(60_000);

const mockXls = {
  sheets: [] as SheetTable[],
  /** Progress values seen when `readWorkbook` was called (i.e. during parsing). */
  progressAtRead: [] as ImportProgress[],
  log: [] as ImportProgress[],
};

jest.mock('@/services/xls-import', () => ({
  SPREADSHEET_IMPORT_SUPPORTED: true,
  pickSpreadsheet: jest.fn(async () => ({ name: 'batched-import.xlsx', bytes: new Uint8Array() })),
  readWorkbook: jest.fn(async () => {
    mockXls.progressAtRead = [...mockXls.log];
    return mockXls.sheets;
  }),
}));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryProvider client={client}>{children}</QueryProvider>;

beforeEach(() => {
  client = createQueryClient();
  mockXls.log = [];
  mockXls.progressAtRead = [];
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

/** Unique per test: the fake service keeps vendors across tests, and duplicates are by name. */
let fileNo = 0;
function useFile(rowCounts: number[]) {
  fileNo++;
  const spec = batchedWorkbookSpec(rowCounts, HEADER_SEX).map((sheet) => ({
    ...sheet,
    // Distinct association codes per test file keep earlier tests' vendors from matching.
    title: sheet.title.replace(/^\(BT/, `(F${fileNo}`),
  }));
  mockXls.sheets = specToTables(spec);
}

async function runImport(): Promise<{ value?: WorkbookImportResult | null; error?: unknown }> {
  const { result } = await renderHook(() => useImportVendors(), { wrapper });
  let outcome: { value?: WorkbookImportResult | null; error?: unknown } = {};
  await act(async () => {
    try {
      outcome = { value: await result.current.mutateAsync({ onProgress: (p) => mockXls.log.push(p) }) };
    } catch (error) {
      outcome = { error };
    }
  });
  return outcome;
}

function spyImport(failAtCall?: number, error: Error = new VendorError('import-timeout')) {
  const original = vendorService.importRows.bind(vendorService);
  const calls: ImportRequest[] = [];
  const spy = jest.spyOn(vendorService, 'importRows').mockImplementation(async (request) => {
    calls.push(request);
    if (calls.length === failAtCall) throw error;
    return original(request);
  });
  return { spy, calls };
}

describe('useImportVendors (batched)', () => {
  it('AC1/AC2: 1,200 rows in 25 sheets → sequential calls, 1,200 created, progress 0 during parsing then 100', async () => {
    useFile([700, ...Array.from({ length: 24 }, (_, i) => (i < 20 ? 21 : 20))]);
    const { calls } = spyImport();
    const { value } = await runImport();

    expect(calls.length).toBe(4);
    for (const call of calls) {
      expect(call.rows.length).toBeLessThanOrEqual(500);
      expect(new Set(call.rows.map((r) => r.sheet)).size).toBeLessThanOrEqual(10);
    }
    expect(value?.created).toHaveLength(1200);
    expect(new Set(value?.created.map((v) => v.id)).size).toBe(1200);
    expect(value?.stopped).toBeNull();
    expect(value?.batches?.map((b) => b.status)).toEqual(['imported', 'imported', 'imported', 'imported']);
    expect(mockXls.progressAtRead).toEqual([{ percent: 0, batch: 0, total: 0 }]);
    expect(mockXls.log.at(-1)).toEqual({ percent: 100, batch: 4, total: 4 });
    mockXls.log.slice(1).forEach((p, i) => expect(p.percent).toBeGreaterThanOrEqual(mockXls.log[i].percent));
  });

  it('AC4: a 300-row file → one call, no batch list; a failing single call still rejects', async () => {
    useFile([300]);
    const { calls } = spyImport();
    const { value } = await runImport();
    expect(calls).toHaveLength(1);
    expect(value?.batches).toBeUndefined();
    expect(value?.created).toHaveLength(300);

    jest.restoreAllMocks();
    useFile([300]);
    spyImport(1);
    const failed = await runImport();
    expect(failed.error).toBeInstanceOf(VendorError);
  });

  it('AC5: batch 3 of 5 fails → stopped summary with batches 1–2, vendor list refreshed; re-import finishes', async () => {
    useFile([500, 500, 500, 500, 500]);
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    const { calls } = spyImport(3, new VendorError('busy'));
    const { value } = await runImport();

    expect(calls).toHaveLength(3); // Batch 3 was attempted; 4 and 5 never ran.
    expect(value?.created).toHaveLength(1000);
    expect(value?.stopped).toEqual({ batch: 3, total: 5, percent: 40, reason: new VendorError('busy').message });
    expect(value?.batches?.map((b) => b.status)).toEqual(['imported', 'imported', 'failed', 'not-run', 'not-run']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: vendorKeys.all });

    jest.restoreAllMocks();
    spyImport();
    const again = await runImport();
    expect(again.value?.stopped).toBeNull();
    expect(again.value?.created).toHaveLength(1500);
    expect(again.value?.skipped.filter((s) => s.duplicateOf?.id)).toHaveLength(1000);
  });

  it('AC7: more than 10,000 rows → no call, an error naming the count and the limit', async () => {
    useFile([5000, 5001]);
    const { calls } = spyImport();
    const { error } = await runImport();
    expect(calls).toHaveLength(0);
    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).message).toBe(
      'This file has 10,001 vendor rows; the limit is 10,000 per file. Split it and try again.',
    );
  });
});
