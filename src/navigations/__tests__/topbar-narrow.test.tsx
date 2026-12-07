import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../jest/fakes';

// The web portal build (import is web-only).
jest.mock('@/services/xls-import', () => jest.requireActual('@/services/xls-import.web'));

// Phone width: app bar + nav sheet, no sidebar.
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(320) };
});

const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };

beforeEach(async () => {
  await authService.signIn(demo.username, demo.password);
});

// BUG-1 (AC30): at 320/375 px the action row kept its one-line width (~374 px) because
// react-native-web defaults flexShrink to 0, so its own flexWrap never applied and the page
// scrolled horizontally. The row must be allowed to shrink to the line so its buttons wrap.
describe('top bar at 320 px', () => {
  it('lets the Import/Export action row shrink and wrap instead of overflowing (AC30)', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByRole('button', { name: 'Import Google XLS' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeOnTheScreen();

    const row = StyleSheet.flatten(screen.getByTestId('topbar-actions').props.style);
    expect(row.flexWrap).toBe('wrap');
    expect(row.flexShrink).toBeGreaterThanOrEqual(1);
  });

  it('keeps the account menu reachable in the app bar at 320 px (AM2)', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await screen.findByRole('button', { name: 'Import Google XLS' });
    const trigger = screen.getByTestId('appbar-account-menu');
    expect(trigger).toHaveAccessibleName('Account menu for Test Officer');
    expect(StyleSheet.flatten(trigger.props.style)).toMatchObject({ minWidth: 44, minHeight: 44 });
    expect(screen.queryByRole('button', { name: /^Display mode: / })).toBeNull();
  });
});
