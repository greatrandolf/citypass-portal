/** Callable-backed `ReportService`. Errors are mapped to `ReportError`; raw Firebase messages are never shown. */
import type { CallFn } from '@/services/firebase/callables';
import { functionsCode } from '@/services/firebase/errors';
import { ReportError, type ReportService } from '@/services/reports';

/** The SDK appends the HTTP status to callable messages ("… [400]"). */
function serverMessage(error: unknown): string | undefined {
  if (!(error instanceof Error) || !error.message) return undefined;
  return error.message.replace(/ \[\d{3}\]$/, '');
}

export function toReportError(error: unknown): ReportError {
  if (error instanceof ReportError) return error;
  switch (functionsCode(error)) {
    case 'unavailable':
    case 'deadline-exceeded':
      return new ReportError('network');
    case 'permission-denied':
    case 'unauthenticated':
      return new ReportError('not-authorized');
    case 'not-found':
      return new ReportError('not-found');
    // The backend's invalid-argument messages for reports are app copy ("Add a note to resolve this report.").
    case 'invalid-argument':
    case 'failed-precondition':
      return new ReportError('invalid', serverMessage(error));
    default:
      return new ReportError('unknown');
  }
}

export function createFirebaseReportService({ call }: { call: CallFn }): ReportService {
  async function run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      throw toReportError(error);
    }
  }
  return {
    list: (range) => run(() => call('listScanReports', { from: range.from, to: range.to })),
    get: (scanId) => run(() => call('getScanReport', { scanId })),
    photo: (scanId, variant) => run(async () => (await call('getScanReportPhoto', { scanId, variant })).photo),
    update: (scanId, input) =>
      run(() =>
        call('updateScanReport', {
          scanId,
          ...(input.status ? { status: input.status } : {}),
          ...(input.note !== undefined && input.note.trim() ? { note: input.note.trim() } : {}),
        }),
      ),
  };
}
