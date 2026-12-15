/**
 * TEST-ONLY in-memory ReportService (replaces the report callables in Jest). Synthetic data only:
 * the names, IDs and the "photo" bytes are invented. "Today" in the seed is FAKE_REPORTS_TODAY
 * (Asia/Manila); tests pin the clock to FAKE_REPORTS_NOW.
 */
import {
  ReportError,
  type InvestigationStatus,
  type ReportDetail,
  type ReportPhotoVariant,
  type ReportRange,
  type ReportService,
  type ReportSummary,
  type ReportUpdateInput,
} from '@/services/reports';

export const FAKE_REPORTS_TODAY = '2026-12-03';
/** Noon on FAKE_REPORTS_TODAY in Manila. */
export const FAKE_REPORTS_NOW = new Date('2026-12-03T12:00:00+08:00');

/** A synthetic JPEG data URI (not a real image). */
export const fakePhotoUri = (scanId: string, variant: ReportPhotoVariant) => `data:image/jpeg;base64,/9j/${variant}-${scanId}`;

const manila = (local: string) => new Date(`${local}+08:00`).toISOString();

function detail(summary: ReportSummary, extra: Partial<ReportDetail> = {}): ReportDetail {
  return {
    ...summary,
    method: 'qr',
    note: summary.notePreview,
    location: null,
    fieldChecks: null,
    vendor: null,
    investigation: { status: summary.investigationStatus, updatedAt: null, updatedByName: null },
    notes: [],
    ...extra,
  };
}

const ANA = { uid: 'insp-ana', name: 'Ana Test' };
const BEN = { uid: 'insp-ben', name: 'Ben Test' };

/** Every result, a legacy report (no investigation/note/photo), no vendor and an unreadable QR. */
export function seedReports(): ReportDetail[] {
  return [
    detail(
      {
        scanId: 'rpt0001',
        scannedAt: manila('2026-12-03T10:42:00'),
        reportedAt: manila('2026-12-03T10:44:00'),
        status: 'id-mismatch',
        checkedId: 'CEB-VND-2026-0001',
        printedId: 'CEB-VND-2026-0007',
        vendorName: 'Juan Test',
        reporter: ANA,
        notePreview: 'Seen at stall 4 near the gate',
        hasPhoto: true,
        hasLocation: true,
        investigationStatus: 'new',
      },
      {
        location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 },
        fieldChecks: [
          { field: 'vendorId', status: 'mismatch' },
          { field: 'fullName', status: 'match' },
          { field: 'expiryDate', status: 'unread' },
        ],
        vendor: {
          id: 'CEB-VND-2026-0001',
          fullName: 'Juan Test',
          associationName: 'TEST VENDORS ASSOCIATION',
          businessType: 'DRY GOODS',
          expiryDate: '2027-11-24',
          status: 'active',
        },
        investigation: { status: 'new', updatedAt: manila('2026-12-03T10:44:00'), updatedByName: 'Ana Test' },
      },
    ),
    detail(
      {
        scanId: 'rpt0002',
        scannedAt: manila('2026-12-03T08:05:00'),
        reportedAt: manila('2026-12-03T08:06:00'),
        status: 'tampered',
        checkedId: null,
        printedId: null,
        vendorName: null,
        reporter: BEN,
        notePreview: null,
        hasPhoto: true,
        hasLocation: false,
        investigationStatus: 'investigating',
      },
      {
        investigation: { status: 'investigating', updatedAt: manila('2026-12-03T09:00:00'), updatedByName: 'Test Officer' },
        notes: [{ at: manila('2026-12-03T09:00:00'), byName: 'Test Officer', text: 'Asked the association', from: 'new', to: 'investigating' }],
      },
    ),
    detail(
      {
        scanId: 'rpt0003',
        scannedAt: manila('2026-12-02T16:20:00'),
        reportedAt: manila('2026-12-02T16:21:00'),
        status: 'not-registered',
        checkedId: 'CEB-VND-2026-0999',
        printedId: null,
        vendorName: null,
        reporter: ANA,
        notePreview: null,
        hasPhoto: false,
        hasLocation: false,
        investigationStatus: 'new',
      },
      { method: 'manual' },
    ),
    detail(
      {
        scanId: 'rpt0004',
        scannedAt: manila('2026-12-01T09:00:00'),
        reportedAt: manila('2026-12-01T09:02:00'),
        status: 'revoked',
        checkedId: 'CEB-VND-2026-0004',
        printedId: null,
        vendorName: 'Maria Test',
        reporter: BEN,
        notePreview: 'Vendor says the pass was renewed',
        hasPhoto: true,
        hasLocation: false,
        investigationStatus: 'resolved',
      },
      {
        vendor: {
          id: 'CEB-VND-2026-0004',
          fullName: 'Maria Test',
          associationName: 'SAMPLE VENDORS ASSOCIATION',
          businessType: 'FRUITS',
          expiryDate: '2027-01-31',
          status: 'revoked',
        },
        investigation: { status: 'resolved', updatedAt: manila('2026-12-01T15:00:00'), updatedByName: 'Test Officer' },
        notes: [{ at: manila('2026-12-01T15:00:00'), byName: 'Test Officer', text: 'Pass is revoked; association told', from: 'new', to: 'resolved' }],
      },
    ),
    detail({
      scanId: 'rpt0005',
      scannedAt: manila('2026-11-20T14:00:00'),
      reportedAt: manila('2026-11-20T14:03:00'),
      status: 'mismatch',
      checkedId: 'CEB-VND-2026-0005',
      printedId: null,
      vendorName: 'Pedro Test',
      reporter: ANA,
      notePreview: null,
      hasPhoto: false,
      hasLocation: false,
      investigationStatus: 'new',
    }),
  ];
}

