/** Street Sweepers access, routing and shell: AC-1 to AC-6. Synthetic fake sessions only. */
import type { ReactElement, ReactNode } from 'react';
import { Platform } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, sweeperService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeSweeperService } from '../../../jest/fakes';

let mockWidth = 1440;
// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});

// `expo-router/head` writes <title> on web; here it records the latest title (AC-6).
let mockTitle: string | undefined;
jest.mock('expo-router/head', () => {
  const Head = ({ children }: { children?: ReactNode }) => {
    const el = children as ReactElement<{ children?: ReactNode }> | undefined;
    if (el && el.type === 'title') mockTitle = String(el.props.children);
    return null;
  };
  return { __esModule: true, default: Head, Head };
});

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

const PAGE_TITLE = 'District 2 Cleaners — Route Assignment';
const NO_MODULES = 'No modules available yet';

beforeEach(() => {
  mockWidth = 1440;
  mockTitle = undefined;
  fakeAuth.__reset();
  fakeSweepers.__reset();
});
afterEach(() => jest.restoreAllMocks());

describe('landing (AC-1)', () => {
  it('a streetSweeper-only user lands on /street-sweepers', async () => {
    fakeAuth.__signInAs(TEST_STAFF.streetSweeper);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(PAGE_TITLE)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/street-sweepers');
  });
});

describe('route guard (AC-2)', () => {
  it.each(['officer', 'admin', 'ccto', 'inspector'] as const)('%s is sent from /street-sweepers to /home', async (who) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(screen.queryByText(PAGE_TITLE)).toBeNull();
    expect(screen.queryByText('SAMPLE, ALPHA')).toBeNull();
    expect(fakeSweepers.__calls).toBe(0);
  });

  it.each(['superAdmin', 'adminSweeper'] as const)('%s opens /street-sweepers', async (who) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText(PAGE_TITLE)).toBeOnTheScreen();
    expect(await screen.findByTestId('route-row-1')).toHaveTextContent(/SAMPLE, ALPHA/);
    expect(r.getPathname()).toBe('/street-sweepers');
  });

  it.each([
    ['officer', '/street-sweepers/cleaners'],
    ['officer', '/street-sweepers/areas'],
    ['adminVendor', '/street-sweepers/cleaners'],
    ['ccto', '/street-sweepers/areas'],
  ] as const)('%s is sent from %s to /home without any sweeper read', async (who, url) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    await waitFor(() => expect(r.getPathname()).toBe('/home'));
    expect(screen.queryByRole('header', { name: 'Cleaners' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Districts & Routes' })).toBeNull();
    expect(fakeSweepers.__calls).toBe(0);
  });

  it.each(['/street-sweepers/cleaners', '/street-sweepers/areas'])('adminSweeper opens %s', async (url) => {
    fakeAuth.__signInAs(TEST_STAFF.adminSweeper);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByRole('header', { name: url.endsWith('cleaners') ? 'Cleaners' : 'Districts & Routes' })).toBeOnTheScreen();
    expect(r.getPathname()).toBe(url);
  });

  it('signed out, /street-sweepers goes to /login', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
  });
});

