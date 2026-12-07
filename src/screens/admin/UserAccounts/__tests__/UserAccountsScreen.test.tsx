/** UA17–UA21: User Accounts list, create/edit dialog, activation panel and confirmations. Synthetic fakes only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { AccountsError, accountsService, authService, clipboardService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import {
  TEST_STAFF,
  type FakeAccountsService,
  type FakeAuthService,
  type FakeClipboard,
} from '../../../../../jest/fakes';
import { EMPTY_ACCOUNTS_TEXT, REGENERATE_CONFIRM_TEXT } from '..';
import { SHOWN_ONCE_TEXT } from '../ActivationPanel';

jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});

// Expose the encoded payload (the real QrCode draws an SVG path from it).
jest.mock('@packages/ui/QrCode', () => {
  const { View } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('@packages/ui/QrCode'),
    QrCode: (p: { payload: string; size: number; accessibilityLabel?: string; testID?: string }) => (
      <View testID={p.testID} accessible accessibilityRole="image" accessibilityLabel={p.accessibilityLabel} payload={p.payload} width={p.size} />
    ),
  };
});

const ORIGIN = 'https://portal.example.test';
const fakeAuth = authService as FakeAuthService;
const fakeAccounts = accountsService as FakeAccountsService;
const fakeClipboard = clipboardService as FakeClipboard;

beforeEach(() => {
  fakeAuth.__reset();
  fakeAccounts.__reset();
  fakeClipboard.__reset();
  // Amendment A: a Super Admin manages every account (an admin-only session now has an empty scope).
  fakeAuth.__signInAs(TEST_STAFF.superAdmin);
});
afterEach(() => jest.restoreAllMocks());

async function openAccounts() {
  const r = await renderRouter(appRoutes(), { initialUrl: '/accounts' });
  expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
  return r;
}

const dialog = () => within(screen.getByTestId('account-dialog'));
const checkbox = (name: string) => dialog().getByRole('checkbox', { name });

async function openCreate() {
  await fireEvent.press(screen.getByRole('button', { name: 'New account' }));
  expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
}

describe('create dialog roles (UA17)', () => {
  it('starts unchecked, requires a role, and has a tri-state Vendor Management parent', async () => {
    await openAccounts();
    await openCreate();
    for (const name of ['Vendor Management', 'Inspector', 'Officer', 'Street Sweepers', 'CCTO Personnel']) {
      expect(checkbox(name)).not.toBeChecked();
    }
    // Amendment A (supersedes UA17's "no Admin checkbox"): Super Admin viewers get an Administration group.
    expect(checkbox('Super Admin')).not.toBeChecked();
    expect(checkbox('Admin')).not.toBeChecked();

    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(dialog().getByText('Select at least one role')).toBeOnTheScreen();

    await fireEvent.press(checkbox('Inspector'));
    expect(checkbox('Inspector')).toBeChecked();
    expect(checkbox('Vendor Management')).toBePartiallyChecked();
    expect(dialog().queryByText('Select at least one role')).toBeNull();

    await fireEvent.press(checkbox('Vendor Management'));
    expect(checkbox('Vendor Management')).toBeChecked();
    expect(checkbox('Inspector')).toBeChecked();
    expect(checkbox('Officer')).toBeChecked();

    await fireEvent.press(checkbox('Vendor Management'));
    expect(checkbox('Vendor Management')).not.toBeChecked();
    expect(checkbox('Inspector')).not.toBeChecked();
    expect(checkbox('Officer')).not.toBeChecked();

    await fireEvent.press(checkbox('Street Sweepers'));
    expect(checkbox('Street Sweepers')).toBeChecked();
    expect(checkbox('CCTO Personnel')).not.toBeChecked();
    expect(checkbox('Vendor Management')).not.toBeChecked();
    await fireEvent.press(checkbox('CCTO Personnel'));
    await fireEvent.press(checkbox('Street Sweepers'));
    expect(checkbox('Street Sweepers')).not.toBeChecked();
    expect(checkbox('CCTO Personnel')).toBeChecked();
  });
});

describe('create → activation panel (UA18)', () => {
  it('shows the QR, link, expiry and shown-once note; Copy link copies exactly the URL', async () => {
    const create = jest.spyOn(accountsService, 'create');
    await openAccounts();
    await openCreate();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Inspector');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.inspector@example.test');
    await fireEvent.press(checkbox('Inspector'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));

    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(create).toHaveBeenCalledWith({ name: 'QA Inspector', email: 'qa.inspector@example.test', roles: ['inspector'] });
    const { activation } = await create.mock.results[0].value;
    const url = `${ORIGIN}/activate#token=${activation.token}`;
    const qr = screen.getByRole('image', { name: 'Activation QR code for QA Inspector' });
    expect(qr).toHaveProp('payload', url);
    expect(qr).toHaveProp('width', 240);
    expect(screen.getByTestId('activation-link')).toHaveTextContent(url);
    expect(screen.getByTestId('activation-valid-until')).toHaveTextContent(/^Valid until .+ \(Asia\/Manila\)$/);
    expect(screen.getByText(SHOWN_ONCE_TEXT)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(fakeClipboard.copy).toHaveBeenCalledWith(url);
    expect(fakeClipboard.copied).toEqual([url]);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByTestId('activation-panel')).toBeNull());
    const row = await screen.findByText('QA Inspector');
    expect(row).toBeOnTheScreen();
    const created = screen.getAllByTestId(/^account-row-/).find((r) => within(r).queryByText('QA Inspector'));
    expect(created && within(created).getByLabelText('Status: Pending activation')).toBeOnTheScreen();
  });
});

describe('server errors stay inline (UA19)', () => {
  it('already-exists shows under Email, keeps the dialog open and the values', async () => {
    await openAccounts();
    await openCreate();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Duplicate');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'alpha.pending@example.test');
    await fireEvent.press(checkbox('CCTO Personnel'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await dialog().findByText('An account with this email already exists')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Full name')).toHaveDisplayValue('QA Duplicate');
    expect(dialog().getByLabelText('Email')).toHaveDisplayValue('alpha.pending@example.test');
    expect(checkbox('CCTO Personnel')).toBeChecked();
    expect(screen.queryByTestId('activation-panel')).toBeNull();
  });

  it('invalid-argument fieldErrors.email shows under Email', async () => {
    await openAccounts();
    await openCreate();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Sweeper');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.sweeper@example.test');
    await fireEvent.press(checkbox('Street Sweepers'));
    fakeAccounts.__failNext(new AccountsError('invalid-input', undefined, { email: 'Enter a valid email address' }));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await dialog().findByText('Enter a valid email address')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Email')).toHaveDisplayValue('qa.sweeper@example.test');
  });

  it('edit keeps the email read-only and saves new roles', async () => {
    const update = jest.spyOn(accountsService, 'update');
    await openAccounts();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Sweeper' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Email')).not.toBeEnabled();
    expect(checkbox('Street Sweepers')).toBeChecked();
    await fireEvent.press(checkbox('CCTO Personnel'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenCalledWith('sweeper-test-1', { name: 'Charlie Sweeper', roles: ['streetSweeper', 'ccto'] });
    expect(await screen.findByText('Charlie Sweeper was saved.')).toBeOnTheScreen();
  });
});

describe('regenerate and deactivate (UA20)', () => {
  const row = (uid: string) => within(screen.getByTestId(`account-row-${uid}`));

  it('regenerate asks first; cancel calls nothing; confirm shows a new activation panel', async () => {
    const regenerate = jest.spyOn(accountsService, 'regenerateActivation');
    await openAccounts();
    await fireEvent.press(row('pending-test-1').getByRole('button', { name: 'Regenerate activation for Alpha Pending' }));
    const confirm = within(await screen.findByTestId('confirm-dialog'));
    expect(confirm.getByText(new RegExp(REGENERATE_CONFIRM_TEXT))).toBeOnTheScreen();
    await fireEvent.press(confirm.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).toBeNull());
    expect(regenerate).not.toHaveBeenCalled();

    await fireEvent.press(row('pending-test-1').getByRole('button', { name: 'Regenerate activation for Alpha Pending' }));
    await fireEvent.press(within(await screen.findByTestId('confirm-dialog')).getByRole('button', { name: 'Regenerate' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(regenerate).toHaveBeenCalledWith('pending-test-1');
    expect(screen.getByRole('image', { name: 'Activation QR code for Alpha Pending' })).toBeOnTheScreen();
  });

  it('deactivate asks first, then the row shows Deactivated and offers Reactivate; the own row has no Deactivate', async () => {
    await openAccounts();
    expect(row('superadmin-test-1').queryByRole('button', { name: /^Deactivate/ })).toBeNull();
    await fireEvent.press(row('sweeper-test-1').getByRole('button', { name: 'Deactivate Charlie Sweeper' }));
    const confirm = within(await screen.findByTestId('confirm-dialog'));
    expect(confirm.getByText(/can't sign in/)).toBeOnTheScreen();
    await fireEvent.press(confirm.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(row('sweeper-test-1').getByLabelText('Status: Deactivated')).toBeOnTheScreen());
    expect(row('sweeper-test-1').getByRole('button', { name: 'Reactivate Charlie Sweeper' })).toBeOnTheScreen();
    expect(row('sweeper-test-1').queryByRole('button', { name: /^Regenerate/ })).toBeNull();

    await fireEvent.press(row('sweeper-test-1').getByRole('button', { name: 'Reactivate Charlie Sweeper' }));
    await waitFor(() => expect(row('sweeper-test-1').getByLabelText('Status: Active')).toBeOnTheScreen());
  });
});

describe('search and list states (UA21)', () => {
  it('filters by name or email, case-insensitively', async () => {
    await openAccounts();
    await fireEvent.changeText(screen.getByLabelText('Search accounts'), 'CHARLIE');
    expect(screen.getByText('Charlie Sweeper')).toBeOnTheScreen();
    expect(screen.queryByText('Alpha Pending')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search accounts'), 'bravo.deactivated@');
    expect(screen.getByText('Bravo Deactivated')).toBeOnTheScreen();
    expect(screen.queryByText('Charlie Sweeper')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search accounts'), 'zulu');
    expect(screen.getByText('No accounts match "zulu".')).toBeOnTheScreen();
  });

  it('shows loading, then empty', async () => {
    let resolve: (v: []) => void = () => undefined;
    jest.spyOn(accountsService, 'list').mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    expect(await screen.findByRole('progressbar', { name: 'Loading accounts' })).toBeOnTheScreen();
    resolve([]);
    expect(await screen.findByText(EMPTY_ACCOUNTS_TEXT)).toBeOnTheScreen();
  });

  it('shows an error with Retry', async () => {
    fakeAccounts.__failNext(new AccountsError('network'));
    await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    expect(await screen.findByTestId('accounts-error')).toHaveTextContent(/Could not reach the server/);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Alpha Pending')).toBeOnTheScreen();
  });
});
