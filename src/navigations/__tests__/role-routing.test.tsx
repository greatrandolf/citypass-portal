/** UA15, UA16: role-based landing and guards (user-accounts-role-access). Synthetic fake sessions only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { accountsService, authService, vendorService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_OFFICER_PASSWORD, TEST_STAFF, type FakeAccountsService, type FakeAuthService } from '../../../jest/fakes';

// Desktop width: the persistent sidebar is on screen.
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});

const fakeAuth = authService as FakeAuthService;
const fakeAccounts = accountsService as FakeAccountsService;

beforeEach(() => {
  fakeAuth.__reset();
  fakeAccounts.__reset();
});
afterEach(() => jest.restoreAllMocks());

const REGISTRATION = 'Vendor Registration & ID Issuance';

/** Opens the top-bar account menu (Amendment A: User Accounts lives there) and returns queries scoped to it. */
async function openAccountMenu() {
  await fireEvent.press(screen.getByTestId('topbar-account-menu'));
  return within(await screen.findByTestId('account-menu'));
}

/** Administration is no longer in the sidebar for any role (AM21). */
function expectNoSidebarAdministration() {
  expect(screen.queryByText('Administration')).toBeNull();
  expect(screen.queryByRole('link', { name: 'User Accounts' })).toBeNull();
}
const NO_MODULES = 'No modules available yet';

describe('landing on / by role (UA15)', () => {
  it.each([
    ['officer', '/vendors', REGISTRATION],
    ['adminOfficer', '/vendors', REGISTRATION],
    ['admin', '/accounts', 'Create staff accounts, choose their roles, and share activation links.'],
    // Street Sweepers is hidden by the module switch: a sweeper lands on the placeholder home.
    ['streetSweeper', '/home', NO_MODULES],
    ['ccto', '/home', NO_MODULES],
    ['inspector', '/home', NO_MODULES],
  ] as const)('%s lands on %s', async (who, path, text) => {
    fakeAuth.__signInAs(TEST_STAFF[who]);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(r.getPathname()).toBe(path);
  });

  it('signed out, / lands on /login', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
  });

  it('signing in on /login routes by role', async () => {
    const { officer } = TEST_STAFF.ccto;
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await fireEvent.changeText(await screen.findByLabelText('Email'), officer.email);
    await fireEvent.changeText(screen.getByLabelText('Password'), TEST_OFFICER_PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(screen.getByTestId('no-modules-card')).toHaveTextContent(/Test Ccto/);
    // CCTO Personnel is a hidden module: no role badge.
    expect(screen.queryByLabelText(/^Role: /)).toBeNull();
    expect(screen.queryByText('CCTO Personnel')).toBeNull();
  });
});

describe('role guards (UA16)', () => {
  it('an officer without admin is sent from /accounts to /home and has no User Accounts menu item', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const r = await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expectNoSidebarAdministration();
    expect((await openAccountMenu()).queryByRole('menuitem', { name: 'User Accounts' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Vendor Management' })).toBeOnTheScreen();
  });

  it('an admin-only user is sent from /vendors to /home, has no vendor workflows, and never lists vendors', async () => {
    const list = jest.spyOn(vendorService, 'list');
    fakeAuth.__signInAs(TEST_STAFF.admin);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(screen.queryByRole('link', { name: 'Registration & Issuance' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Vendor Management' })).toBeNull();
    // Modules the user cannot open are hidden, and so are switched-off modules (CCTO "coming soon").
    expect(screen.queryByRole('link', { name: /Street Sweepers/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /CCTO Personnel/ })).toBeNull();
    // No module is left, so the "Accreditation Modules" group is not rendered (D9).
    expect(screen.queryByText('Accreditation Modules')).toBeNull();
    // The admin's own navigation: account menu → User Accounts (Amendment A).
    expectNoSidebarAdministration();
    await fireEvent.press((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' }));
    await waitFor(() => expect(r.getPathname()).toBe('/accounts'));
    // Amendment A: an admin with no module role (a legacy CLI admin before the migration) manages nothing.
    expect(await screen.findByText('No accounts yet')).toBeOnTheScreen();
    expect((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' })).toBeSelected();
    expect(list).not.toHaveBeenCalled();
  });

  it('an officer+admin sees Vendor Workflows and the User Accounts menu item', async () => {
    fakeAuth.__signInAs(TEST_STAFF.adminOfficer);
    await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    // Amendment A: scoped to officer-only accounts.
    expect(await screen.findByText('Foxtrot Officer')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Registration & Issuance' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Office of the City Market Administrator / User Accounts')).toBeOnTheScreen();
    expectNoSidebarAdministration();
    expect((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' })).toBeSelected();
  });

  it('limited roles show their roles in the account menu instead of a desk', async () => {
    fakeAuth.__signInAs(TEST_STAFF.inspector);
    await renderRouter(appRoutes(), { initialUrl: '/home' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    const trigger = screen.getByTestId('topbar-account-menu');
    expect(within(trigger).getByText('Inspector')).toBeOnTheScreen();
    await fireEvent.press(trigger);
    expect(within(await screen.findByTestId('account-menu-profile')).getByText('Inspector')).toBeOnTheScreen();
    expect(screen.queryByText('Market Admin Desk')).toBeNull();
    expect(screen.getByLabelText('Office of the City Market Administrator / Home')).toBeOnTheScreen();
  });
});

describe('Super Admin and Admin tiers route with no code change (UA51, UA52)', () => {
  it('a Super Admin lands on /vendors with Vendor Workflows and User Accounts, and the account menu says Super Admin', async () => {
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(REGISTRATION)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors');
    expect(screen.getByRole('link', { name: 'Registration & Issuance' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('topbar-account-menu')).getByText('Super Admin')).toBeOnTheScreen();
    expect(screen.queryByText('Market Admin Desk')).toBeNull();
    expectNoSidebarAdministration();
    expect((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' })).not.toBeSelected();
  });

  it('an Admin of street sweepers lands on /accounts, has no vendor workflows, and never lists vendors', async () => {
    const list = jest.spyOn(vendorService, 'list');
    fakeAuth.__signInAs(TEST_STAFF.adminSweeper);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText('Charlie Sweeper')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/accounts');
    expect(screen.queryByRole('link', { name: 'Registration & Issuance' })).toBeNull();
    expect((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' })).toBeSelected();
    expect(list).not.toHaveBeenCalled();
  });

  it('an Admin of street sweepers is sent from /vendors to /home', async () => {
    const list = jest.spyOn(vendorService, 'list');
    fakeAuth.__signInAs(TEST_STAFF.adminSweeper);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(list).not.toHaveBeenCalled();
  });

  it('a Vendor Management Admin lands on /vendors and has User Accounts', async () => {
    fakeAuth.__signInAs(TEST_STAFF.adminVendor);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(REGISTRATION)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors');
    expect((await openAccountMenu()).getByRole('menuitem', { name: 'User Accounts' })).toBeOnTheScreen();
  });

  it('an unexpanded { superAdmin } session is sent from /accounts to /home', async () => {
    fakeAuth.__signInAs(TEST_STAFF.superAdminOnly);
    const r = await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expectNoSidebarAdministration();
    expect((await openAccountMenu()).queryByRole('menuitem', { name: 'User Accounts' })).toBeNull();
  });
});
