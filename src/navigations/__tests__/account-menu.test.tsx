/** AM1–AM16: the top-right account menu in the signed-in portal shell. Synthetic fake sessions only. */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeStaff } from '../../../jest/fakes';
import { withAllModulesOn } from '../../../jest/module-switch';

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
// The web portal build (import is web-only), so the wide /vendors top bar holds Import and Export too.
jest.mock('@/services/xls-import', () => jest.requireActual('@/services/xls-import.web'));

const fakeAuth = authService as FakeAuthService;

beforeEach(() => {
  fakeAuth.__reset();
  mockWidth = 1440;
});
afterEach(() => jest.restoreAllMocks());

type HostNode = ReturnType<typeof screen.getByTestId>;

const WIDE = 'topbar-account-menu';
const NARROW = 'appbar-account-menu';
const triggerFor = (width: number) => (width >= 1024 ? WIDE : NARROW);

async function signInAndOpen(staff: FakeStaff, url: string) {
  fakeAuth.__signInAs(staff);
  const r = await renderRouter(appRoutes(), { initialUrl: url });
  const trigger = await screen.findByTestId(triggerFor(mockWidth));
  return { r, trigger };
}

async function openMenu(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  return within(await screen.findByTestId('account-menu'));
}

async function expectClosed() {
  await waitFor(() => expect(screen.queryByTestId('account-menu')).toBeNull());
}

/** The Modal host around the menu (the element that receives `onRequestClose`). */
function modalHost(): HostNode {
  let node: HostNode | null = screen.getByTestId('account-menu');
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('Modal host not found');
  return node;
}

