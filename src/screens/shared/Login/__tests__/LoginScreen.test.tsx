import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createQueryClient, QueryProvider } from '@packages/tanstack/query';

import { Colors } from '@/constants/theme';
import { AuthProvider } from '@/hooks/use-auth';
import { AuthError, authService, type Session } from '@/services';

import { LoginScreen } from '..';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../../../jest/fakes';

const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };

async function renderLogin() {
  await render(
    <QueryProvider client={createQueryClient()}>
      <AuthProvider>
        <LoginScreen />
      </AuthProvider>
    </QueryProvider>,
  );
}

afterEach(() => jest.restoreAllMocks());

describe('LoginScreen', () => {
  it("shows the brand, gold rule, labelled fields and Sign in (AC2′)", async () => {
    await renderLogin();
    expect(screen.getByText('CityPass Cebu')).toBeOnTheScreen();
    expect(screen.getByText('Cebu City Hall Portal')).toBeOnTheScreen();
    expect(screen.getByText('Officer sign in')).toBeOnTheScreen();
    expect(screen.getByTestId('login-gold-rule')).toHaveStyle({ backgroundColor: Colors.light.secondaryContainer });
    expect(screen.getByLabelText('Email')).toHaveProp('autoComplete', 'email');
    expect(screen.getByLabelText('Email')).toHaveProp('keyboardType', 'email-address');
    expect(screen.getByLabelText('Password')).toHaveProp('autoComplete', 'current-password');
    expect(screen.queryByText(/username/i)).toBeNull();
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: 'CityPass Cebu seal' })).toBeOnTheScreen();
  });

  it('toggles password visibility (AC3)', async () => {
    await renderLogin();
    const password = screen.getByLabelText('Password');
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', false);
    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveProp('secureTextEntry', true);
    expect(screen.getByRole('button', { name: 'Show password' })).toBeOnTheScreen();
  });

  it("validates before calling the service (AC4′)", async () => {
    const signIn = jest.spyOn(authService, 'signIn');
    await renderLogin();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'officer@cebu');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address')).toBeOnTheScreen();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows a busy, disabled button and ignores a second press (AC5)', async () => {
    let resolve: (s: Session) => void = () => undefined;
    const signIn = jest
      .spyOn(authService, 'signIn')
      .mockImplementation(() => new Promise<Session>((r) => (resolve = r)));
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'officer@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'anything');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    const busy = screen.getByRole('button', { name: 'Signing in' });
    expect(busy).toBeDisabled();
    expect(busy).toBeBusy();
    await fireEvent.press(busy);
    await fireEvent(screen.getByLabelText('Password'), 'submitEditing');
    expect(signIn).toHaveBeenCalledTimes(1);
    resolve({
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 1000).toISOString(),
      officer: { id: '1', name: 'A', desk: 'D', deskPrinter: 'P', username: 'u', email: 'e' },
      roles: ['officer'],
    });
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['unknown email', 'someone-else@example.com', demo.password],
    ['wrong password', demo.email, 'wrong-password'],
  ])("shows one generic error for an %s and clears the password (AC6′)", async (_case, email, password) => {
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), email);
    await fireEvent.changeText(screen.getByLabelText('Password'), password);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Incorrect email or password.');
    expect(screen.getByLabelText('Email')).toHaveProp('value', email);
    expect(screen.getByLabelText('Password')).toHaveProp('value', '');
  });

  it.each([
    ['too-many-requests', 'Too many attempts. Wait a moment and try again.'],
    ['network', 'Could not reach the server. Check your connection and try again.'],
    ['not-authorized', 'This account is not authorized for the CityPass portal.'],
  ] as const)("shows the %s message (AC6′)", async (code, message) => {
    jest.spyOn(authService, 'signIn').mockRejectedValueOnce(new AuthError(code));
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'officer@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('never shows a raw (non-AuthError) message', async () => {
    jest.spyOn(authService, 'signIn').mockRejectedValueOnce(new Error('Firebase: Error (auth/internal-error).'));
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'officer@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong while signing in. Please try again.');
    expect(screen.queryByText(/Firebase/)).toBeNull();
  });

  it('explains a restore that found a non-officer account', async () => {
    jest.spyOn(authService, 'restoreSession').mockRejectedValueOnce(new AuthError('not-authorized'));
    await renderLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass portal.');
  });

  it('submits from the keyboard return key (step 8)', async () => {
    const signIn = jest.spyOn(authService, 'signIn');
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), demo.email);
    await fireEvent.changeText(screen.getByLabelText('Password'), demo.password);
    await fireEvent(screen.getByLabelText('Password'), 'submitEditing');
    await waitFor(() => expect(signIn).toHaveBeenCalledWith(demo.email, demo.password));
  });
});
