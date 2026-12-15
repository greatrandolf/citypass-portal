/**
 * portal-admin-activation: Street Sweepers and CCTO Personnel are hidden by the module switch
 * (`@/constants/modules`, off by default). AC-15 (sidebar / nav sheet), AC-16 (direct URLs),
 * AC-22 (hidden-only accounts). Synthetic fake sessions only.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, sweeperService } from '@/services';
import { workflowGroupFor } from '@/navigations/PortalNavigator/SidebarNav/workflow-group';
import { ACCOUNT_ROLES } from '@/services/auth';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeStaff } from '../../../jest/fakes';

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));

const fakeAuth = authService as FakeAuthService;

beforeEach(() => {
  fakeAuth.__reset();
  mockWidth = 1440;
});
afterEach(() => jest.restoreAllMocks());

const NO_MODULES = 'No modules available yet';
const HIDDEN_TEXT = /Street Sweepers|CCTO Personnel|Sweeper Workflows/;

type Who = 'superAdmin' | 'officer' | 'admin' | 'streetSweeper' | 'ccto' | 'adminSweeper';

/** Who has a visible module in the sidebar (only Vendor Management is left). */
const HAS_VISIBLE_MODULE: Record<Who, boolean> = {
  superAdmin: true,
  officer: true,
  admin: false,
  streetSweeper: false,
  ccto: false,
  adminSweeper: false,
};

const WHO = Object.keys(HAS_VISIBLE_MODULE) as Who[];

function expectNoHiddenNavigation() {
  expect(screen.queryByRole('link', { name: /Street Sweepers/ })).toBeNull();
  expect(screen.queryByRole('link', { name: /CCTO Personnel/ })).toBeNull();
  expect(screen.queryByText('Sweeper Workflows')).toBeNull();
  expect(screen.queryByText(HIDDEN_TEXT)).toBeNull();
  expect(screen.queryByText('Coming soon')).toBeNull();
}

async function signInAt(staff: FakeStaff, url: string) {
  fakeAuth.__signInAs(staff);
  const r = await renderRouter(appRoutes(), { initialUrl: url });
  await screen.findByTestId(mockWidth >= 1024 ? 'topbar-account-menu' : 'appbar-account-menu');
  return r;
}

describe('sidebar and nav sheet (AC-15)', () => {
  it.each(WHO)('%s at 1440 px: no hidden module, group or workflows', async (who) => {
    await signInAt(TEST_STAFF[who], '/');
    await waitFor(() => expect(screen.getByText('CityPass Cebu')).toBeOnTheScreen());
    expectNoHiddenNavigation();
    if (HAS_VISIBLE_MODULE[who]) {
      expect(screen.getByText('Accreditation Modules')).toBeOnTheScreen();
      expect(screen.getByRole('link', { name: 'Vendor Management' })).toBeOnTheScreen();
    } else {
      // D9: the group is not rendered when it has no items.
      expect(screen.queryByText('Accreditation Modules')).toBeNull();
    }
  });

  it.each(WHO)('%s at 375 px: the nav sheet has the same items', async (who) => {
    mockWidth = 375;
    await signInAt(TEST_STAFF[who], '/');
    await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('button', { name: 'Close navigation menu' })).toBeOnTheScreen();
    expectNoHiddenNavigation();
    if (HAS_VISIBLE_MODULE[who]) {
      expect(screen.getByText('Accreditation Modules')).toBeOnTheScreen();
    } else {
      expect(screen.queryByText('Accreditation Modules')).toBeNull();
    }
  });

  it('workflowGroupFor never picks the sweeper group', () => {
    for (const path of ['/street-sweepers', '/street-sweepers/areas', '/home', '/accounts']) {
      expect(workflowGroupFor(path, ['streetSweeper'])).toBeNull();
      expect(workflowGroupFor(path, ['streetSweeper', 'admin'])).toBeNull();
      expect(workflowGroupFor(path, [...ACCOUNT_ROLES])).toBe('vendors');
    }
  });
});

describe('direct URLs to Street Sweepers (AC-16)', () => {
  const PATHS = ['/street-sweepers', '/street-sweepers/cleaners', '/street-sweepers/areas'];
  const CASES: [Who, string, string][] = [
    ['superAdmin', '/vendors', 'Vendor Registration & ID Issuance'],
    ['streetSweeper', '/home', NO_MODULES],
    ['adminSweeper', '/accounts', 'Charlie Sweeper'],
  ];

  for (const path of PATHS) {
    it.each(CASES)(`%s: ${path} ends on %s`, async (who, final, text) => {
      const reads = [
        jest.spyOn(sweeperService, 'listDistricts'),
        jest.spyOn(sweeperService, 'listCleaners'),
        jest.spyOn(sweeperService, 'listActiveAssignments'),
      ];
      fakeAuth.__signInAs(TEST_STAFF[who]);
      const r = await renderRouter(appRoutes(), { initialUrl: path });
      expect(await screen.findByText(text)).toBeOnTheScreen();
      await waitFor(() => expect(r.getPathname()).toBe(final));
      expect(screen.queryByText(/Route Assignment/)).toBeNull();
      // No sweeper screen ever mounted: nothing read the sweeper data.
      for (const read of reads) expect(read).not.toHaveBeenCalled();
    });

    it(`signed out: ${path} ends on /login`, async () => {
      const r = await renderRouter(appRoutes(), { initialUrl: path });
      expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
      expect(r.getPathname()).toBe('/login');
      expect(screen.queryByText(/Route Assignment/)).toBeNull();
    });
  }
});

describe('accounts with only hidden roles (AC-22)', () => {
  it.each([
    ['streetSweeper', 'Test Sweeper', 'sweeper@example.test'],
    ['ccto', 'Test Ccto', 'ccto@example.test'],
  ] as const)('%s lands on /home with no role badges and no role line', async (who, name, email) => {
    const r = await signInAt(TEST_STAFF[who], '/');
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    const card = within(screen.getByTestId('no-modules-card'));
    expect(card.getByText(name)).toBeOnTheScreen();
    expect(card.queryByLabelText(/^Role: /)).toBeNull();
    const trigger = screen.getByTestId('topbar-account-menu');
    expect(within(trigger).getByText(name)).toBeOnTheScreen();
    await fireEvent.press(trigger);
    expect(await screen.findByTestId('account-menu-profile')).toHaveAccessibleName(`${name}, ${email}`);
    expect(screen.queryByText(HIDDEN_TEXT)).toBeNull();
  });
});
