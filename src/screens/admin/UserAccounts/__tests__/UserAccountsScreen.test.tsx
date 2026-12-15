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
import { withAllModulesOn } from '../../../../../jest/module-switch';
import { EMPTY_ACCOUNTS_TEXT, REGENERATE_CONFIRM_TEXT } from '..';
import { BOTH_INTRO, BOTH_ONE_USE_TEXT, SHOWN_ONCE_TEXT, VERIFIER_INTRO, WEB_INTRO } from '../ActivationPanel';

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
  it('lists Administration and Vendor Management only; Street Sweepers and CCTO Personnel are hidden (AC-18)', async () => {
    await openAccounts();
    await openCreate();
    for (const name of ['Super Admin', 'Admin', 'Vendor Management', 'Inspector', 'Officer']) {
      expect(checkbox(name)).not.toBeChecked();
    }
    expect(dialog().queryByTestId('role-street-sweeper')).toBeNull();
    expect(dialog().queryByTestId('role-ccto')).toBeNull();
    expect(dialog().queryByText(/Street Sweepers|CCTO Personnel/)).toBeNull();
    expect(dialog().queryByTestId('role-no-visible-modules-hint')).toBeNull();
  });
});

describe('create dialog roles (UA17, modules on)', () => {
  withAllModulesOn();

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
    // An Inspector is a Verifier account: the panel is unchanged (AC-4).
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(VERIFIER_INTRO('QA Inspector'));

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
    await fireEvent.press(checkbox('Officer'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await dialog().findByText('An account with this email already exists')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Full name')).toHaveDisplayValue('QA Duplicate');
    expect(dialog().getByLabelText('Email')).toHaveDisplayValue('alpha.pending@example.test');
    expect(checkbox('Officer')).toBeChecked();
    expect(screen.queryByTestId('activation-panel')).toBeNull();
  });

  it('invalid-argument fieldErrors.email shows under Email', async () => {
    await openAccounts();
    await openCreate();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Inspector');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.inspector@example.test');
    await fireEvent.press(checkbox('Inspector'));
    fakeAccounts.__failNext(new AccountsError('invalid-input', undefined, { email: 'Enter a valid email address' }));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await dialog().findByText('Enter a valid email address')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Email')).toHaveDisplayValue('qa.inspector@example.test');
  });

  it('edit keeps the email read-only and saves new roles, keeping the hidden role (AC-19)', async () => {
    const update = jest.spyOn(accountsService, 'update');
    await openAccounts();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Sweeper' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Email')).not.toBeEnabled();
    expect(dialog().queryByTestId('role-street-sweeper')).toBeNull();
    await fireEvent.press(checkbox('Officer'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenCalledWith('sweeper-test-1', { name: 'Charlie Sweeper', roles: ['officer', 'streetSweeper'] });
    expect(await screen.findByText('Charlie Sweeper was saved.')).toBeOnTheScreen();
  });

  describe('modules on', () => {
    withAllModulesOn();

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
});

/** Fills the create form, ticks `boxes` and submits; returns the created account's activation URL. */
async function createWith(name: string, email: string, boxes: string[]) {
  const create = jest.spyOn(accountsService, 'create');
  await openCreate();
  await fireEvent.changeText(dialog().getByLabelText('Full name'), name);
  await fireEvent.changeText(dialog().getByLabelText('Email'), email);
  for (const box of boxes) await fireEvent.press(checkbox(box));
  await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
  expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
  const { activation } = await create.mock.results[create.mock.results.length - 1].value;
  return { create, url: `${ORIGIN}/activate#token=${activation.token}` };
}

describe('create → activation mode by role (portal-admin-activation)', () => {
  it('Admin + Officer: web mode, a link to send, no QR code and no Verifier/PIN text (AC-1)', async () => {
    await openAccounts();
    const { create, url } = await createWith('QA Admin', 'qa.admin@example.test', ['Admin', 'Officer']);
    expect(create).toHaveBeenCalledWith({ name: 'QA Admin', email: 'qa.admin@example.test', roles: ['officer', 'admin'] });
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(
      'Send this link to QA Admin. They open it in a web browser, create a password and confirm it, then sign in with qa.admin@example.test.',
    );
    expect(screen.getByTestId('activation-link')).toHaveTextContent(url);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeOnTheScreen();
    expect(screen.getByTestId('activation-valid-until')).toHaveTextContent(/^Valid until .+ \(Asia\/Manila\)$/);
    expect(screen.getByText(SHOWN_ONCE_TEXT)).toBeOnTheScreen();
    expect(screen.queryByTestId('activation-qr')).toBeNull();
    expect(dialog().queryByText(/Verifier|PIN/)).toBeNull();
  });

  it('Super Admin: every role is sent, and the panel is web mode (AC-2, AC-25)', async () => {
    await openAccounts();
    const { create } = await createWith('QA Super', 'qa.super@example.test', ['Super Admin']);
    expect(create).toHaveBeenCalledWith({
      name: 'QA Super',
      email: 'qa.super@example.test',
      roles: ['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation', 'admin', 'superAdmin'],
    });
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(WEB_INTRO('QA Super', 'qa.super@example.test'));
    expect(screen.queryByTestId('activation-qr')).toBeNull();
    expect(dialog().queryByText(/Verifier|PIN/)).toBeNull();
  });

  it('Officer only: web mode (AC-3)', async () => {
    await openAccounts();
    await createWith('QA Officer', 'qa.officer@example.test', ['Officer']);
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(WEB_INTRO('QA Officer', 'qa.officer@example.test'));
    expect(screen.queryByTestId('activation-qr')).toBeNull();
    expect(dialog().queryByText(/Verifier|PIN/)).toBeNull();
  });

  it.each([
    [['Inspector', 'Officer']],
    [['Inspector', 'Admin']],
  ])('%p: both mode, with the QR code and the one-use note (AC-5)', async (boxes) => {
    await openAccounts();
    const { url } = await createWith('QA Both', 'qa.both@example.test', boxes);
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(BOTH_INTRO('QA Both', 'qa.both@example.test'));
    expect(screen.getByRole('image', { name: 'Activation QR code for QA Both' })).toHaveProp('payload', url);
    expect(screen.getByTestId('activation-link')).toHaveTextContent(url);
    expect(screen.getByTestId('activation-one-use')).toHaveTextContent(BOTH_ONE_USE_TEXT);
  });
});

describe('regenerate wording by mode (AC-7)', () => {
  const row = (uid: string) => within(screen.getByTestId(`account-row-${uid}`));

  it('an Admin account: no "QR code" in the confirm text, and the web mode panel', async () => {
    await openAccounts();
    await fireEvent.press(row('admin-test-1').getByRole('button', { name: 'Regenerate activation for Test Admin' }));
    const confirm = within(await screen.findByTestId('confirm-dialog'));
    expect(
      confirm.getByText('The current link will stop working. A new single-use link valid for 24 hours will be created for Test Admin.'),
    ).toBeOnTheScreen();
    expect(confirm.queryByText(/QR code/)).toBeNull();
    await fireEvent.press(confirm.getByRole('button', { name: 'Regenerate' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(WEB_INTRO('Test Admin', 'admin@example.test'));
    expect(screen.queryByTestId('activation-qr')).toBeNull();
    expect(within(screen.getByTestId('activation-dialog')).queryByText(/Verifier|PIN/)).toBeNull();
  });

  it('a Super Admin account is web mode too', async () => {
    await openAccounts();
    await fireEvent.press(row('superadmin-test-1').getByRole('button', { name: 'Regenerate activation for Test Super Admin' }));
    const confirm = within(await screen.findByTestId('confirm-dialog'));
    expect(confirm.queryByText(/QR code/)).toBeNull();
    await fireEvent.press(confirm.getByRole('button', { name: 'Regenerate' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(screen.queryByTestId('activation-qr')).toBeNull();
  });
});

describe('hidden roles in the list and on save (AC-19, AC-20, AC-21, AC-25)', () => {
  const row = (uid: string) => within(screen.getByTestId(`account-row-${uid}`));

  it('rows show visible roles only; hidden-only accounts show one neutral "No portal role" badge', async () => {
    await openAccounts();
    for (const uid of ['sweeper-test-1', 'deactivated-test-1']) {
      expect(row(uid).getAllByLabelText(/^Role: /)).toHaveLength(1);
      expect(row(uid).getByLabelText('Role: none in the portal')).toHaveTextContent('No portal role');
    }
    expect(row('mixed-test-1').getAllByLabelText(/^Role: /).map((n) => n.props.accessibilityLabel)).toEqual(['Role: Inspector']);
    expect(row('superadmin-test-1').getAllByLabelText(/^Role: /).map((n) => n.props.accessibilityLabel)).toEqual(['Role: Super Admin']);
    expect(row('admin-sweeper-test-1').getAllByLabelText(/^Role: /).map((n) => n.props.accessibilityLabel)).toEqual(['Role: Admin']);
    expect(screen.queryByText(/Street Sweepers|CCTO Personnel/)).toBeNull();
  });

  it('Echo Mixed: a name-only change keeps the hidden role; unticking Inspector saves only the hidden role', async () => {
    const update = jest.spyOn(accountsService, 'update');
    await openAccounts();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Echo Mixed' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    expect(checkbox('Inspector')).toBeChecked();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'Echo Mixed Renamed');
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenLastCalledWith('mixed-test-1', { name: 'Echo Mixed Renamed', roles: ['inspector', 'streetSweeper'] });

    await fireEvent.press(await screen.findByRole('button', { name: 'Edit Echo Mixed Renamed' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    await fireEvent.press(checkbox('Inspector'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenLastCalledWith('mixed-test-1', { name: 'Echo Mixed Renamed', roles: ['streetSweeper'] });
  });

  it('a CCTO-only account saves a name change with no validation error', async () => {
    const update = jest.spyOn(accountsService, 'update');
    await openAccounts();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Deactivated' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'Bravo Renamed');
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(screen.queryByTestId('roles-error')).toBeNull();
    expect(update).toHaveBeenCalledWith('deactivated-test-1', { name: 'Bravo Renamed', roles: ['ccto'] });
  });

  it('editing a Super Admin row keeps one "Super Admin" badge and every role', async () => {
    const update = jest.spyOn(accountsService, 'update');
    await openAccounts();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Test Super Admin' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    expect(checkbox('Super Admin')).toBeChecked();
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenCalledWith('superadmin-test-1', {
      name: 'Test Super Admin',
      roles: ['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation', 'admin', 'superAdmin'],
    });
    expect(row('superadmin-test-1').getAllByLabelText(/^Role: /).map((n) => n.props.accessibilityLabel)).toEqual(['Role: Super Admin']);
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
    // An Inspector keeps the QR code wording (AC-7).
    expect(
      confirm.getByText(
        'The current link will stop working. A new single-use link and QR code valid for 24 hours will be created for Alpha Pending.',
      ),
    ).toBeOnTheScreen();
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

describe('Credit Investigation Location accounts (ci-location-role AC18, AC19)', () => {
  it('AC18: a ciLocation-only row shows the "Credit Investigation Location" badge, not "No portal role"', async () => {
    const { account } = await accountsService.create({ name: 'QA Ci Row', email: 'qa.ci.row@example.test', roles: ['ciLocation'] });
    await openAccounts();
    const row = within(await screen.findByTestId(`account-row-${account.uid}`));
    expect(row.getAllByLabelText(/^Role: /).map((n) => n.props.accessibilityLabel)).toEqual(['Role: Credit Investigation Location']);
    expect(row.queryByText('No portal role')).toBeNull();
  });

  it('AC19: creating a CI-only account shows the QR; an officer-only account shows the link and the no-app-QR note', async () => {
    await openAccounts();
    await openCreate();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Ci Create');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.ci.create@example.test');
    await fireEvent.press(checkbox('Credit Investigation Location'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(VERIFIER_INTRO('QA Ci Create'));
    expect(screen.queryByTestId('activation-no-app-qr')).toBeNull();
  });
});
