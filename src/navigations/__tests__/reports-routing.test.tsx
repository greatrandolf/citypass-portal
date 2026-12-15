/**
 * inspector-reports-log AC9 (navigation and visibility) and AC12 (routing): the "Inspection Reports"
 * item, its breadcrumb, the (vendors) guard for other roles, and /vendors/reports vs the pass view.
 * Synthetic fake sessions and reports only.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, reportService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeReportService } from '../../../jest/fakes';

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/use-now', () => ({ useNow: () => jest.requireActual('../../../jest/fakes/reports').FAKE_REPORTS_NOW }));

const fakeAuth = authService as FakeAuthService;
const fakeReports = reportService as FakeReportService;

beforeEach(() => {
  mockWidth = 1440;
  fakeAuth.__reset();
  fakeReports.__reset();
});
afterEach(() => jest.restoreAllMocks());

const BREADCRUMB = 'Office of the City Market Administrator / Inspection Reports';
const workflows = () => within(screen.getByLabelText('Vendor Workflows'));

describe('navigation (AC9)', () => {
  it.each(['officer', 'superAdmin'] as const)('%s: the sidebar item opens /vendors/reports with the breadcrumb', async (who) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    const item = await waitFor(() => workflows().getByRole('link', { name: 'Inspection Reports' }));
    await fireEvent.press(item);
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/reports'));
    expect(await screen.findByTestId('report-row-rpt0001')).toBeOnTheScreen();
    expect(screen.getByLabelText(BREADCRUMB)).toBeOnTheScreen();
    expect(workflows().getByRole('link', { name: 'Inspection Reports' })).toBeSelected();
  });

  it('at 375 px the nav sheet has the item', async () => {
    mockWidth = 375;
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Open navigation menu' }));
    await fireEvent.press(await waitFor(() => workflows().getByRole('link', { name: 'Inspection Reports' })));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/reports'));
    expect(screen.getByLabelText(BREADCRUMB)).toBeOnTheScreen();
  });

  it.each([
    ['inspector', '/vendors/reports'],
    ['inspector', '/vendors/reports/rpt0001'],
    ['admin', '/vendors/reports'],
    ['admin', '/vendors/reports/rpt0001'],
    ['streetSweeper', '/vendors/reports'],
    ['streetSweeper', '/vendors/reports/rpt0001'],
  ] as const)('%s: no item, and %s is redirected to /home without a report request', async (who, url) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    await waitFor(() => expect(r.getPathname()).toBe('/home'));
    expect(await screen.findByText('No modules available yet')).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Inspection Reports' })).toBeNull();
    expect(screen.queryByText('Inspection Reports')).toBeNull();
    expect(fakeReports.__calls).toEqual({ list: [], get: [], photo: [], update: [] });
  });
});

describe('routing (AC12)', () => {
  beforeEach(() => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
  });

  it('/vendors/reports is the Reports screen, not the pass view, and only Inspection Reports is current', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
    expect(await screen.findByRole('header', { name: 'Inspection Reports' })).toBeOnTheScreen();
    expect(screen.queryByText('Vendor not found')).toBeNull();
    expect(workflows().getByRole('link', { name: 'Profile & QR Pass View' })).not.toBeSelected();
    expect(workflows().getByRole('link', { name: 'Registration & Issuance' })).not.toBeSelected();
    expect(workflows().getByRole('link', { name: 'Inspection Reports' })).toBeSelected();
  });

  it('/vendors/<id> still renders the pass view', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors/CEB-VND-2026-0003' });
    expect(await screen.findByRole('button', { name: 'Print ID Card' })).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0003');
    expect(workflows().getByRole('link', { name: 'Profile & QR Pass View' })).toBeSelected();
    expect(workflows().getByRole('link', { name: 'Inspection Reports' })).not.toBeSelected();
  });
});
