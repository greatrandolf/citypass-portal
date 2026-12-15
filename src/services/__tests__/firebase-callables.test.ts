/** `callFunction` passes per-callable client timeouts to `httpsCallable` (no network). */
import { httpsCallable } from 'firebase/functions';

import { callFunction, CALLABLE_TIMEOUT_MS } from '@/services/firebase/callables';

jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/services/firebase/sdk', () => ({ getCallableFunctions: () => 'functions-instance' }));

const mockHttpsCallable = httpsCallable as jest.Mock;

describe('callFunction timeouts', () => {
  beforeEach(() => {
    mockHttpsCallable.mockReset();
    mockHttpsCallable.mockReturnValue(jest.fn(async () => ({ data: { ok: true } })));
  });

  it('gives importVendors a 310 s client timeout (server limit 300 s)', async () => {
    await callFunction('importVendors', { sourceName: 'list.xlsx', associations: [], rows: [] });
    expect(mockHttpsCallable).toHaveBeenCalledWith('functions-instance', 'importVendors', { timeout: 310_000 });
  });

  it('keeps the SDK default (70 s) for issueVendor, above its ~30 s server worst case and 60 s limit', async () => {
    await callFunction('peekNextVendorId');
    expect(mockHttpsCallable).toHaveBeenLastCalledWith('functions-instance', 'peekNextVendorId', {});
    expect(CALLABLE_TIMEOUT_MS.issueVendor).toBeUndefined();
  });
});