describe('sidebar with the role (AC-3)', () => {
  it('at 1440 px: an enabled, current Street Sweepers module and the Sweeper Workflows group', async () => {
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    const r = await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    await screen.findByText(PAGE_TITLE);
    const links = screen.getAllByRole('link').map((l) => l.props.accessibilityLabel as string);
    // Order: Vendor Management (officer), Street Sweepers, then CCTO Personnel.
    const modules = links.filter((l) => ['Vendor Management', 'Street Sweepers', 'CCTO Personnel, coming soon'].includes(l));
    expect(modules).toEqual(['Vendor Management', 'Street Sweepers', 'CCTO Personnel, coming soon']);

    const sweepers = screen.getByRole('link', { name: 'Street Sweepers' });
    expect(sweepers).toBeEnabled();
    expect(sweepers).toBeSelected();
    expect(within(sweepers).getByText('Assignment & QR')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Vendor Management' })).not.toBeSelected();

    expect(screen.getByText('Sweeper Workflows')).toBeOnTheScreen();
    const routeMap = screen.getByRole('link', { name: 'Route Map' });
    expect(routeMap).toBeSelected();
    const qr = screen.getByRole('link', { name: 'QR Field Verification, coming soon' });
    expect(qr).toBeDisabled();
    expect(within(qr).getByText('Coming soon')).toBeOnTheScreen();
    await fireEvent.press(qr);
    expect(r.getPathname()).toBe('/street-sweepers');

    // Navigating away and back through the sidebar.
    await fireEvent.press(screen.getByRole('link', { name: 'Vendor Management' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors'));
    expect(await screen.findByRole('link', { name: 'Street Sweepers' })).not.toBeSelected();
    await fireEvent.press(screen.getByRole('link', { name: 'Street Sweepers' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers'));
    // Back on the sweepers page: the workflow items navigate between the three pages.
    await fireEvent.press(screen.getByRole('link', { name: 'Cleaners' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers/cleaners'));
    expect(await screen.findByRole('header', { name: 'Cleaners' })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Cleaners' })).toBeSelected();
    expect(screen.getByRole('link', { name: 'Route Map' })).not.toBeSelected();
    expect(screen.getByRole('link', { name: 'Street Sweepers' })).toBeSelected();
    await fireEvent.press(screen.getByRole('link', { name: 'Districts & Routes' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers/areas'));
    expect(await screen.findByRole('header', { name: 'Districts & Routes' })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Districts & Routes' })).toBeSelected();
    await fireEvent.press(screen.getByRole('link', { name: 'Route Map' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers'));
    expect(await screen.findByText(PAGE_TITLE)).toBeOnTheScreen();
  });

  it.each([1440, 375])('Amendment A3 at %i px: only the current module workflows group, swapped on navigation (AC-53)', async (width) => {
    mockWidth = width;
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    const r = await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    await screen.findByText(PAGE_TITLE);
    const openSheet = async () => {
      if (width < 1024) await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    };

    await openSheet();
    expect(await screen.findByText('Sweeper Workflows')).toBeOnTheScreen();
    expect(screen.queryByText('Vendor Workflows')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Registration & Issuance' })).toBeNull();

    await fireEvent.press(screen.getByRole('link', { name: 'Vendor Management' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors'));
    await screen.findByText('Vendor Registration & ID Issuance');
    await openSheet();
    expect(await screen.findByText('Vendor Workflows')).toBeOnTheScreen();
    expect(screen.queryByText('Sweeper Workflows')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Route Map' })).toBeNull();

    await fireEvent.press(screen.getByRole('link', { name: 'Street Sweepers' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers'));
    await openSheet();
    expect(await screen.findByText('Sweeper Workflows')).toBeOnTheScreen();
    expect(screen.queryByText('Vendor Workflows')).toBeNull();
  });

  it.each([
    ['superAdmin', '/accounts', 'Vendor Workflows'],
    ['superAdmin', '/settings', 'Vendor Workflows'],
    ['adminSweeper', '/accounts', 'Sweeper Workflows'],
    ['adminSweeper', '/settings', 'Sweeper Workflows'],
  ] as const)('Amendment A3: %s on %s shows only %s (AC-54)', async (who, url, group) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByText(group)).toBeOnTheScreen();
    const other = group === 'Vendor Workflows' ? 'Sweeper Workflows' : 'Vendor Workflows';
    expect(screen.queryByText(other)).toBeNull();
  });

  it('at 375 px the nav sheet has the same items, and choosing one closes it', async () => {
    mockWidth = 375;
    fakeAuth.__signInAs(TEST_STAFF.adminSweeper);
    const r = await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('link', { name: 'Street Sweepers' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Route Map' })).not.toBeSelected();
    expect(screen.getByRole('link', { name: 'QR Field Verification, coming soon' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'CCTO Personnel, coming soon' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('link', { name: 'Route Map' }));
    await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers'));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Route Map' })).toBeNull());
    expect(await screen.findByText(PAGE_TITLE)).toBeOnTheScreen();
  });
});

describe('sidebar without the role (AC-4)', () => {
  it.each(['officer', 'admin', 'adminVendor'] as const)('%s: no Street Sweepers link or Sweeper Workflows', async (who) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    await renderRouter(appRoutes(), { initialUrl: '/' });
    const ccto = await screen.findByRole('link', { name: 'CCTO Personnel, coming soon' });
    expect(ccto).toBeDisabled();
    expect(screen.queryByRole('link', { name: /Street Sweepers/ })).toBeNull();
    expect(screen.queryByText('Sweeper Workflows')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Route Map$/ })).toBeNull();
    if (who !== 'admin') {
      expect(screen.getByRole('link', { name: 'Vendor Management' })).toBeOnTheScreen();
      expect(screen.getByText('Vendor Workflows')).toBeOnTheScreen();
    }
  });
});

describe('top bar (AC-5)', () => {
  it('/street-sweepers: Department of Public Services breadcrumb and the disabled sweeper actions', async () => {
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    await screen.findByText(PAGE_TITLE);
    const crumb = screen.getByLabelText('Department of Public Services / Street Sweeper Management');
    expect(within(crumb).getByText('Department of Public Services')).toBeOnTheScreen();
    expect(within(crumb).getByText('/')).toBeOnTheScreen();
    expect(within(crumb).getByText('Street Sweeper Management')).toBeOnTheScreen();

    const actions = within(screen.getByTestId('topbar-actions'));
    const importRoster = actions.getByRole('button', { name: 'Import Roster XLS, coming soon' });
    const printIds = actions.getByRole('button', { name: 'Print District 2 IDs, coming soon' });
    expect(importRoster).toBeDisabled();
    expect(printIds).toBeDisabled();
    expect(within(importRoster).getByText('Import Roster XLS')).toBeOnTheScreen();
    expect(within(printIds).getByText('Print District 2 IDs')).toBeOnTheScreen();
    expect(actions.queryByRole('button', { name: 'Export Print Batch' })).toBeNull();
  });

  it('/vendors keeps the market administrator breadcrumb and vendor actions', async () => {
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await screen.findByText('Vendor Registration & ID Issuance');
    expect(screen.getByLabelText('Office of the City Market Administrator / Vendor Management System')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Import Roster XLS, coming soon' })).toBeNull();
  });

  it.each([
    ['/accounts', 'User Accounts'],
    ['/home', 'Home'],
    ['/settings', 'Settings'],
  ] as const)('%s breadcrumb is unchanged', async (url, section) => {
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByLabelText(`Office of the City Market Administrator / ${section}`)).toBeOnTheScreen();
  });
});

describe('document title (AC-6)', () => {
  it('"District 2 Route Map — CityPass Cebu" on web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    fakeAuth.__signInAs(TEST_STAFF.streetSweeper);
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    await screen.findByText(PAGE_TITLE);
    await waitFor(() => expect(mockTitle).toBe('District 2 Route Map — CityPass Cebu'));
  });
});