type Method = 'list' | 'get' | 'photo' | 'update';

export type FakeReportService = ReportService & {
  __reset(): void;
  /** Replaces the stored reports. */
  __load(reports: ReportDetail[]): void;
  /** The next call of `method` rejects with `error` (or every call while `sticky`). */
  __failNext(method: Method, error: Error, sticky?: boolean): void;
  /** `list` reports `truncated: true`. */
  __setTruncated(truncated: boolean): void;
  /** Keeps `update` pending until the returned function is called. */
  __holdUpdates(): () => void;
  /** Keeps `list` pending until the returned function is called. */
  __holdList(): () => void;
  readonly __calls: { list: ReportRange[]; get: string[]; photo: { scanId: string; variant: ReportPhotoVariant }[]; update: { scanId: string; input: ReportUpdateInput }[] };
};

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const manilaDay = (iso: string) => new Date(Date.parse(iso) + MANILA_OFFSET_MS).toISOString().slice(0, 10);

const TRANSITIONS: Record<InvestigationStatus, readonly InvestigationStatus[]> = {
  new: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: ['investigating'],
};

function summaryOf(d: ReportDetail): ReportSummary {
  return {
    scanId: d.scanId,
    scannedAt: d.scannedAt,
    reportedAt: d.reportedAt,
    status: d.status,
    checkedId: d.checkedId,
    printedId: d.printedId,
    vendorName: d.vendorName,
    reporter: d.reporter,
    notePreview: d.notePreview,
    hasPhoto: d.hasPhoto,
    hasLocation: d.hasLocation,
    investigationStatus: d.investigationStatus,
  };
}

export function createFakeReportService(): FakeReportService {
  let reports = new Map(seedReports().map((r) => [r.scanId, r]));
  let truncated = false;
  const failures = new Map<Method, { error: Error; sticky: boolean }>();
  let hold: Promise<void> | null = null;
  let listHold: Promise<void> | null = null;
  const calls: FakeReportService['__calls'] = { list: [], get: [], photo: [], update: [] };

  const fail = (method: Method) => {
    const f = failures.get(method);
    if (!f) return;
    if (!f.sticky) failures.delete(method);
    throw f.error;
  };

  return {
    __calls: calls,
    __reset() {
      reports = new Map(seedReports().map((r) => [r.scanId, r]));
      truncated = false;
      failures.clear();
      hold = null;
      listHold = null;
      calls.list.length = 0;
      calls.get.length = 0;
      calls.photo.length = 0;
      calls.update.length = 0;
    },
    __load(next) {
      reports = new Map(next.map((r) => [r.scanId, r]));
    },
    __failNext(method, error, sticky = false) {
      failures.set(method, { error, sticky });
    },
    __setTruncated(value) {
      truncated = value;
    },
    __holdUpdates() {
      let release: () => void = () => undefined;
      hold = new Promise<void>((resolve) => {
        release = () => {
          hold = null;
          resolve();
        };
      });
      return release;
    },
    __holdList() {
      let release: () => void = () => undefined;
      listHold = new Promise<void>((resolve) => {
        release = () => {
          listHold = null;
          resolve();
        };
      });
      return release;
    },
    async list(range) {
      calls.list.push({ ...range });
      if (listHold) await listHold;
      fail('list');
      const rows = [...reports.values()]
        .filter((r) => manilaDay(r.scannedAt) >= range.from && manilaDay(r.scannedAt) <= range.to)
        .sort((a, b) => Date.parse(b.scannedAt) - Date.parse(a.scannedAt))
        .map(summaryOf);
      return { reports: rows, truncated };
    },
    async get(scanId) {
      calls.get.push(scanId);
      fail('get');
      const found = reports.get(scanId);
      if (!found) throw new ReportError('not-found');
      return { ...found, notes: [...found.notes] };
    },
    async photo(scanId, variant) {
      calls.photo.push({ scanId, variant });
      fail('photo');
      const found = reports.get(scanId);
      if (!found) throw new ReportError('not-found');
      return found.hasPhoto ? fakePhotoUri(scanId, variant) : null;
    },
    async update(scanId, input) {
      calls.update.push({ scanId, input: { ...input } });
      if (hold) await hold;
      fail('update');
      const found = reports.get(scanId);
      if (!found) throw new ReportError('not-found');
      const current = found.investigation.status;
      const text = input.note?.trim() ?? '';
      const target = input.status;
      let from: InvestigationStatus | null = null;
      let to: InvestigationStatus | null = null;
      if (target === undefined || target === current) {
        if (!text) throw new ReportError('invalid', 'Choose a new status or add a note.');
      } else {
        if (!TRANSITIONS[current].includes(target)) throw new ReportError('invalid', 'This report cannot move to that status.');
        if (target === 'resolved' && !text) throw new ReportError('invalid', 'Add a note to resolve this report.');
        from = current;
        to = target;
      }
      const at = new Date().toISOString();
      const next: ReportDetail = {
        ...found,
        investigationStatus: to ?? current,
        investigation: to ? { status: to, updatedAt: at, updatedByName: 'Test Officer' } : found.investigation,
        notes: [{ at, byName: 'Test Officer', text, from, to }, ...found.notes],
      };
      reports.set(scanId, next);
      return { ...next, notes: [...next.notes] };
    },
  };
}
