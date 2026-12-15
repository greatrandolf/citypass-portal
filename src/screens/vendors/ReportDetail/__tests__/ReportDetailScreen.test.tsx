/**
 * Report detail (inspector-reports-log AC15, AC16, AC17). Native Jest project, real routes, in-memory
 * report fake (synthetic data, synthetic "photo" data URIs).
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Linking, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { authService, ReportError, reportService, type ReportDetail } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { setOsColorScheme } from '../../../../../jest/os-color-scheme';
import { TEST_STAFF, type FakeAuthService, type FakeReportService } from '../../../../../jest/fakes';
import { REPORT_PHOTO_TEXT } from '../ReportPhoto';
import { REPORT_DETAIL_TEXT, reportVendorBadge } from '../ReportDetailScreen';

let mockWidth = 1280;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => jest.requireActual('../../../../../jest/os-color-scheme').colorSchemeModule);

const fakeAuth = authService as FakeAuthService;
const fakeReports = reportService as FakeReportService;

beforeEach(() => {
  mockWidth = 1280;
  setOsColorScheme('light');
  fakeAuth.__reset();
  fakeReports.__reset();
  fakeAuth.__signInAs(TEST_STAFF.officer);
});
afterEach(() => jest.restoreAllMocks());

async function open(scanId: string) {
  const r = await renderRouter(appRoutes(), { initialUrl: `/vendors/reports/${scanId}` });
  expect(await screen.findByTestId('report-summary')).toBeOnTheScreen();
  return r;
}

const summary = () => within(screen.getByTestId('report-summary'));

describe('detail content (AC15)', () => {
  it('shows the photo, result, Manila times, IDs, field checks, vendor, reporter, note and location', async () => {
    const r = await open('rpt0001');
    const photo = await screen.findByRole('image', { name: 'Captured photo of the ID card. Result: Fake ID Card' });
    expect(photo).toBeOnTheScreen();
    expect(fakeReports.__calls.photo).toEqual([{ scanId: 'rpt0001', variant: 'full' }]);
    expect(summary().getByRole('header', { name: 'Fake ID Card' })).toBeOnTheScreen();
    expect(summary().getByText('Dec 03, 2026, 10:42 AM (Manila)')).toBeOnTheScreen();
    expect(summary().getByText('Dec 03, 2026, 10:44 AM (Manila)')).toBeOnTheScreen();
    expect(summary().getByText('CEB-VND-2026-0001')).toBeOnTheScreen();
    expect(summary().getByText('CEB-VND-2026-0007')).toBeOnTheScreen();
    expect(summary().getByText('QR scan')).toBeOnTheScreen();
    const checks = within(screen.getByTestId('report-field-checks'));
    expect(checks.getByText('Vendor ID: Does not match')).toBeOnTheScreen();
    expect(checks.getByText('Name: Matches')).toBeOnTheScreen();
    expect(checks.getByText('Expiry date: Could not be read')).toBeOnTheScreen();
    // The QR code's registered owner is labelled as such, not as the person who presented the card.
    expect(summary().getByText('QR code owner: Juan Test')).toBeOnTheScreen();
    expect(summary().getByText('QR code owner')).toBeOnTheScreen();
    expect(screen.getByTestId('report-owner-caution')).toHaveTextContent(/may not be the owner/);
    const vendor = within(screen.getByTestId('report-vendor'));
    expect(vendor.getByText('Juan Test')).toBeOnTheScreen();
    expect(vendor.getByText('TEST VENDORS ASSOCIATION · DRY GOODS')).toBeOnTheScreen();
    expect(vendor.getByText('Expires Nov 24, 2027')).toBeOnTheScreen();
    expect(summary().getByText('Ana Test')).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-note')).getByText('Seen at stall 4 near the gate')).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-location')).getByText('10.29361, 123.90245 (± 12 m)')).toBeOnTheScreen();

    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'Open in Google Maps' }));
    expect(openUrl).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=10.29361,123.90245');

    await fireEvent.press(screen.getByRole('link', { name: 'Open vendor pass' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0001'));
  });

  it('a report without a photo says so and requests no photo; no vendor, note or location', async () => {
    await open('rpt0003');
    expect(screen.getByText(REPORT_PHOTO_TEXT.none)).toBeOnTheScreen();
    expect(fakeReports.__calls.photo).toEqual([]);
    expect(within(screen.getByTestId('report-vendor')).getByText('No registered vendor')).toBeOnTheScreen();
    expect(screen.queryByTestId('report-owner-caution')).toBeNull();
    expect(within(screen.getByTestId('report-note')).getByText('No note')).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-location')).getByText('Not recorded')).toBeOnTheScreen();
    expect(summary().getByText('Typed Vendor ID')).toBeOnTheScreen();
  });

  it('a photo load failure shows the error with Retry, and Retry loads it', async () => {
    fakeReports.__failNext('photo', new ReportError('network'));
    await open('rpt0002');
    const banner = await screen.findByTestId('report-photo-error');
    expect(within(banner).getByRole('alert')).toHaveTextContent(REPORT_PHOTO_TEXT.failed);
    await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('image', { name: 'Captured photo of the ID card. Result: Fake ID' })).toBeOnTheScreen();
  });

  it('an unknown report shows "no longer available"; a malformed ID sends no request', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors/reports/nope123' });
    expect(await screen.findByText(REPORT_DETAIL_TEXT.notAvailable)).toBeOnTheScreen();
    expect(fakeReports.__calls.get).toEqual(['nope123']);

    fakeReports.__reset();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors/reports/bad%20id!' });
    expect(await screen.findByText(REPORT_DETAIL_TEXT.notAvailable)).toBeOnTheScreen();
    expect(fakeReports.__calls.get).toEqual([]);
    await fireEvent.press(screen.getByRole('link', { name: 'All reports' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/reports'));
  });
});

describe('investigation (AC16)', () => {
  const panel = () => within(screen.getByTestId('investigation-panel'));
  const history = () => within(screen.getByTestId('note-history'));

  it('Mark under investigation saves without a note and updates the badge and the history', async () => {
    await open('rpt0001');
    expect(panel().getByLabelText('Investigation status: New')).toBeOnTheScreen();
    expect(history().getByText('No investigation notes yet.')).toBeOnTheScreen();
    await fireEvent.press(panel().getByRole('button', { name: 'Mark under investigation' }));
    expect(await screen.findByLabelText('Investigation status: Under investigation')).toBeOnTheScreen();
    expect(fakeReports.__calls.update).toEqual([{ scanId: 'rpt0001', input: { status: 'investigating' } }]);
    expect(history().getByText(/Test Officer · .* · New → Under investigation/)).toBeOnTheScreen();
    expect(panel().queryByRole('button', { name: 'Mark under investigation' })).toBeNull();
  });

  it('Resolve is disabled until a note is typed, then saves with the note; Reopen appears', async () => {
    await open('rpt0002');
    const resolve = () => panel().getByRole('button', { name: 'Resolve' });
    expect(resolve()).toBeDisabled();
    expect(panel().getByText('Add a note to resolve this report.')).toBeOnTheScreen();
    await fireEvent.changeText(panel().getByLabelText('Investigation note'), '  Vendor re-issued a new card  ');
    expect(panel().getByText('31/1000 characters')).toBeOnTheScreen();
    expect(resolve()).toBeEnabled();
    await fireEvent.press(resolve());
    expect(await screen.findByLabelText('Investigation status: Resolved')).toBeOnTheScreen();
    expect(fakeReports.__calls.update.at(-1)).toEqual({ scanId: 'rpt0002', input: { status: 'resolved', note: 'Vendor re-issued a new card' } });
    expect(history().getByText('Vendor re-issued a new card')).toBeOnTheScreen();
    expect(panel().getByRole('button', { name: 'Reopen' })).toBeOnTheScreen();
    expect(panel().queryByRole('button', { name: 'Resolve' })).toBeNull();
    expect(panel().getByLabelText('Investigation note')).toHaveProp('value', '');
  });

  it('Reopen is shown only for resolved reports', async () => {
    await open('rpt0004');
    expect(panel().getByRole('button', { name: 'Reopen' })).toBeOnTheScreen();
    expect(panel().queryByRole('button', { name: 'Resolve' })).toBeNull();
    await fireEvent.press(panel().getByRole('button', { name: 'Reopen' }));
    expect(await screen.findByLabelText('Investigation status: Under investigation')).toBeOnTheScreen();
  });

  it('a save error shows an alert and keeps the typed note', async () => {
    await open('rpt0001');
    fakeReports.__failNext('update', new ReportError('network'));
    await fireEvent.changeText(panel().getByLabelText('Investigation note'), 'Called the association');
    await fireEvent.press(panel().getByRole('button', { name: 'Add note' }));
    const error = await screen.findByTestId('investigation-error');
    expect(within(error).getByRole('alert')).toHaveTextContent('Could not reach the server. Check your connection and try again.');
    expect(panel().getByLabelText('Investigation note')).toHaveProp('value', 'Called the association');
    expect(panel().getByLabelText('Investigation status: New')).toBeOnTheScreen();
  });

  it('double-clicking Save sends one request', async () => {
    await open('rpt0001');
    const release = fakeReports.__holdUpdates();
    await fireEvent.changeText(panel().getByLabelText('Investigation note'), 'Checked twice');
    const add = panel().getByRole('button', { name: 'Add note' });
    await fireEvent.press(add);
    await fireEvent.press(add);
    await act(async () => release());
    expect(await screen.findByTestId('investigation-saved')).toBeOnTheScreen();
    expect(fakeReports.__calls.update).toHaveLength(1);
    expect(fakeReports.__calls.update[0]).toEqual({ scanId: 'rpt0001', input: { note: 'Checked twice' } });
  });
});

describe('layout and themes (AC17)', () => {
  it('two columns at 1280 px', async () => {
    await open('rpt0001');
    expect(screen.getByTestId('report-two-columns')).toBeOnTheScreen();
    expect(screen.queryByTestId('report-one-column')).toBeNull();
  });

  it('one column at 375 px in the order photo, summary, investigation, history', async () => {
    mockWidth = 375;
    await open('rpt0001');
    await screen.findByTestId('report-photo');
    const column = screen.getByTestId('report-one-column');
    expect(screen.queryByTestId('report-two-columns')).toBeNull();
    const ids = ['report-photo', 'report-summary', 'investigation-panel', 'note-history'];
    const holds = (child: (typeof column.children)[number], id: string) =>
      typeof child !== 'string' && (child.props.testID === id || within(child).queryByTestId(id, { includeHiddenElements: true }) !== null);
    const positions = ids.map((id) => column.children.findIndex((child) => holds(child, id)));
    expect(positions).toEqual([0, 1, 2, 3]);
    for (const name of ['All reports', 'Open vendor pass', 'Open in Google Maps']) {
      expect(StyleSheet.flatten(screen.getByRole('link', { name }).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it('renders in dark mode', async () => {
    setOsColorScheme('dark');
    await open('rpt0004');
    expect(summary().getByRole('header', { name: 'Pass Revoked' })).toBeOnTheScreen();
  });
});

describe('off-site report (off-site-vending-report AC5)', () => {
  it('shows the Off-site result, the distance, the limit and the pinned location', async () => {
    const original = fakeReports.get.bind(fakeReports);
    jest.spyOn(fakeReports, 'get').mockImplementation(async (scanId) => ({
      ...(await original(scanId)),
      status: 'off-site',
      hasLocation: true,
      location: { lat: 10.2979, lng: 123.9012, accuracyM: 8 },
      offSite: { distanceM: 506, limitM: 300, designated: { lat: 10.2934, lng: 123.9012 } },
    }));
    await open('rpt0003');
    expect(summary().getByRole('header', { name: 'Not in designated area' })).toBeOnTheScreen();
    const offSite = within(screen.getByTestId('report-off-site'));
    expect(offSite.getByText("506 m from the vendor's pinned location (limit 300 m)")).toBeOnTheScreen();
    expect(offSite.getByText('Pinned at 10.29340, 123.90120')).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-location')).getByText('10.29790, 123.90120 (± 8 m)')).toBeOnTheScreen();
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'Open pinned location' }));
    expect(openUrl).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=10.29340,123.90120');
  });

  it('other reports have no designated-location row', async () => {
    await open('rpt0003');
    expect(screen.queryByTestId('report-off-site')).toBeNull();
  });
});

describe('QR owner badge (ci-pending-status AC27)', () => {
  /** rpt0001 (an active QR owner) with `vendor` patched; the only report loaded. */
  async function loadOwner(patch: Partial<NonNullable<ReportDetail['vendor']>>) {
    const base = await reportService.get('rpt0001');
    if (!base.vendor) throw new Error('rpt0001 needs a vendor');
    fakeReports.__load([{ ...base, vendor: { ...base.vendor, ...patch } }]);
  }
  const badge = (label: string) => summary().getByText(label);

  it('Pending CI (warning) for an active owner not verified on site', async () => {
    await loadOwner({ status: 'active', locationVerified: false });
    await open('rpt0001');
    expect(badge('Pending CI')).toHaveStyle({ color: Colors.light.onWarningContainer });
    expect(summary().queryByText('Active pass')).toBeNull();
  });

  it.each([
    ['verified', true],
    ['absent (older backend)', undefined],
  ] as const)('Active pass (success) when the flag is %s', async (_label, locationVerified) => {
    await loadOwner({ status: 'active', locationVerified });
    await open('rpt0001');
    expect(badge('Active pass')).toHaveStyle({ color: Colors.light.onSuccessContainer });
    expect(summary().queryByText('Pending CI')).toBeNull();
  });

  it.each([false, true, undefined])('Revoked pass (error) for a revoked owner whatever the flag (%s)', async (locationVerified) => {
    await loadOwner({ status: 'revoked', locationVerified });
    await open('rpt0001');
    expect(badge('Revoked pass')).toHaveStyle({ color: Colors.light.onErrorContainer });
    expect(summary().queryByText('Pending CI')).toBeNull();
  });

  it('reportVendorBadge maps the rule', () => {
    expect(reportVendorBadge({ status: 'active', locationVerified: false })).toEqual({ label: 'Pending CI', variant: 'warning' });
    expect(reportVendorBadge({ status: 'active', locationVerified: true })).toEqual({ label: 'Active pass', variant: 'success' });
    expect(reportVendorBadge({ status: 'active' })).toEqual({ label: 'Active pass', variant: 'success' });
    expect(reportVendorBadge({ status: 'revoked', locationVerified: false })).toEqual({ label: 'Revoked pass', variant: 'error' });
  });
});
