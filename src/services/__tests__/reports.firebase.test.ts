/** inspector-reports-log: the callable-backed ReportService (requests and error mapping). */
import type { CallFn } from '@/services/firebase/callables';
import { REPORT_ERROR_MESSAGES, ReportError } from '@/services/reports';
import { createFirebaseReportService, toReportError } from '@/services/reports.firebase';

const service = (call: jest.Mock) => createFirebaseReportService({ call: call as unknown as CallFn });

describe('createFirebaseReportService', () => {
  it('sends the four callables with the expected payloads', async () => {
    const call = jest.fn(async (name: string) => (name === 'getScanReportPhoto' ? { photo: 'data:image/jpeg;base64,xx' } : { ok: name }));
    const s = service(call);
    await s.list({ from: '2026-12-02', to: '2026-12-08' });
    await s.get('scan1');
    await expect(s.photo('scan1', 'thumb')).resolves.toBe('data:image/jpeg;base64,xx');
    await s.update('scan1', { status: 'resolved', note: '  Closed  ' });
    await s.update('scan1', { status: 'investigating', note: '   ' });
    await s.update('scan1', { note: 'Called' });
    expect(call.mock.calls).toEqual([
      ['listScanReports', { from: '2026-12-02', to: '2026-12-08' }],
      ['getScanReport', { scanId: 'scan1' }],
      ['getScanReportPhoto', { scanId: 'scan1', variant: 'thumb' }],
      ['updateScanReport', { scanId: 'scan1', status: 'resolved', note: 'Closed' }],
      ['updateScanReport', { scanId: 'scan1', status: 'investigating' }],
      ['updateScanReport', { scanId: 'scan1', note: 'Called' }],
    ]);
  });

  it('returns null when the report has no photo', async () => {
    await expect(service(jest.fn(async () => ({ photo: null }))).photo('s', 'full')).resolves.toBeNull();
  });

  it('maps callable errors to ReportError codes; raw messages are not shown except the invalid-argument app copy', async () => {
    const cases: [string, string][] = [
      ['functions/unavailable', 'network'],
      ['functions/deadline-exceeded', 'network'],
      ['functions/permission-denied', 'not-authorized'],
      ['functions/unauthenticated', 'not-authorized'],
      ['functions/not-found', 'not-found'],
      ['functions/internal', 'unknown'],
    ];
    for (const [code, expected] of cases) {
      const error = await service(jest.fn().mockRejectedValue({ code, message: 'raw firebase text' }))
        .get('s')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ReportError);
      expect((error as ReportError).code).toBe(expected);
      expect((error as ReportError).message).toBe(REPORT_ERROR_MESSAGES[expected as keyof typeof REPORT_ERROR_MESSAGES]);
    }
    const invalid = toReportError(Object.assign(new Error('Add a note to resolve this report. [400]'), { code: 'functions/invalid-argument' }));
    expect(invalid.code).toBe('invalid');
    expect(invalid.message).toBe('Add a note to resolve this report.');
  });
});
