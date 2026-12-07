/** The Vendor Management parent exposes aria-checked="mixed" on web when exactly one child is checked. */
import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { RoleChecklist } from '../RoleChecklist';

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
    [['inspector', 'officer'] as const, true],
    [['ccto'] as const, false],
  ])('roles %p → parent aria-checked=%p', async (roles, expected) => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<RoleChecklist value={[...roles]} onChange={() => undefined} scope={{ tier: 'super' }} />);
    expect(screen.getByTestId('role-vendor-management')).toHaveProp('aria-checked', expected);
  });
});

describe('RoleChecklist aria-disabled (web, Amendment A)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('ticked Super Admin disables every other box with aria-disabled; out-of-scope boxes too', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const all = ['officer', 'inspector', 'streetSweeper', 'ccto', 'admin', 'superAdmin'] as const;
    const r = await render(<RoleChecklist value={[...all]} onChange={() => undefined} scope={{ tier: 'super' }} />);
    for (const id of ['role-admin', 'role-vendor-management', 'role-inspector', 'role-officer', 'role-street-sweeper', 'role-ccto']) {
      expect(screen.getByTestId(id)).toHaveProp('aria-disabled', true);
      expect(screen.getByTestId(id)).toHaveProp('aria-checked', true);
    }
    expect(screen.getByTestId('role-super-admin')).not.toHaveProp('aria-disabled', true);

    await r.rerender(<RoleChecklist value={[]} onChange={() => undefined} scope={{ tier: 'admin', modules: ['streetSweeper'] }} />);
    for (const id of ['role-admin', 'role-vendor-management', 'role-inspector', 'role-officer', 'role-ccto']) {
      expect(screen.getByTestId(id)).toHaveProp('aria-disabled', true);
    }
    expect(screen.getByTestId('role-street-sweeper')).not.toHaveProp('aria-disabled', true);
    expect(screen.queryByTestId('role-super-admin')).toBeNull();
  });
});
