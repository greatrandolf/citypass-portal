/** inspector-reports-log AC10, AC13: Manila day grouping, range presets and checks, client filters. Synthetic data. */
import type { ReportSummary } from '@/services/reports';
import {
  activeFilterCount,
  addDays,
  applyReportFilters,
  countSummary,
  formatDayTitle,
  formatManilaTime,
  groupByManilaDay,
  manilaDay,
  NO_FILTERS,
  presetRange,
  RANGE_MESSAGES,
  reportersOf,
  validateRange,
} from '@/utils/report-groups';

const now = new Date('2026-12-08T12:00:00+08:00');

function report(scanId: string, scannedAtManila: string, patch: Partial<ReportSummary> = {}): ReportSummary {
  return {
    scanId,
    scannedAt: new Date(`${scannedAtManila}+08:00`).toISOString(),
    reportedAt: new Date(`${scannedAtManila}+08:00`).toISOString(),
    status: 'tampered',
    checkedId: null,
    printedId: null,
    vendorName: null,
    reporter: { uid: 'u1', name: 'Ana Test' },
    notePreview: null,
    hasPhoto: false,
    hasLocation: false,
    investigationStatus: 'new',
    ...patch,
  };
}

describe('manilaDay and formatting', () => {
  it('uses Manila time: 23:59 and 00:01 fall on different days', () => {
    expect(manilaDay('2026-12-07T15:59:00Z')).toBe('2026-12-07'); // 23:59 Manila
    expect(manilaDay('2026-12-07T16:01:00Z')).toBe('2026-12-08'); // 00:01 Manila
  });

  it('formats times and day titles', () => {
    expect(formatManilaTime('2026-12-08T02:42:00Z')).toBe('10:42 AM');
    expect(formatManilaTime('2026-12-08T04:05:00Z')).toBe('12:05 PM');
    expect(formatManilaTime('2026-12-07T16:01:00Z')).toBe('12:01 AM');
    expect(formatManilaTime('nope')).toBe('');
    expect(formatDayTitle('2026-12-01')).toBe('Tue, Dec 1, 2026');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('groupByManilaDay (AC10)', () => {
  it('Today, Yesterday, then the date; newest first within each day', () => {
    const sections = groupByManilaDay(
      [
        report('a', '2026-12-01T09:00:00'),
        report('b', '2026-12-08T08:00:00'),
        report('c', '2026-12-07T23:59:00'),
        report('d', '2026-12-08T00:01:00'),
        report('e', '2026-12-08T10:42:00'),
        report('f', '2026-12-01T18:00:00'),
      ],
      now,
    );
    expect(sections.map((s) => s.title)).toEqual(['Today', 'Yesterday', 'Tue, Dec 1, 2026']);
    expect(sections.map((s) => s.data.map((r) => r.scanId))).toEqual([['e', 'b', 'd'], ['c'], ['f', 'a']]);
  });

  it('is empty for no reports', () => {
    expect(groupByManilaDay([], now)).toEqual([]);
  });
});

describe('ranges (AC13)', () => {
  it('presets end today in Manila', () => {
    expect(presetRange('today', now)).toEqual({ from: '2026-12-08', to: '2026-12-08' });
    expect(presetRange('7d', now)).toEqual({ from: '2026-12-02', to: '2026-12-08' });
    expect(presetRange('30d', now)).toEqual({ from: '2026-11-09', to: '2026-12-08' });
    // 23:30 UTC on Dec 7 is already Dec 8 in Manila.
    expect(presetRange('today', new Date('2026-12-07T23:30:00Z'))).toEqual({ from: '2026-12-08', to: '2026-12-08' });
  });

  it('validateRange: at most 31 days, from <= to, no future end, real dates', () => {
    expect(validateRange('2026-11-08', '2026-12-08', now)).toBeNull();
    expect(validateRange('2026-11-07', '2026-12-08', now)).toBe(RANGE_MESSAGES.length);
    expect(validateRange('2026-12-08', '2026-12-07', now)).toBe(RANGE_MESSAGES.order);
    expect(validateRange('2026-12-08', '2026-12-09', now)).toBe(RANGE_MESSAGES.future);
    expect(validateRange('2026-02-30', '2026-03-01', now)).toBe(RANGE_MESSAGES.format);
    expect(validateRange('', '2026-12-08', now)).toBe(RANGE_MESSAGES.format);
  });
});

describe('filters', () => {
  const rows = [
    report('a', '2026-12-08T09:00:00', { reporter: { uid: 'u1', name: 'Ana Test' }, status: 'tampered', investigationStatus: 'new' }),
    report('b', '2026-12-08T10:00:00', { reporter: { uid: 'u2', name: 'Ben Test' }, status: 'revoked', investigationStatus: 'resolved' }),
    report('c', '2026-12-08T11:00:00', { reporter: { uid: 'u2', name: '' }, status: 'tampered', investigationStatus: 'investigating' }),
  ];

  it('combines reporter, result and investigation; no filter keeps every row', () => {
    expect(applyReportFilters(rows, NO_FILTERS).map((r) => r.scanId)).toEqual(['a', 'b', 'c']);
    expect(applyReportFilters(rows, { ...NO_FILTERS, reporterUid: 'u2' }).map((r) => r.scanId)).toEqual(['b', 'c']);
    expect(applyReportFilters(rows, { ...NO_FILTERS, status: 'tampered' }).map((r) => r.scanId)).toEqual(['a', 'c']);
    expect(applyReportFilters(rows, { reporterUid: 'u2', status: 'tampered', investigation: 'investigating' }).map((r) => r.scanId)).toEqual(['c']);
    expect(applyReportFilters(rows, { ...NO_FILTERS, investigation: 'new', reporterUid: 'u2' })).toEqual([]);
    expect(activeFilterCount({ reporterUid: 'u2', status: '', investigation: 'new' })).toBe(2);
  });

  it('lists distinct reporters by name and counts new reports', () => {
    expect(reportersOf(rows)).toEqual([
      { uid: 'u1', name: 'Ana Test' },
      { uid: 'u2', name: 'Ben Test' },
    ]);
    expect(countSummary(rows)).toBe('3 reports · 1 new');
    expect(countSummary(rows.slice(0, 1))).toBe('1 report · 1 new');
  });
});
