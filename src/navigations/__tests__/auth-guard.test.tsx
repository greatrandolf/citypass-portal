import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { act } from '@testing-library/react-native';

import { AuthError, authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD, type FakeAuthService } from '../../../jest/fakes';

// Test-only synthetic officer (generated password) from the Jest fakes, never from UI code.
const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };
const fakeAuth = authService as FakeAuthService;

beforeEach(() => fakeAuth.__reset());

async function signInDirectly() {
  await authService.signIn(demo.email, demo.password);
  expect(fakeAuth.__persisted()).not.toBeNull();
}

describe('auth guards', () => {
  it.each(['/', '/vendors', '/vendors/CEB-VND-2026-0001'])('signed-out %s lands on /login (AC1)', async (url) => {
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(screen.queryByText('Vendor Registration & ID Issuance')).toBeNull();
    expect(screen.queryByText('Profile & QR Pass View')).toBeNull();
  });

  it('signing in as an officer lands on /vendors (AC7′)', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await fireEvent.changeText(await screen.findByLabelText('Email'), `  ${demo.email.toUpperCase()} `);
    await fireEvent.changeText(screen.getByLabelText('Password'), demo.password);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors');
    expect(screen.getByText('Printer Ready: Test Printer')).toBeOnTheScreen();
  });

  it('a stored session restores straight into the portal (AC8)', async () => {
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors');
  });

  it('a session that can no longer be restored lands on /login (AC8)', async () => {
    await signInDirectly();
    fakeAuth.__reset(); // e.g. the persisted Firebase user is gone
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
  });

  it('signed-in /login redirects to /vendors (AC9)', async () => {
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/vendors');
  });

  it('sign out from the account menu clears the session and returns to /login (AC10, AM8)', async () => {
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await fireEvent.press(await screen.findByTestId('appbar-account-menu'));
    const menu = within(await screen.findByTestId('account-menu'));
    expect(menu.getByText('Test Officer')).toBeOnTheScreen();
    expect(menu.getByText('Test Desk')).toBeOnTheScreen();
    expect(menu.getByText('officer@example.test')).toBeOnTheScreen();
    await fireEvent.press(menu.getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(fakeAuth.__persisted()).toBeNull();
    // The portal is no longer in history.
    expect(screen.queryByText('Vendor Registration & ID Issuance')).toBeNull();
  });

  it('the nav sheet closes with its close button and after choosing a destination (AC13)', async () => {
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Open navigation menu' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close navigation menu' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Close navigation menu' })).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'Open navigation menu' }));
    await fireEvent.press(await screen.findByRole('link', { name: 'Profile & QR Pass View' }));
    // VE1: the default pass is the newest vendor (one import batch: the highest ID).
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0004'));
    expect(screen.queryByRole('button', { name: 'Close navigation menu' })).toBeNull();
  });

  it('pass view shows the vendor, association, business and a 220 px QR (AC37, AI5)', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors/CEB-VND-2026-0001' });
    expect(await screen.findByText('Contact number')).toBeOnTheScreen();
    expect(screen.getAllByText('ALPHA TESTVENDOR').length).toBeGreaterThan(0);
    expect(screen.getByTestId('pass-qr')).toHaveProp('width', 220);
    expect(screen.getByText('0917 000 0001')).toBeOnTheScreen();
    expect(screen.getByText('Association')).toBeOnTheScreen();
    expect(screen.getAllByText('TEST VENDORS ASSOCIATION').length).toBeGreaterThan(0);
    expect(screen.getByText('Type of business')).toBeOnTheScreen();
    expect(screen.getByText('Business address')).toBeOnTheScreen();
    expect(screen.getByText('Test Street 1')).toBeOnTheScreen();
    // Personal details from the association list, for the signed-in officer.
    const details = within(screen.getByTestId('vendor-details'));
    expect(details.getByText('Vendor details')).toBeOnTheScreen();
    expect(details.getByText('Mar 04, 1980 (age 46)')).toBeOnTheScreen();
    expect(details.getByText('Female')).toBeOnTheScreen();
    expect(details.getByText('SINGLE')).toBeOnTheScreen();
    expect(details.getByText('TEST TOWN')).toBeOnTheScreen();
    expect(details.getByText('TEST ROAD 1')).toBeOnTheScreen();
    expect(details.getByText('TEST BARANGAY')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Print ID Card' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Back to Registration' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors'));
    // Unmount before the real timers come back: the queries' 5-minute garbage-collection timers are
    // then fake and dropped, instead of keeping the Jest worker alive after the file finishes.
    await screen.unmount();
    jest.useRealTimers();
  });

  it('unknown vendor ID shows "Vendor not found" (AC37)', async () => {
    await signInDirectly();
    await renderRouter(appRoutes(), { initialUrl: '/vendors/CEB-VND-2026-9999' });
    expect(await screen.findByText('Vendor not found')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Back to Registration' })).toBeOnTheScreen();
  });

  it("a sign-out from another tab returns to /login (AC8′)", async () => {
    await signInDirectly();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    await act(async () => fakeAuth.__emitSessionChange(null));
    expect(await screen.findByText('Officer sign in')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
  });

  it('a signed-in non-officer is signed out with the not-authorized message', async () => {
    jest.spyOn(authService, 'signIn').mockRejectedValueOnce(new AuthError('not-authorized'));
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await fireEvent.changeText(await screen.findByLabelText('Email'), 'clerk@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass portal.');
    expect(r.getPathname()).toBe('/login');
  });
});
