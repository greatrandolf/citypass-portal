/** The real route modules, for `renderRouter`. Lives outside `src/app/` (not a route) and `__tests__/` (not a test). */
import type { MockContextConfig } from 'expo-router/testing-library';
import { Text } from 'react-native';

export function appRoutes(): MockContextConfig {
  return {
    _layout: require('@/app/_layout'),
    index: require('@/app/index'),
    activate: require('@/app/activate'),
    v: require('@/app/v'),
    '(auth)/_layout': require('@/app/(auth)/_layout'),
    '(auth)/login': require('@/app/(auth)/login'),
    '(vendors)/_layout': require('@/app/(vendors)/_layout'),
    '(vendors)/vendors/index': require('@/app/(vendors)/vendors/index'),
    '(vendors)/vendors/[id]': require('@/app/(vendors)/vendors/[id]'),
    '(vendors)/vendors/reports/index': require('@/app/(vendors)/vendors/reports/index'),
    '(vendors)/vendors/reports/[scanId]': require('@/app/(vendors)/vendors/reports/[scanId]'),
    '(accounts)/_layout': require('@/app/(accounts)/_layout'),
    '(accounts)/accounts': require('@/app/(accounts)/accounts'),
    '(sweepers)/_layout': require('@/app/(sweepers)/_layout'),
    '(sweepers)/street-sweepers/index': require('@/app/(sweepers)/street-sweepers/index'),
    '(sweepers)/street-sweepers/cleaners': require('@/app/(sweepers)/street-sweepers/cleaners'),
    '(sweepers)/street-sweepers/areas': require('@/app/(sweepers)/street-sweepers/areas'),
    '(home)/_layout': require('@/app/(home)/_layout'),
    '(home)/home': require('@/app/(home)/home'),
    '(settings)/_layout': require('@/app/(settings)/_layout'),
    '(settings)/settings': require('@/app/(settings)/settings'),
  };
}

/**
 * The real route modules except the two vendor screens (registration and pass), which are stubbed. For the `web-router`
 * Jest project (`jest-expo/web`), where the vendor screens' reanimated code does not load. Every
 * layout (root guards, groups) and the activation route are the real ones.
 */
export function webRouterRoutes(): MockContextConfig {
  const VendorStub = () => <Text>Vendor screen (stub)</Text>;
  return {
    ...Object.fromEntries(
      Object.entries({
        _layout: () => require('@/app/_layout'),
        index: () => require('@/app/index'),
        activate: () => require('@/app/activate'),
        v: () => require('@/app/v'),
        '(auth)/_layout': () => require('@/app/(auth)/_layout'),
        '(auth)/login': () => require('@/app/(auth)/login'),
        '(vendors)/_layout': () => require('@/app/(vendors)/_layout'),
        // The Inspection Reports screens are real (no reanimated code).
        '(vendors)/vendors/reports/index': () => require('@/app/(vendors)/vendors/reports/index'),
        '(vendors)/vendors/reports/[scanId]': () => require('@/app/(vendors)/vendors/reports/[scanId]'),
        '(accounts)/_layout': () => require('@/app/(accounts)/_layout'),
        '(accounts)/accounts': () => require('@/app/(accounts)/accounts'),
        '(sweepers)/_layout': () => require('@/app/(sweepers)/_layout'),
        '(sweepers)/street-sweepers/index': () => require('@/app/(sweepers)/street-sweepers/index'),
        '(sweepers)/street-sweepers/cleaners': () => require('@/app/(sweepers)/street-sweepers/cleaners'),
        '(sweepers)/street-sweepers/areas': () => require('@/app/(sweepers)/street-sweepers/areas'),
        '(home)/_layout': () => require('@/app/(home)/_layout'),
        '(home)/home': () => require('@/app/(home)/home'),
        '(settings)/_layout': () => require('@/app/(settings)/_layout'),
        '(settings)/settings': () => require('@/app/(settings)/settings'),
      }).map(([name, load]) => [name, load()]),
    ),
    '(vendors)/vendors/index': VendorStub,
    '(vendors)/vendors/[id]': VendorStub,
  };
}
