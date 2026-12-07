import * as SecureStore from 'expo-secure-store';

import { THEME_PREFERENCE_KEY, preferencesStorage as nativeStorage } from '@/services/preferences-storage';
import { preferencesStorage as webStorage } from '@/services/preferences-storage.web';

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

describe('native preferences storage (expo-secure-store)', () => {
  beforeEach(() => store.clear());

  it('defaults to system when nothing is stored', async () => {
    expect(await nativeStorage.getThemePreference()).toBe('system');
  });

  it('stores and reads the theme preference under its own key', async () => {
    await nativeStorage.setThemePreference('dark');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(THEME_PREFERENCE_KEY, 'dark');
    expect(THEME_PREFERENCE_KEY).toBe('citypass.theme-preference');
    expect(await nativeStorage.getThemePreference()).toBe('dark');
  });

  it('treats an invalid stored value as system', async () => {
    store.set(THEME_PREFERENCE_KEY, 'sepia');
    expect(await nativeStorage.getThemePreference()).toBe('system');
  });
});

describe('web preferences storage (localStorage)', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  });

  function withLocalStorage(initial: Record<string, string> = {}) {
    const data = new Map<string, string>(Object.entries(initial));
    const localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    Object.defineProperty(globalThis, 'window', { value: { localStorage }, configurable: true, writable: true });
    return data;
  }

  it('stores and reads from window.localStorage', async () => {
    const data = withLocalStorage();
    expect(await webStorage.getThemePreference()).toBe('system');
    await webStorage.setThemePreference('light');
    expect(data.get(THEME_PREFERENCE_KEY)).toBe('light');
    expect(await webStorage.getThemePreference()).toBe('light');
  });

  it('treats an invalid stored value as system', async () => {
    withLocalStorage({ [THEME_PREFERENCE_KEY]: '"dark"' });
    expect(await webStorage.getThemePreference()).toBe('system');
  });

  it('is a safe no-op without window (server render)', async () => {
    Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
    await expect(webStorage.setThemePreference('dark')).resolves.toBeUndefined();
    await expect(webStorage.getThemePreference()).resolves.toBe('system');
  });

  it('is a safe no-op when localStorage access throws', async () => {
    Object.defineProperty(globalThis, 'window', {
      value: Object.defineProperty({}, 'localStorage', {
        get() {
          throw new Error('SecurityError');
        },
      }),
      configurable: true,
      writable: true,
    });
    await expect(webStorage.setThemePreference('dark')).resolves.toBeUndefined();
    await expect(webStorage.getThemePreference()).resolves.toBe('system');
  });
});