describe('account menu trigger (AM1, AM2, AM4)', () => {
  it('at 1440 px the top bar shows avatar, name, desk and chevron; no Display mode toggle', async () => {
    const { trigger } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    expect(await screen.findByRole('button', { name: 'Import Google XLS' })).toBeOnTheScreen();
    expect(trigger).toHaveAccessibleName('Account menu for Test Officer');
    const t = within(trigger);
    expect(t.getByText('TO')).toBeOnTheScreen();
    expect(t.getByText('Test Officer')).toBeOnTheScreen();
    expect(t.getByText('Test Desk')).toBeOnTheScreen();
    expect(screen.queryByTestId(NARROW)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
  });

  it.each([375, 320])('at %i px the app bar shows an avatar-only button of at least 44×44', async (width) => {
    mockWidth = width;
    const { trigger } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    expect(trigger).toHaveAccessibleName('Account menu for Test Officer');
    expect(trigger).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(within(trigger).getByText('TO')).toBeOnTheScreen();
    expect(within(trigger).queryByText('Test Officer')).toBeNull();
    expect(screen.queryByTestId(WIDE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
  });

  // On native the host folds `aria-expanded` into accessibilityState; toBeExpanded reads both.
  it('exposes the expanded state while open', async () => {
    const { trigger } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    expect(trigger).toBeCollapsed();
    await openMenu(WIDE);
    expect(screen.getByTestId(WIDE)).toBeExpanded();
    await fireEvent(modalHost(), 'requestClose');
    await expectClosed();
    expect(screen.getByTestId(WIDE)).toBeCollapsed();
  });
});

describe('menu content (AM5, AM6)', () => {
  it('shows the profile header, then Settings and Sign out in order', async () => {
    await signInAndOpen(TEST_STAFF.officer, '/vendors');
    const menu = await openMenu(WIDE);
    const panel = screen.getByTestId('account-menu');
    expect(panel).toHaveProp('role', 'menu');
    expect(panel).toHaveProp('accessibilityLabel', 'Account');
    const profile = within(screen.getByTestId('account-menu-profile'));
    expect(profile.getByText('TO')).toBeOnTheScreen();
    expect(profile.getByText('Test Officer')).toBeOnTheScreen();
    expect(profile.getByText('officer@example.test')).toBeOnTheScreen();
    expect(profile.getByText('Test Desk')).toBeOnTheScreen();
    expect(screen.getByTestId('account-menu-profile')).toHaveAccessibleName('Test Officer, officer@example.test, Test Desk');
    expect(menu.getAllByRole('menuitem').map((n) => n.props.accessibilityLabel)).toEqual(['Settings', 'Sign out']);
    // AM20: an officer is not an account manager.
    expect(menu.queryByRole('menuitem', { name: 'User Accounts' })).toBeNull();
  });

  it.each([
    ['officer', 'Test Officer', 'officer@example.test', 'Test Desk'],
    ['superAdmin', 'Test Super Admin', 'superadmin@example.test', 'Super Admin'],
    ['admin', 'Test Admin', 'admin@example.test', 'Admin'],
  ] as const)('%s: the trigger and header show the role label', async (who, name, email, label) => {
    const { trigger } = await signInAndOpen(TEST_STAFF[who], '/');
    expect(trigger).toHaveAccessibleName(`Account menu for ${name}`);
    expect(within(trigger).getByText(label)).toBeOnTheScreen();
    await openMenu(WIDE);
    const profile = within(screen.getByTestId('account-menu-profile'));
    expect(profile.getByText(name)).toBeOnTheScreen();
    expect(profile.getByText(email)).toBeOnTheScreen();
    expect(profile.getByText(label)).toBeOnTheScreen();
    if (who !== 'officer') expect(screen.queryByText('Market Admin Desk')).toBeNull();
  });
});

describe('menu content for hidden modules (AC-22)', () => {
  it.each([
    ['streetSweeper', 'Test Sweeper', 'sweeper@example.test'],
    ['ccto', 'Test Ccto', 'ccto@example.test'],
  ] as const)('%s: the trigger and header show the name and email with no role line', async (who, name, email) => {
    const { trigger } = await signInAndOpen(TEST_STAFF[who], '/');
    expect(trigger).toHaveAccessibleName(`Account menu for ${name}`);
    expect(within(trigger).getByText(name)).toBeOnTheScreen();
    expect(within(trigger).queryByText(/Street Sweepers|CCTO Personnel|Market Admin Desk/)).toBeNull();
    await openMenu(WIDE);
    const profileNode = screen.getByTestId('account-menu-profile');
    expect(profileNode).toHaveAccessibleName(`${name}, ${email}`);
    expect(screen.queryByText(/Street Sweepers|CCTO Personnel/)).toBeNull();
  });

  describe('with the modules switched on', () => {
    withAllModulesOn();

    it('streetSweeper: the trigger and header show "Street Sweepers"', async () => {
      const { trigger } = await signInAndOpen(TEST_STAFF.streetSweeper, '/');
      expect(within(trigger).getByText('Street Sweepers')).toBeOnTheScreen();
      await openMenu(WIDE);
      expect(within(screen.getByTestId('account-menu-profile')).getByText('Street Sweepers')).toBeOnTheScreen();
      expect(screen.queryByText('Market Admin Desk')).toBeNull();
    });
  });
});

const itemLabels = (menu: ReturnType<typeof within>) =>
  menu.getAllByRole('menuitem').map((n) => n.props.accessibilityLabel as string);

describe('User Accounts in the account menu (Amendment A: AM19, AM20)', () => {
  it.each([
    ['superAdmin', '/vendors'],
    ['admin', '/accounts'],
    ['adminSweeper', '/accounts'],
    ['adminVendor', '/vendors'],
  ] as const)('account manager %s gets User Accounts between the header and Settings', async (who, landing) => {
    const { r } = await signInAndOpen(TEST_STAFF[who], '/');
    await waitFor(() => expect(r.getPathname()).toBe(landing));
    const menu = await openMenu(WIDE);
    expect(itemLabels(menu)).toEqual(['User Accounts', 'Settings', 'Sign out']);
    expect(menu.getByRole('menuitem', { name: 'User Accounts' })).toHaveAccessibleName('User Accounts');
  });

  it.each(['officer', 'inspector', 'streetSweeper', 'ccto', 'superAdminOnly'] as const)(
    '%s (not an account manager) has no User Accounts item',
    async (who) => {
      await signInAndOpen(TEST_STAFF[who], '/');
      const menu = await openMenu(WIDE);
      expect(itemLabels(menu)).toEqual(['Settings', 'Sign out']);
    },
  );

  describe.each([1440, 375])('at %i px', (width) => {
    it.each([
      ['superAdmin', '/vendors'],
      ['superAdmin', '/vendors/CEB-VND-2026-0001'],
      ['adminVendor', '/settings'],
    ] as const)('%s on %s: User Accounts opens /accounts and closes the menu', async (who, url) => {
      mockWidth = width;
      const { r } = await signInAndOpen(TEST_STAFF[who], url);
      const menu = await openMenu(triggerFor(width));
      const item = menu.getByRole('menuitem', { name: 'User Accounts' });
      expect(item).not.toBeSelected();
      await fireEvent.press(item);
      await waitFor(() => expect(r.getPathname()).toBe('/accounts'));
      await expectClosed();
      expect(await screen.findByLabelText('Office of the City Market Administrator / User Accounts')).toBeOnTheScreen();
    });

    it('on /accounts, User Accounts is current and only closes the menu', async () => {
      mockWidth = width;
      const { r } = await signInAndOpen(TEST_STAFF.admin, '/accounts');
      const menu = await openMenu(triggerFor(width));
      const item = menu.getByRole('menuitem', { name: 'User Accounts' });
      expect(item).toBeSelected();
      expect(menu.getByRole('menuitem', { name: 'Settings' })).not.toBeSelected();
      await fireEvent.press(item);
      await expectClosed();
      expect(r.getPathname()).toBe('/accounts');
    });
  });
});

describe('Settings from every shell page (AM3, AM7)', () => {
  const pages = [
    ['officer', '/vendors'],
    ['officer', '/vendors/CEB-VND-2026-0001'],
    ['admin', '/accounts'],
    ['streetSweeper', '/home'],
  ] as const;

  describe.each([1440, 375])('at %i px', (width) => {
    it.each(pages)('%s on %s reaches /settings', async (who, url) => {
      mockWidth = width;
      const { r } = await signInAndOpen(TEST_STAFF[who], url);
      expect(r.getPathname()).toBe(url);
      const menu = await openMenu(triggerFor(width));
      const item = menu.getByRole('menuitem', { name: 'Settings' });
      expect(item).not.toBeSelected();
      await fireEvent.press(item);
      await waitFor(() => expect(r.getPathname()).toBe('/settings'));
      await expectClosed();
      expect(await screen.findByLabelText('Office of the City Market Administrator / Settings')).toBeOnTheScreen();
      expect(screen.getByText('Appearance')).toBeOnTheScreen();
      for (const mode of ['System', 'Light', 'Dark']) expect(screen.getByRole('radio', { name: mode })).toBeOnTheScreen();
      expect(screen.getByTestId(triggerFor(width))).toBeOnTheScreen();
    });

    it('on /settings, Settings is current and only closes the menu', async () => {
      mockWidth = width;
      const { r } = await signInAndOpen(TEST_STAFF.officer, '/settings');
      const menu = await openMenu(triggerFor(width));
      const item = menu.getByRole('menuitem', { name: 'Settings' });
      expect(item).toBeSelected();
      await fireEvent.press(item);
      await expectClosed();
      expect(r.getPathname()).toBe('/settings');
    });
  });
});

describe('closing (AM9, AM10)', () => {
  it('a press outside the panel closes it without navigating or signing out', async () => {
    const signOut = jest.spyOn(authService, 'signOut');
    const { r } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    await openMenu(WIDE);
    await fireEvent(screen.getByTestId('account-menu-backdrop', { includeHiddenElements: true }), 'responderRelease');
    await expectClosed();
    expect(r.getPathname()).toBe('/vendors');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('Escape (web) and Android back close it through onRequestClose', async () => {
    mockWidth = 375;
    const { r } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    await openMenu(NARROW);
    await fireEvent(modalHost(), 'requestClose');
    await expectClosed();
    expect(r.getPathname()).toBe('/vendors');
  });

  it('a route change closes it, and it stays closed on return', async () => {
    const { r } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    await openMenu(WIDE);
    await act(async () => router.navigate('/vendors/CEB-VND-2026-0001'));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0001'));
    await expectClosed();
    await act(async () => router.navigate('/vendors'));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors'));
    expect(screen.queryByTestId('account-menu')).toBeNull();
    expect(screen.getByTestId(WIDE)).toBeCollapsed();
  });
});

describe('Sign out (AM8)', () => {
  it.each([1440, 375])('at %i px signs out to /login with no confirmation', async (width) => {
    mockWidth = width;
    const { r } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    const menu = await openMenu(triggerFor(width));
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(fakeAuth.__persisted()).toBeNull();
    expect(screen.queryByTestId('account-menu')).toBeNull();
    expect(screen.queryByTestId(triggerFor(width))).toBeNull();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  it('closes the menu first, and reads "Signing out…" (disabled) while pending', async () => {
    let finish: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const real = authService.signOut.bind(authService);
    jest.spyOn(authService, 'signOut').mockImplementation(async () => {
      await pending;
      await real();
    });
    const { r } = await signInAndOpen(TEST_STAFF.officer, '/vendors');
    let menu = await openMenu(WIDE);
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Sign out' }));
    await expectClosed();

    menu = await openMenu(WIDE);
    const item = menu.getByRole('menuitem', { name: 'Signing out…' });
    expect(item).toBeDisabled();

    await act(async () => finish());
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(screen.queryByTestId('account-menu')).toBeNull();
  });
});

describe('no account footer in the sidebar or nav sheet (AM12, AM13, AM14, AM21)', () => {
  it.each(['superAdmin', 'admin', 'adminVendor'] as const)('%s: no Administration section at 1440 px or in the 375 px nav sheet', async (who) => {
    const wide = await signInAndOpen(TEST_STAFF[who], '/');
    await waitFor(() => expect(screen.queryByText('CityPass Cebu')).toBeOnTheScreen());
    expect(screen.queryByRole('link', { name: /CCTO Personnel/ })).toBeNull();
    expect(screen.queryByText('Administration')).toBeNull();
    expect(screen.queryByRole('link', { name: 'User Accounts' })).toBeNull();
    await wide.r.unmount();

    mockWidth = 375;
    fakeAuth.__reset();
    await signInAndOpen(TEST_STAFF[who], '/');
    await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('button', { name: 'Close navigation menu' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: /CCTO Personnel/ })).toBeNull();
    expect(screen.queryByText('Administration')).toBeNull();
    expect(screen.queryByRole('link', { name: 'User Accounts' })).toBeNull();
  });

  it('at 1440 px the sidebar has navigation only', async () => {
    await signInAndOpen(TEST_STAFF.superAdmin, '/vendors');
    expect(screen.getByRole('link', { name: 'Registration & Issuance' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    // The name and role appear once: in the account trigger.
    expect(screen.getAllByText('Test Super Admin')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
  });

  it('at 375 px the nav sheet has navigation only', async () => {
    mockWidth = 375;
    await signInAndOpen(TEST_STAFF.officer, '/vendors');
    await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('link', { name: 'Registration & Issuance' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(screen.queryByText('Test Officer')).toBeNull();
    expect(screen.queryByText('Test Desk')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
  });
});
