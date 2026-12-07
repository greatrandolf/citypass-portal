/** UA50 (Amendment A): the account list follows the viewer's scope; badges and scope errors. Synthetic fakes only. */
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { AccountsError, accountsService, authService, OUT_OF_SCOPE_MESSAGE } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_ACCOUNTS, TEST_STAFF, type FakeAccountsService, type FakeAuthService, type FakeStaff } from '../../../../../jest/fakes';
import { NO_MODULES_TO_ASSIGN_TEXT } from '../UserAccountsScreen';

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

async function listedAs(staff: FakeStaff): Promise<string[]> {
  fakeAuth.__signInAs(staff);
  await renderRouter(appRoutes(), { initialUrl: '/accounts' });
  const rows = await screen.findAllByTestId(/^account-row-/);
  return rows.map((r) => String(r.props.testID).replace('account-row-', '')).sort();
}

describe('list scope (UA50)', () => {
  it('adminVendor sees only inspector/officer-only accounts (not itself, admins, sweepers, CCTO, mixed or legacy)', async () => {
    // pending-test-1 [inspector], offinsp-test-1 [officer, inspector], officer-acct-test-1 [officer].
    expect(await listedAs(TEST_STAFF.adminVendor)).toEqual(['officer-acct-test-1', 'offinsp-test-1', 'pending-test-1']);
  });

  it('adminSweeper sees only street-sweeper-only accounts', async () => {
    expect(await listedAs(TEST_STAFF.adminSweeper)).toEqual(['sweeper-test-1']);
  });

  it('a Super Admin sees every account, legacy ones included', async () => {
    expect(await listedAs(TEST_STAFF.superAdmin)).toEqual(TEST_ACCOUNTS.map((a) => a.uid).sort());
  });
});

describe('badges (UA50)', () => {
  it('a Super Admin row has one "Super Admin" badge; an Admin row shows Admin plus its modules', async () => {
    await listedAs(TEST_STAFF.superAdmin);
    const sup = within(screen.getByTestId('account-row-superadmin-test-1'));
    expect(sup.getAllByLabelText(/^Role: /).map((b) => b.props.accessibilityLabel)).toEqual(['Role: Super Admin']);
    const adm = within(screen.getByTestId('account-row-admin-vendor-test-1'));
    expect(adm.getAllByLabelText(/^Role: /).map((b) => b.props.accessibilityLabel)).toEqual([
      'Role: Officer',
      'Role: Inspector',
      'Role: Admin',
    ]);
  });
});

describe('scope errors and empty scope (UA50)', () => {
  it('a server out-of-scope error on save shows in the dialog banner and keeps the values', async () => {
    await listedAs(TEST_STAFF.adminVendor);
    await fireEvent.press(screen.getByRole('button', { name: 'New account' }));
    const dialog = within(await screen.findByTestId('account-dialog'));
    await fireEvent.changeText(dialog.getByLabelText('Full name'), 'QA Scope Denied');
    await fireEvent.changeText(dialog.getByLabelText('Email'), 'qa.denied@example.test');
    await fireEvent.press(dialog.getByRole('checkbox', { name: 'Inspector' }));
    fakeAccounts.__failNext(new AccountsError('not-allowed', OUT_OF_SCOPE_MESSAGE));
    await fireEvent.press(dialog.getByRole('button', { name: 'Create account' }));
    expect(await dialog.findByTestId('account-form-error')).toHaveTextContent("You can't manage this account.");
    expect(dialog.getByLabelText('Full name')).toHaveDisplayValue('QA Scope Denied');
    expect(dialog.getByLabelText('Email')).toHaveDisplayValue('qa.denied@example.test');
    expect(dialog.getByRole('checkbox', { name: 'Inspector' })).toBeChecked();
  });

  it('an Admin without modules has New account disabled with a hint', async () => {
    fakeAuth.__signInAs(TEST_STAFF.admin);
    await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    expect(await screen.findByText('No accounts yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'New account' })).toBeDisabled();
    expect(screen.getByTestId('new-account-hint')).toHaveTextContent(NO_MODULES_TO_ASSIGN_TEXT);
  });
});
