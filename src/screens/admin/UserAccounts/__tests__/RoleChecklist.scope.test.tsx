/** UA47–UA49 (Amendment A): the role checklist for Super Admin and scoped Admin viewers. Synthetic fakes only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { accountsService, authService } from '@/services';
import { ACCOUNT_ROLES } from '@/services/auth';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAccountsService, type FakeAuthService, type FakeStaff } from '../../../../../jest/fakes';
import { withAllModulesOn } from '../../../../../jest/module-switch';
import {
  ADMIN_SUPER_ONLY_HINT,
  OUT_OF_ACCESS_HINT,
  OWN_TIERS_HINT,
  SUPER_ADMIN_CAPTION,
} from '../RoleChecklist/RoleChecklist';

jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});
jest.mock('@packages/ui/QrCode', () => {
  const { View } = jest.requireActual('react-native');
  return { ...jest.requireActual('@packages/ui/QrCode'), QrCode: (p: { testID?: string }) => <View testID={p.testID} /> };
});

const fakeAuth = authService as FakeAuthService;
const fakeAccounts = accountsService as FakeAccountsService;

beforeEach(() => {
  fakeAuth.__reset();
  fakeAccounts.__reset();
});
afterEach(() => jest.restoreAllMocks());

const dialog = () => within(screen.getByTestId('account-dialog'));
const box = (name: string) => dialog().getByRole('checkbox', { name });
const OTHER_BOXES = ['Admin', 'Vendor Management', 'Inspector', 'Credit Investigation Location', 'Officer', 'Street Sweepers', 'CCTO Personnel'];

async function openCreateAs(staff: FakeStaff) {
  fakeAuth.__signInAs(staff);
  await renderRouter(appRoutes(), { initialUrl: '/accounts' });
  // The list has loaded (every viewer here has at least one in-scope account).
  expect((await screen.findAllByTestId(/^account-row-/)).length).toBeGreaterThan(0);
  await fireEvent.press(await screen.findByRole('button', { name: 'New account' }));
  expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
}

describe('hidden modules (switch off: the default, AC-18)', () => {
  const VISIBLE_IDS = ['role-super-admin', 'role-admin', 'role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer'];

  it('a Super Admin sees Administration and Vendor Management only', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    const ids = dialog()
      .getAllByRole('checkbox')
      .map((c) => c.props.testID as string);
    expect(ids).toEqual(VISIBLE_IDS);
    expect(dialog().queryByText(/Street Sweepers|CCTO Personnel/)).toBeNull();
    expect(dialog().queryByTestId('role-no-visible-modules-hint')).toBeNull();
  });

  it('ticking Super Admin locks the visible boxes; unticking restores the earlier selection', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.press(box('Inspector'));
    await fireEvent.press(box('Super Admin'));
    for (const name of ['Admin', 'Vendor Management', 'Inspector', 'Credit Investigation Location', 'Officer']) {
      expect(box(name)).toBeChecked();
      expect(box(name)).toBeDisabled();
    }
    await fireEvent.press(box('Super Admin'));
    expect(box('Inspector')).toBeChecked();
    for (const name of ['Admin', 'Officer']) expect(box(name)).not.toBeChecked();
  });

  it('a Vendor Management Admin sees no Street Sweepers or CCTO box and no hint', async () => {
    await openCreateAs(TEST_STAFF.adminVendor);
    const ids = dialog()
      .getAllByRole('checkbox')
      .map((c) => c.props.testID as string);
    expect(ids).toEqual(['role-admin', 'role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer']);
    expect(dialog().queryByTestId('role-no-visible-modules-hint')).toBeNull();
    expect(box('Inspector')).toBeEnabled();
  });
});

describe('Super Admin viewer (UA47, modules on)', () => {
  withAllModulesOn();

  it('shows Administration with Super Admin and Admin above Vendor Management', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    expect(dialog().getByText('Administration')).toBeOnTheScreen();
    const ids = dialog()
      .getAllByRole('checkbox')
      .map((c) => c.props.testID as string);
    expect(ids.slice(0, 3)).toEqual(['role-super-admin', 'role-admin', 'role-vendor-management']);
  });

  it('ticking Super Admin checks and locks every box; unticking restores the earlier selection', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.press(box('Street Sweepers'));
    await fireEvent.press(box('Super Admin'));
    for (const name of OTHER_BOXES) {
      expect(box(name)).toBeChecked();
      expect(box(name)).toBeDisabled();
    }
    expect(dialog().getByText(SUPER_ADMIN_CAPTION)).toBeOnTheScreen();

    await fireEvent.press(box('Super Admin'));
    expect(box('Super Admin')).not.toBeChecked();
    expect(box('Street Sweepers')).toBeChecked();
    for (const name of ['Admin', 'Inspector', 'Officer', 'CCTO Personnel']) expect(box(name)).not.toBeChecked();
    for (const name of ['Admin', 'Vendor Management', 'Inspector', 'Street Sweepers']) expect(box(name)).toBeEnabled();
    expect(dialog().queryByText(SUPER_ADMIN_CAPTION)).toBeNull();
  });

  it('saving with Super Admin ticked sends every role', async () => {
    const create = jest.spyOn(accountsService, 'create');
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Super Two');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.super2@example.test');
    await fireEvent.press(box('Super Admin'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(create).toHaveBeenCalledWith({ name: 'QA Super Two', email: 'qa.super2@example.test', roles: [...ACCOUNT_ROLES] });
  });

  it('the UA17 tree still works (tri-state parent, independent Street Sweepers and CCTO)', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.press(box('Officer'));
    expect(box('Vendor Management')).toBePartiallyChecked();
    await fireEvent.press(box('Vendor Management'));
    expect(box('Inspector')).toBeChecked();
    await fireEvent.press(box('CCTO Personnel'));
    expect(box('Street Sweepers')).not.toBeChecked();
  });
});

describe('scoped Admin viewers (UA48, modules on)', () => {
  withAllModulesOn();

  it('adminVendor: no Super Admin, Admin disabled, sweeper/CCTO out of access, parent ticks both children', async () => {
    await openCreateAs(TEST_STAFF.adminVendor);
    expect(dialog().queryByRole('checkbox', { name: 'Super Admin' })).toBeNull();
    expect(box('Admin')).toBeDisabled();
    expect(dialog().getByTestId('role-admin-hint')).toHaveTextContent(ADMIN_SUPER_ONLY_HINT);
    for (const [name, id] of [
      ['Street Sweepers', 'role-street-sweeper'],
      ['CCTO Personnel', 'role-ccto'],
    ] as const) {
      expect(box(name)).toBeDisabled();
      expect(box(name)).not.toBeChecked();
      expect(dialog().getByTestId(`${id}-hint`)).toHaveTextContent(OUT_OF_ACCESS_HINT);
    }
    await fireEvent.press(box('Vendor Management'));
    expect(box('Inspector')).toBeChecked();
    expect(box('Officer')).toBeChecked();
  });

  it('adminSweeper: vendor boxes and CCTO disabled, the parent does nothing, Street Sweepers toggles', async () => {
    await openCreateAs(TEST_STAFF.adminSweeper);
    for (const name of ['Vendor Management', 'Inspector', 'Credit Investigation Location', 'Officer', 'CCTO Personnel']) expect(box(name)).toBeDisabled();
    await fireEvent.press(box('Vendor Management'));
    expect(box('Inspector')).not.toBeChecked();
    expect(box('Officer')).not.toBeChecked();
    await fireEvent.press(box('Street Sweepers'));
    expect(box('Street Sweepers')).toBeChecked();
  });
});

describe('validation and own row (UA49)', () => {
  it('Admin without a module shows the error and does not call create', async () => {
    const create = jest.spyOn(accountsService, 'create');
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Admin Nomodule');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.nomodule@example.test');
    await fireEvent.press(box('Admin'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await dialog().findByText('Select at least one module for this admin')).toBeOnTheScreen();
    expect(create).not.toHaveBeenCalled();
  });

  it('a Super Admin editing its own row: tiers locked with a hint, no Deactivate, a rename saves', async () => {
    const update = jest.spyOn(accountsService, 'update');
    fakeAuth.__signInAs(TEST_STAFF.superAdmin);
    await renderRouter(appRoutes(), { initialUrl: '/accounts' });
    const row = within(await screen.findByTestId('account-row-superadmin-test-1'));
    expect(row.queryByRole('button', { name: /^Deactivate/ })).toBeNull();
    await fireEvent.press(row.getByRole('button', { name: 'Edit Test Super Admin' }));
    expect(await screen.findByTestId('account-dialog')).toBeOnTheScreen();
    expect(box('Super Admin')).toBeDisabled();
    expect(box('Admin')).toBeDisabled();
    expect(dialog().getByText(OWN_TIERS_HINT)).toBeOnTheScreen();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'Test Super Admin Renamed');
    await fireEvent.press(dialog().getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByTestId('account-dialog')).toBeNull());
    expect(update).toHaveBeenCalledWith('superadmin-test-1', { name: 'Test Super Admin Renamed', roles: [...ACCOUNT_ROLES] });
  });
});

describe('Credit Investigation Location (ci-location-role AC16, AC17)', () => {
  it('AC16: sits under Vendor Management between Inspector and Officer; ticking it saves ciLocation', async () => {
    const create = jest.spyOn(accountsService, 'create');
    await openCreateAs(TEST_STAFF.superAdmin);
    const ids = dialog()
      .getAllByRole('checkbox')
      .map((c) => c.props.testID as string);
    const vm = ids.indexOf('role-vendor-management');
    expect(ids.slice(vm, vm + 4)).toEqual(['role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer']);
    expect(box('Credit Investigation Location')).toBeEnabled();
    await fireEvent.changeText(dialog().getByLabelText('Full name'), 'QA Ci');
    await fireEvent.changeText(dialog().getByLabelText('Email'), 'qa.ci@example.test');
    await fireEvent.press(box('Credit Investigation Location'));
    expect(box('Vendor Management')).toBePartiallyChecked();
    await fireEvent.press(dialog().getByRole('button', { name: 'Create account' }));
    expect(await screen.findByTestId('activation-panel')).toBeOnTheScreen();
    expect(create).toHaveBeenCalledWith({ name: 'QA Ci', email: 'qa.ci@example.test', roles: ['ciLocation'] });
  });

  it('AC16: ticking Super Admin checks and locks it; unticking restores the earlier selection', async () => {
    await openCreateAs(TEST_STAFF.superAdmin);
    await fireEvent.press(box('Inspector'));
    await fireEvent.press(box('Super Admin'));
    expect(box('Credit Investigation Location')).toBeChecked();
    expect(box('Credit Investigation Location')).toBeDisabled();
    await fireEvent.press(box('Super Admin'));
    expect(box('Credit Investigation Location')).not.toBeChecked();
    expect(box('Credit Investigation Location')).toBeEnabled();
    expect(box('Inspector')).toBeChecked();
  });

  it('AC17: a scoped Admin without ciLocation sees it disabled with "Not in your access"', async () => {
    await openCreateAs(TEST_STAFF.adminVendor);
    expect(box('Credit Investigation Location')).toBeDisabled();
    expect(dialog().getByTestId('role-ci-location-hint')).toHaveTextContent(OUT_OF_ACCESS_HINT);
    // The parent ticks only the enabled children.
    await fireEvent.press(box('Vendor Management'));
    expect(box('Inspector')).toBeChecked();
    expect(box('Officer')).toBeChecked();
    expect(box('Credit Investigation Location')).not.toBeChecked();
  });
});
