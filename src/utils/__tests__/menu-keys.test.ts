import { menuKeyTarget } from '@/utils/menu-keys';

describe('menuKeyTarget (AM11)', () => {
  it('ArrowDown and ArrowUp move between the items and wrap', () => {
    expect(menuKeyTarget('ArrowDown', 0, 2)).toBe(1);
    expect(menuKeyTarget('ArrowDown', 1, 2)).toBe(0);
    expect(menuKeyTarget('ArrowUp', 1, 2)).toBe(0);
    expect(menuKeyTarget('ArrowUp', 0, 2)).toBe(1);
  });

  it('with no focused item, ArrowDown goes to the first and ArrowUp to the last', () => {
    expect(menuKeyTarget('ArrowDown', -1, 2)).toBe(0);
    expect(menuKeyTarget('ArrowUp', -1, 2)).toBe(1);
  });

  it('three items (account managers: User Accounts, Settings, Sign out) cycle in order (AM22)', () => {
    expect(menuKeyTarget('ArrowDown', 0, 3)).toBe(1);
    expect(menuKeyTarget('ArrowDown', 1, 3)).toBe(2);
    expect(menuKeyTarget('ArrowDown', 2, 3)).toBe(0);
    expect(menuKeyTarget('ArrowUp', 0, 3)).toBe(2);
  });

  it('Home and End go to the first and last item', () => {
    expect(menuKeyTarget('Home', 1, 3)).toBe(0);
    expect(menuKeyTarget('End', 0, 3)).toBe(2);
  });

  it('ignores other keys and empty menus', () => {
    expect(menuKeyTarget('Enter', 0, 2)).toBeNull();
    expect(menuKeyTarget('Tab', 0, 2)).toBeNull();
    expect(menuKeyTarget('ArrowDown', -1, 0)).toBeNull();
  });
});
