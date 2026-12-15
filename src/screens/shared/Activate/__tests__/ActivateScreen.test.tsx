/** UA22: web activation page (set a password). The fragment reader is mocked; the web version is unit tested. */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { ACTIVATION_INVALID_MESSAGE, AccountsError, accountsService, authService } from '@/services';
import { PASSWORD_MESSAGES } from '@/utils/password-policy';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAccountsService, type FakeAuthService } from '../../../../../jest/fakes';
import { withAllModulesOn } from '../../../../../jest/module-switch';

const mockHash = { token: null as string | null, supported: true };
jest.mock('../read-activation-hash', () => ({
  get ACTIVATION_LINKS_SUPPORTED() {
    return mockHash.supported;
  },
  activationTokenSnapshot: jest.fn(() => mockHash.token),
  subscribeActivationToken: () => () => undefined,
}));
const { activationTokenSnapshot } = jest.requireMock<{ activationTokenSnapshot: jest.Mock }>('../read-activation-hash');

const fakeAuth = authService as FakeAuthService;
const fakeAccounts = accountsService as FakeAccountsService;
/** Synthetic password generated per run. */
const PASSWORD = `pw${Math.random().toString(36).slice(2, 10)}42`;

beforeEach(() => {
  fakeAuth.__reset();
  fakeAccounts.__reset();
  mockHash.token = null;
  mockHash.supported = true;
  activationTokenSnapshot.mockClear();
});
afterEach(() => jest.restoreAllMocks());

async function openWith(token: string | null) {
  mockHash.token = token;
  const r = await renderRouter(appRoutes(), { initialUrl: '/activate' });
  return r;
}

describe('ActivateScreen (UA22)', () => {
  it('shows the account, validates the passwords, redeems, signs in and lands by role', async () => {
    const token = fakeAccounts.__issueToken('sweeper-test-1');
    const redeem = jest.spyOn(accountsService, 'redeemActivationWeb');
    const signIn = jest.spyOn(authService, 'signIn');
    const r = await openWith(token);
    expect(await screen.findByText('Charlie Sweeper')).toBeOnTheScreen();
    expect(activationTokenSnapshot).toHaveBeenCalled();
    expect(screen.getByText('sweeper@example.test')).toBeOnTheScreen();
    // Street Sweepers is a hidden module: no role badge (AC-23).
    expect(screen.queryByLabelText(/^Role: /)).toBeNull();
    expect(screen.queryByText(/Street Sweepers/)).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Password'), 'short1');
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    expect(await screen.findByText(PASSWORD_MESSAGES.length)).toBeOnTheScreen();
    expect(redeem).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), `${PASSWORD}x`);
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    expect(await screen.findByText("Passwords don't match")).toBeOnTheScreen();
    expect(redeem).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Confirm password'), PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    // A street-sweeper-only account lands on the placeholder home while the module is hidden (AC-23).
    await waitFor(() => expect(r.getPathname()).toBe('/home'));
    expect(redeem).toHaveBeenCalledWith(token, PASSWORD);
    expect(signIn).toHaveBeenCalledWith('sweeper@example.test', PASSWORD);
    expect(redeem.mock.invocationCallOrder[0]).toBeLessThan(signIn.mock.invocationCallOrder[0]);
    expect(await screen.findByText('No modules available yet')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Role: /)).toBeNull();
    expect(screen.queryByText('District 2 Cleaners — Route Assignment')).toBeNull();
  });

  it('an Admin + Inspector preview shows its badges and the password copy, and lands on /accounts', async () => {
    const token = fakeAccounts.__issueToken('admin-insp-test-1');
    const r = await openWith(token);
    expect(await screen.findByText('Golf Inspector Admin')).toBeOnTheScreen();
    expect(screen.getByText('golf.admin@example.test')).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^Role: /).map((b) => b.props.accessibilityLabel)).toEqual(['Role: Inspector', 'Role: Admin']);
    expect(
      screen.getByText('Choose a password for the CityPass portal. You will sign in with your email and this password.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    await waitFor(() => expect(r.getPathname()).toBe('/accounts'));
  });

  describe('with the modules switched on', () => {
    withAllModulesOn();

    it('a street-sweeper-only preview shows its badge and lands on its module', async () => {
      const token = fakeAccounts.__issueToken('sweeper-test-1');
      const r = await openWith(token);
      expect(await screen.findByText('Charlie Sweeper')).toBeOnTheScreen();
      expect(screen.getByLabelText('Role: Street Sweepers')).toBeOnTheScreen();
      await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
      await fireEvent.changeText(screen.getByLabelText('Confirm password'), PASSWORD);
      await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
      await waitFor(() => expect(r.getPathname()).toBe('/street-sweepers'));
    });
  });

  it('shows the server password rule inline', async () => {
    const token = fakeAccounts.__issueToken('pending-test-1');
    await openWith(token);
    expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
    fakeAccounts.__failNext(new AccountsError('invalid-input', undefined, { password: PASSWORD_MESSAGES.email }));
    await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    expect(await screen.findByText(PASSWORD_MESSAGES.email)).toBeOnTheScreen();
  });

  it.each([
    ['an unknown token', () => 'unknown'.padEnd(43, 'z')],
    [
      'a used token',
      () => {
        const t = fakeAccounts.__issueToken('pending-test-1');
        fakeAccounts.__issueToken('pending-test-1'); // regenerated: t no longer works
        return t;
      },
    ],
    ['no token', () => null],
  ])('%s shows the expired/used message and no password form', async (_label, make) => {
    await openWith(make());
    expect(await screen.findByText(ACTIVATION_INVALID_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('a token that became invalid while the form was open switches to the message', async () => {
    const token = fakeAccounts.__issueToken('pending-test-1');
    await openWith(token);
    expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
    fakeAccounts.__failNext(new AccountsError('activation-invalid'));
    await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Set password and sign in' }));
    expect(await screen.findByText(ACTIVATION_INVALID_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('a network error offers Try again', async () => {
    const token = fakeAccounts.__issueToken('pending-test-1');
    fakeAccounts.__failNext(new AccountsError('network'));
    await openWith(token);
    expect(await screen.findByTestId('activate-error')).toHaveTextContent(/Could not reach the server/);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
  });

  it('a signed-in visitor sees "Signed in as" and can sign out to continue', async () => {
    const token = fakeAccounts.__issueToken('pending-test-1');
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const r = await openWith(token);
    expect(await screen.findByText('Signed in as Test Officer')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/activate');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/activate');
  });

  it('a Super Admin preview (all six roles) shows one "Super Admin" badge (UA52)', async () => {
    const token = fakeAccounts.__issueToken('superadmin-test-1');
    await openWith(token);
    expect(await screen.findByText('Test Super Admin')).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^Role: /).map((b) => b.props.accessibilityLabel)).toEqual(['Role: Super Admin']);
  });

  it('native builds ask to open the link in a browser', async () => {
    mockHash.supported = false;
    await openWith(null);
    expect(await screen.findByText('Open this activation link in a web browser to set your password.')).toBeOnTheScreen();
  });
});
