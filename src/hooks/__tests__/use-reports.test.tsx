/** inspector-reports-log AC18: photos stay in memory (≤ 5 min after use), never in web storage; queries are officer-only. */
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';

import { createQueryClient, QueryClient, QueryProvider } from '@packages/tanstack/query';

import { AuthProvider } from '@/hooks/use-auth';
import { REPORT_PHOTO_GC_MS, reportKeys, useReportPhoto, useReportQuery, useReportsQuery } from '@/hooks/use-reports';
import { authService, ReportError, reportService } from '@/services';

import { fakePhotoUri, TEST_STAFF, type FakeAuthService, type FakeReportService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeReports = reportService as FakeReportService;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryProvider client={client}>
    <AuthProvider>{children}</AuthProvider>
  </QueryProvider>
);

beforeEach(() => {
  client = createQueryClient();
  fakeAuth.__reset();
  fakeReports.__reset();
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

describe('useReportPhoto', () => {
  it('keeps the data URI in the query cache only, for at most 5 minutes after use', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const storage = { setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn(), clear: jest.fn(), key: jest.fn(), length: 0 };
    const g = globalThis as { localStorage?: unknown; sessionStorage?: unknown };
    const saved = { local: g.localStorage, session: g.sessionStorage };
    g.localStorage = storage;
    g.sessionStorage = storage;
    try {
      const { result } = await renderHook(() => useReportPhoto('rpt0001', 'full'), { wrapper });
      await waitFor(() => expect(result.current.data).toBe(fakePhotoUri('rpt0001', 'full')));
      expect(REPORT_PHOTO_GC_MS).toBeLessThanOrEqual(5 * 60_000);
      const cached = client.getQueryCache().find({ queryKey: reportKeys.photo('rpt0001', 'full') });
      expect(cached?.gcTime).toBeLessThanOrEqual(5 * 60_000);
      expect(storage.setItem).not.toHaveBeenCalled();
    } finally {
      g.localStorage = saved.local;
      g.sessionStorage = saved.session;
    }
  });

  it('sends no request for a report without a photo', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const { result } = await renderHook(() => useReportPhoto('rpt0003', 'thumb', false), { wrapper });
    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'));
    expect(fakeReports.__calls.photo).toEqual([]);
  });
});

describe('officer-only queries', () => {
  it.each(['inspector', 'admin', 'streetSweeper'] as const)('%s: no report request is sent', async (who) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    await renderHook(
      () => {
        useReportsQuery({ from: '2026-12-01', to: '2026-12-03' });
        useReportQuery('rpt0001');
        useReportPhoto('rpt0001', 'thumb');
      },
      { wrapper },
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fakeReports.__calls).toEqual({ list: [], get: [], photo: [], update: [] });
  });

  it('an invalid scan ID format sends no request', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const { result } = await renderHook(() => useReportQuery('../etc'), { wrapper });
    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'));
    expect(fakeReports.__calls.get).toEqual([]);
  });
});

// Fix cycle 1, defect 6: with the app's retry policy (one retry outside Jest), a deterministic
// answer (not-found, not-authorized, invalid) was requested twice. A network error still retries.
describe('retries (production policy)', () => {
  beforeEach(() => {
    // The app's client outside tests: retry once (no delay here).
    client = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 0, refetchOnWindowFocus: false } } });
    fakeAuth.__signInAs(TEST_STAFF.officer);
  });

  it.each(['not-found', 'not-authorized', 'invalid'] as const)('detail: %s is final (one request)', async (code) => {
    fakeReports.__failNext('get', new ReportError(code), true);
    const { result } = await renderHook(() => useReportQuery('rpt0001'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fakeReports.__calls.get).toEqual(['rpt0001']);
  });

  it.each(['not-found', 'not-authorized', 'invalid'] as const)('photo: %s is final (one request)', async (code) => {
    fakeReports.__failNext('photo', new ReportError(code), true);
    const { result } = await renderHook(() => useReportPhoto('rpt0001', 'full'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fakeReports.__calls.photo).toHaveLength(1);
  });

  it('a network error is still retried once (detail and photo)', async () => {
    fakeReports.__failNext('get', new ReportError('network'), true);
    const detail = await renderHook(() => useReportQuery('rpt0001'), { wrapper });
    await waitFor(() => expect(detail.result.current.isError).toBe(true));
    expect(fakeReports.__calls.get).toEqual(['rpt0001', 'rpt0001']);

    fakeReports.__failNext('photo', new ReportError('network'), true);
    const photo = await renderHook(() => useReportPhoto('rpt0001', 'full'), { wrapper });
    await waitFor(() => expect(photo.result.current.isError).toBe(true));
    expect(fakeReports.__calls.photo).toHaveLength(2);
  });

  it('under the test client (retry off) nothing is retried', async () => {
    client = createQueryClient();
    fakeReports.__failNext('get', new ReportError('network'), true);
    const { result } = await renderHook(() => useReportQuery('rpt0001'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fakeReports.__calls.get).toEqual(['rpt0001']);
  });
});
