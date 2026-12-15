/** The Vendor Management parent exposes aria-checked="mixed" on web when exactly one child is checked. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { withAllModulesOn } from '../../../../../jest/module-switch';
import { NO_VISIBLE_MODULES_HINT, RoleChecklist } from '../RoleChecklist';

// As in Checkbox.a11y.test: render Pressable as a pass-through host to see the props it receives.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => jest.requireActual('react').createElement('PressableProbe', props),
}));

describe('RoleChecklist aria-checked (web)', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    [['inspector'] as const, 'mixed'],
    [['officer'] as const, 'mixed'],
    [['inspector', 'officer'] as const, 'mixed'],
    [['ciLocation'] as const, 'mixed'],
    [['inspector', 'ciLocation', 'officer'] as const, true],
    [['ccto'] as const, false],
  ])('roles %p → parent aria-checked=%p', async (roles, expected) => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<RoleChecklist value={[...roles]} onChange={() => undefined} scope={{ tier: 'super' }} />);
    expect(screen.getByTestId('role-vendor-management')).toHaveProp('aria-checked', expected);
  });
});

describe('RoleChecklist with hidden modules (the default)', () => {
  it('renders no Street Sweepers or CCTO box, and keeps their roles in value untouched', async () => {
    const onChange = jest.fn();
    await render(<RoleChecklist value={['inspector', 'streetSweeper']} onChange={onChange} scope={{ tier: 'super' }} />);
    expect(screen.queryByTestId('role-street-sweeper')).toBeNull();
    expect(screen.queryByTestId('role-ccto')).toBeNull();
    await fireEvent.press(screen.getByTestId('role-officer'));
    expect(onChange).toHaveBeenLastCalledWith(['inspector', 'officer', 'streetSweeper']);
    await fireEvent.press(screen.getByTestId('role-inspector'));
    expect(onChange).toHaveBeenLastCalledWith(['streetSweeper']);
  });

  it('a scoped Admin with only hidden modules gets every box disabled and the "no visible modules" hint (AC-24)', async () => {
    await render(<RoleChecklist value={['streetSweeper']} onChange={() => undefined} scope={{ tier: 'admin', modules: ['streetSweeper'] }} />);
    for (const id of ['role-admin', 'role-vendor-management', 'role-inspector', 'role-officer']) {
      expect(screen.getByTestId(id)).toBeDisabled();
    }
    expect(screen.getByTestId('role-no-visible-modules-hint')).toHaveTextContent(NO_VISIBLE_MODULES_HINT);
    expect(NO_VISIBLE_MODULES_HINT).toBe('You have no visible modules to assign.');
  });

  it('no hint for a Super Admin or an Admin with a visible module', async () => {
    const r = await render(<RoleChecklist value={[]} onChange={() => undefined} scope={{ tier: 'super' }} />);
    expect(screen.queryByTestId('role-no-visible-modules-hint')).toBeNull();
    await r.rerender(
      <RoleChecklist value={[]} onChange={() => undefined} scope={{ tier: 'admin', modules: ['streetSweeper', 'inspector'] }} />,
    );
    expect(screen.queryByTestId('role-no-visible-modules-hint')).toBeNull();
  });
});

describe('RoleChecklist aria-disabled (web, Amendment A, modules on)', () => {
  withAllModulesOn();
  afterEach(() => jest.restoreAllMocks());

  it('ticked Super Admin disables every other box with aria-disabled; out-of-scope boxes too', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const all = ['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation', 'admin', 'superAdmin'] as const;
    const r = await render(<RoleChecklist value={[...all]} onChange={() => undefined} scope={{ tier: 'super' }} />);
    for (const id of ['role-admin', 'role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer', 'role-street-sweeper', 'role-ccto']) {
      expect(screen.getByTestId(id)).toHaveProp('aria-disabled', true);
      expect(screen.getByTestId(id)).toHaveProp('aria-checked', true);
    }
    expect(screen.getByTestId('role-super-admin')).not.toHaveProp('aria-disabled', true);

    await r.rerender(<RoleChecklist value={[]} onChange={() => undefined} scope={{ tier: 'admin', modules: ['streetSweeper'] }} />);
    for (const id of ['role-admin', 'role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer', 'role-ccto']) {
      expect(screen.getByTestId(id)).toHaveProp('aria-disabled', true);
    }
    expect(screen.getByTestId('role-street-sweeper')).not.toHaveProp('aria-disabled', true);
    expect(screen.queryByTestId('role-super-admin')).toBeNull();
  });
});
