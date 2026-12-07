import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import { Colors } from '@/constants/theme';
import { authService, THEME_PREFERENCE_KEY } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { setOsColorScheme } from '../../../jest/os-color-scheme';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD, type FakeAuthService } from '../../../jest/fakes';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual('../../../jest/os-color-scheme').colorSchemeModule,
);

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});

const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };
const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

beforeEach(() => {
  store.clear();
  (authService as FakeAuthService).__reset();
  mockWidth = 1440;
  setOsColorScheme('light');
});

/** Opens the account menu from its trigger and returns queries scoped to the open menu. */
async function openAccountMenu(triggerTestId: 'topbar-account-menu' | 'appbar-account-menu') {
  await fireEvent.press(await screen.findByTestId(triggerTestId));
  return within(await screen.findByTestId('account-menu'));
}

async function chooseFromMenu(toggleName: RegExp, mode: 'System' | 'Light' | 'Dark') {
  await fireEvent.press(await screen.findByRole('button', { name: toggleName }));
  const menu = screen.getByTestId('theme-mode-menu');
  await fireEvent.press(within(menu).getByRole('radio', { name: mode }));
  await waitFor(() => expect(screen.queryByTestId('theme-mode-menu')).toBeNull());
}

describe('theme setting', () => {
  it('signed-out /settings redirects to /login (TS4)', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/settings' });
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(screen.queryByText('Appearance')).toBeNull();
  });

  it('the account menu Settings item opens /settings and is current there (TS1, TS4, AM7)', async () => {
    await authService.signIn(demo.username, demo.password);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    let menu = await openAccountMenu('topbar-account-menu');
    const item = menu.getByRole('menuitem', { name: 'Settings' });
    expect(item).not.toBeSelected();
    await fireEvent.press(item);
    await waitFor(() => expect(r.getPathname()).toBe('/settings'));
    expect(await screen.findByText('Appearance')).toBeOnTheScreen();
    expect(screen.queryByTestId('account-menu')).toBeNull();
    expect(screen.getByRole('link', { name: 'Vendor Management' })).not.toBeSelected();
    expect(screen.getByLabelText('Office of the City Market Administrator / Settings')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();

    // On /settings the item is current, and choosing it only closes the menu.
    menu = await openAccountMenu('topbar-account-menu');
    expect(menu.getByRole('menuitem', { name: 'Settings' })).toBeSelected();
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Settings' }));
    await waitFor(() => expect(screen.queryByTestId('account-menu')).toBeNull());
    expect(r.getPathname()).toBe('/settings');
  });

  it('the Settings radios re-theme the portal and persist; the shell has no quick toggle (TS2, TS5, AM14)', async () => {
    await authService.signIn(demo.username, demo.password);
    await renderRouter(appRoutes(), { initialUrl: '/settings' });
    expect(await screen.findByTestId('topbar-account-menu')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.light.surfaceContainerLowest });

    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.dark.surfaceContainerLowest });
    await waitFor(() => expect(store.get(THEME_PREFERENCE_KEY)).toBe('dark'));
    // The account menu follows the theme too.
    await openAccountMenu('topbar-account-menu');
    expect(screen.getByTestId('account-menu')).toHaveStyle({ backgroundColor: Colors.dark.surfaceContainerLowest });
  });

  it('System follows the OS across the portal (TS2)', async () => {
    await authService.signIn(demo.username, demo.password);
    await renderRouter(appRoutes(), { initialUrl: '/settings' });
    const card = await screen.findByTestId('appearance-card');
    expect(card).toHaveStyle({ backgroundColor: Colors.light.surfaceContainerLowest });
    await act(async () => setOsColorScheme('dark'));
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.dark.surfaceContainerLowest });
    // An explicit Light override then ignores the OS.
    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.light.surfaceContainerLowest });
  });

  it('survives sign-out and relaunch, and the login control uses it (TS3, TS5)', async () => {
    await authService.signIn(demo.username, demo.password);
    const first = await renderRouter(appRoutes(), { initialUrl: '/settings' });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Dark' }));
    await waitFor(() => expect(store.get(THEME_PREFERENCE_KEY)).toBe('dark'));

    const menu = await openAccountMenu('topbar-account-menu');
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(first.getPathname()).toBe('/login');
    expect((authService as FakeAuthService).__persisted()).toBeNull();
    expect(store.get(THEME_PREFERENCE_KEY)).toBe('dark');
    expect(screen.getByRole('button', { name: 'Display mode: Dark' })).toBeOnTheScreen();
    expect(screen.getByTestId('login-gold-rule')).toHaveStyle({ backgroundColor: Colors.dark.secondaryContainer });

    // The login control changes the same preference.
    await chooseFromMenu(/^Display mode: /, 'Light');
    expect(screen.getByRole('button', { name: 'Display mode: Light' })).toBeOnTheScreen();
    await waitFor(() => expect(store.get(THEME_PREFERENCE_KEY)).toBe('light'));
    await first.unmount();

    // Relaunch: the stored value is read again.
    await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByRole('button', { name: 'Display mode: Light' })).toBeOnTheScreen();
    expect(screen.getByTestId('login-gold-rule')).toHaveStyle({ backgroundColor: Colors.light.secondaryContainer });
  });

  it('a stored Dark preference applies to the login screen on launch (TS3)', async () => {
    store.set(THEME_PREFERENCE_KEY, 'dark');
    await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByRole('button', { name: 'Display mode: Dark' })).toBeOnTheScreen();
    expect(screen.getByTestId('login-gold-rule')).toHaveStyle({ backgroundColor: Colors.dark.secondaryContainer });
  });

  it('on narrow widths the account menu is in the app bar and the nav sheet has no footer (TS4, TS5, AM2, AM13)', async () => {
    mockWidth = 390;
    await authService.signIn(demo.username, demo.password);
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByTestId('appbar-account-menu')).toBeOnTheScreen();
    expect(screen.queryByTestId('topbar-account-menu')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();

    // The nav sheet keeps the navigation only.
    await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(await screen.findByRole('button', { name: 'Close navigation menu' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close navigation menu' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Close navigation menu' })).toBeNull());

    const menu = await openAccountMenu('appbar-account-menu');
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Settings' }));
    await waitFor(() => expect(r.getPathname()).toBe('/settings'));
    await fireEvent.press(await screen.findByRole('radio', { name: 'Dark' }));
    await waitFor(() => expect(store.get(THEME_PREFERENCE_KEY)).toBe('dark'));
    expect((await openAccountMenu('appbar-account-menu')).getByRole('menuitem', { name: 'Settings' })).toBeSelected();
  });
});
