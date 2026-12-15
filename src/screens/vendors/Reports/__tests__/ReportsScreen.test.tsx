/**
 * Inspection Reports list (inspector-reports-log AC10, AC11, AC13, AC14, AC17). Native Jest project,
 * real routes, in-memory report fake (synthetic data). The clock is pinned to FAKE_REPORTS_NOW.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { authService, ReportError, reportService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { setOsColorScheme } from '../../../../../jest/os-color-scheme';
import { TEST_STAFF, type FakeAuthService, type FakeReportService } from '../../../../../jest/fakes';
import { PHOTO_UNAVAILABLE } from '../ReportThumb';
import { REPORTS_TEXT } from '../ReportsScreen';

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.mock('@/hooks/use-now', () => ({ useNow: () => jest.requireActual('../../../../../jest/fakes/reports').FAKE_REPORTS_NOW }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => jest.requireActual('../../../../../jest/os-color-scheme').colorSchemeModule);

const fakeAuth = authService as FakeAuthService;
const fakeReports = reportService as FakeReportService;

beforeEach(() => {
  mockWidth = 1440;
  setOsColorScheme('light');
  fakeAuth.__reset();
  fakeReports.__reset();
  fakeAuth.__signInAs(TEST_STAFF.officer);
});
afterEach(() => jest.restoreAllMocks());

const rowIds = () => screen.queryAllByTestId(/^report-row-/).map((el) => String(el.props.testID).replace('report-row-', ''));
const groupTitles = () => screen.queryAllByTestId(/^report-group-/).map((el) => String(el.props.testID).replace('report-group-', ''));

async function open() {
  const r = await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
  expect(await screen.findByTestId('report-row-rpt0001')).toBeOnTheScreen();
  return r;
}

async function choose(selectTestId: string, value: string) {
  await fireEvent.press(screen.getByTestId(selectTestId));
  await fireEvent.press(await screen.findByTestId(`${selectTestId}-option-${value}`));
}

describe('grouping and rows (AC10, AC11)', () => {
  it('loads the last 7 days and groups Today, Yesterday, Tue, Dec 1, 2026 with newest first', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Inspection Reports' })).toBeOnTheScreen();
    expect(fakeReports.__calls.list).toEqual([{ from: '2026-11-27', to: '2026-12-03' }]);
    expect(groupTitles()).toEqual(['Today', 'Yesterday', 'Tue, Dec 1, 2026']);
    expect(rowIds()).toEqual(['rpt0001', 'rpt0002', 'rpt0003', 'rpt0004']);
    expect(screen.getByTestId('reports-count')).toHaveTextContent('4 reports · 2 new');
  });

  it('each row shows time, result with icon, vendor, reporter, note, photo and status, with a full label', async () => {
    mockWidth = 375;
    await open();
    const row = within(screen.getByTestId('report-row-rpt0001'));
    expect(row.getByText('10:42 AM')).toBeOnTheScreen();
    expect(row.getByText('Fake ID Card')).toBeOnTheScreen();
    expect(row.getByText('QR code owner: Juan Test')).toBeOnTheScreen();
    expect(row.getByText('Reported by Ana Test')).toBeOnTheScreen();
    expect(row.getByText('Seen at stall 4 near the gate')).toBeOnTheScreen();
    expect(row.getByText('New')).toBeOnTheScreen();
    // Thumbnails are decorative (hidden from assistive tech); the row label says "no photo" when there is none.
    expect(screen.getByTestId('report-thumb-rpt0001', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Fake ID Card, QR code owner: Juan Test, 10:42 AM, reported by Ana Test, New' })).toBeOnTheScreen();

    // Unreadable QR and unknown vendor lines; "No photo" placeholder.
    expect(within(screen.getByTestId('report-row-rpt0002')).getByText('Fake QR code')).toBeOnTheScreen();
    const unknown = within(screen.getByTestId('report-row-rpt0003'));
    expect(unknown.getByText('Unknown vendor · CEB-VND-2026-0999')).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-thumb-rpt0003', { includeHiddenElements: true })).getByText('No photo', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: /^Not Found, Unknown vendor · CEB-VND-2026-0999, 4:20 PM, reported by Ana Test, New, no photo$/ })).toBeOnTheScreen();
  });

  it('loads thumbnails only for reports with a photo', async () => {
    await open();
    await waitFor(() => expect(fakeReports.__calls.photo.map((c) => c.scanId).sort()).toEqual(['rpt0001', 'rpt0002', 'rpt0004']));
    expect(fakeReports.__calls.photo.every((c) => c.variant === 'thumb')).toBe(true);
  });

  // Fix cycle 1, defect 8: a thumbnail that cannot be loaded looked like a placeholder, and the row
  // label still implied a photo.
  it('a thumbnail that cannot be loaded says "Photo unavailable", and so does the row label', async () => {
    mockWidth = 375;
    fakeReports.__failNext('photo', new ReportError('network'), true);
    await open();
    const thumb = screen.getByTestId('report-thumb-rpt0001', { includeHiddenElements: true });
    // "Photo unavailable", with soft hyphens so it fits the 56 px frame.
    expect(PHOTO_UNAVAILABLE.replace(/\u00AD/g, '')).toBe('Photo unavailable');
    await waitFor(() => expect(within(thumb).getByText(PHOTO_UNAVAILABLE, { includeHiddenElements: true })).toBeOnTheScreen());
    expect(screen.getByRole('link', { name: 'Fake ID Card, QR code owner: Juan Test, 10:42 AM, reported by Ana Test, New, photo unavailable' })).toBeOnTheScreen();
    // A report without a photo is unchanged.
    expect(within(screen.getByTestId('report-thumb-rpt0003', { includeHiddenElements: true })).getByText('No photo', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('activating a row opens its detail', async () => {
    const r = await open();
    await fireEvent.press(screen.getByTestId('report-row-rpt0002'));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/reports/rpt0002'));
  });
});

describe('filters (AC13)', () => {
  it('Today and Last 30 days refetch with the matching range', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Today' }));
    await waitFor(() => expect(rowIds()).toEqual(['rpt0001', 'rpt0002']));
    expect(fakeReports.__calls.list.at(-1)).toEqual({ from: '2026-12-03', to: '2026-12-03' });
    await fireEvent.press(screen.getByRole('radio', { name: 'Last 30 days' }));
    await waitFor(() => expect(rowIds()).toContain('rpt0005'));
    expect(fakeReports.__calls.list.at(-1)).toEqual({ from: '2026-11-04', to: '2026-12-03' });
    expect(groupTitles().at(-1)).toBe('Fri, Nov 20, 2026');
  });

  it('a custom range over 31 days or reversed shows an inline error and sends no request', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Custom' }));
    const before = fakeReports.__calls.list.length;
    await fireEvent.changeText(screen.getByLabelText('From'), '2026-10-01');
    expect(screen.getByTestId('report-range-error')).toHaveTextContent('Choose at most 31 days.');
    await fireEvent.changeText(screen.getByLabelText('From'), '2026-12-04');
    expect(screen.getByTestId('report-range-error')).toHaveTextContent('The start date must be on or before the end date.');
    expect(screen.getByText(REPORTS_TEXT.invalidRange)).toBeOnTheScreen();
    expect(fakeReports.__calls.list).toHaveLength(before);

    await fireEvent.changeText(screen.getByLabelText('From'), '2026-11-15');
    await waitFor(() => expect(rowIds()).toContain('rpt0005'));
    expect(fakeReports.__calls.list.at(-1)).toEqual({ from: '2026-11-15', to: '2026-12-03' });
  });

  it('Reported by, Result and Investigation filter the loaded rows without a request; Clear filters restores them', async () => {
    await open();
    const calls = fakeReports.__calls.list.length;
    await choose('report-filter-reporter', 'insp-ben');
    expect(rowIds()).toEqual(['rpt0002', 'rpt0004']);
    await choose('report-filter-status', 'revoked');
    expect(rowIds()).toEqual(['rpt0004']);
    await choose('report-filter-investigation', 'new');
    expect(rowIds()).toEqual([]);
    expect(screen.getByText(REPORTS_TEXT.emptyFilters)).toBeOnTheScreen();
    expect(fakeReports.__calls.list).toHaveLength(calls);

    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(rowIds()).toEqual(['rpt0001', 'rpt0002', 'rpt0003', 'rpt0004']);
    expect(fakeReports.__calls.list).toHaveLength(calls);
  });
});

describe('states (AC14)', () => {
  it('loading shows the busy state, then the rows', async () => {
    const release = fakeReports.__holdList();
    await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
    const busy = await screen.findByLabelText(REPORTS_TEXT.loading);
    expect(busy).toHaveProp('aria-busy', true);
    await act(async () => release());
    expect(await screen.findByTestId('report-row-rpt0001')).toBeOnTheScreen();
  });

  it('an empty range says so', async () => {
    fakeReports.__load([]);
    await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
    expect(await screen.findByText(REPORTS_TEXT.emptyRange)).toBeOnTheScreen();
  });

  it('a service error shows an alert with Retry, and Retry refetches', async () => {
    fakeReports.__failNext('list', new ReportError('network'));
    await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
    const banner = await screen.findByTestId('reports-error');
    expect(within(banner).getByRole('alert')).toHaveTextContent(/The reports could not be loaded\. Could not reach the server/);
    await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('report-row-rpt0001')).toBeOnTheScreen();
    expect(fakeReports.__calls.list).toHaveLength(2);
  });

  it('truncated results show the banner', async () => {
    fakeReports.__setTruncated(true);
    await open();
    expect(screen.getByTestId('reports-truncated')).toHaveTextContent(REPORTS_TEXT.truncated);
  });
});

describe('responsive and themes (AC17)', () => {
  it('at 375 px the filters collapse behind "Filters", rows stack, and targets are at least 44 px', async () => {
    mockWidth = 375;
    await open();
    expect(screen.queryByTestId('report-filter-fields')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByTestId('report-filter-fields')).toBeOnTheScreen();
    await choose('report-filter-status', 'tampered');
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeOnTheScreen();
    const row = StyleSheet.flatten(screen.getByTestId('report-row-rpt0002').props.style);
    expect(row.minHeight).toBeGreaterThanOrEqual(44);
    expect(row.flexDirection).toBe('row');
    for (const name of ['Filters (1)', 'Refresh']) {
      expect(StyleSheet.flatten(screen.getByRole('button', { name }).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it('at 1280 px the filters are always shown and rows have the table header', async () => {
    mockWidth = 1280;
    await open();
    expect(screen.getByTestId('report-filter-fields')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Filters' })).toBeNull();
    expect(screen.getByText('REPORTED BY', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  // Fix cycle 1, defect 9: a negative bottom margin let the first (opaque) day header paint over the
  // bottom of the column titles.
  it('the table header does not overlap the first day header', async () => {
    mockWidth = 1440;
    await open();
    const header = screen.getByText('TIME', { includeHiddenElements: true }).parent;
    const style = StyleSheet.flatten(header?.props.style) ?? {};
    expect(style.flexDirection).toBe('row');
    for (const key of ['margin', 'marginBottom', 'marginVertical'] as const) {
      expect(Number(style[key] ?? 0)).toBeGreaterThanOrEqual(0);
    }
  });

  it('renders in dark mode with theme colours', async () => {
    setOsColorScheme('dark');
    await open();
    expect(screen.getByRole('header', { name: 'Inspection Reports' })).toBeOnTheScreen();
    expect(rowIds()).toHaveLength(4);
  });
});
