/* Global Jest setup: RNTL matchers, in-memory service fakes, and lightweight mocks for native-only modules. */
import '@testing-library/react-native/matchers';

// Vendor QR links are off unless a test turns them on, whatever the shell or `.env` says:
// `deploy:prod` runs these tests, and must still pass once the setting is on.
delete process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN;

// The app's Firebase auth/vendor/accounts services and the clipboard are replaced by in-memory fakes
// with synthetic data (see jest/fakes/index.ts).
jest.mock('@/services/instances', () => require('./jest/fakes').createFakeInstances());

// Safe-area insets of zero.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Icons are decorative; render a plain View instead of loading the symbol font.
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: (props: object) => <View {...props} /> };
});

// In-memory secure store so session persistence works across a test.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void store.delete(key)),
    __store: store,
  };
});

// Activation links in tests use a fixed synthetic origin (the web build uses window.location.origin).
jest.mock('@/services/portal-origin', () => ({ portalOrigin: () => 'https://portal.example.test' }));

// Never reached through the fake clipboard service; mocked so a direct import stays native-free.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-print', () => ({ printAsync: jest.fn(async () => undefined), printToFileAsync: jest.fn(async () => ({ uri: 'file:///tmp/batch.pdf' })) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));

// Firebase Auth's native persistence imports AsyncStorage; Jest uses the package's in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
