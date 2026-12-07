import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemePreferenceProvider, useThemePreference } from '@/hooks/use-theme-preference';
import { THEME_PREFERENCE_KEY, type PreferencesStorage } from '@/services';
import type { ThemePreference } from '@/types/theme-preference';

import { setOsColorScheme } from '../../../jest/os-color-scheme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual('../../../jest/os-color-scheme').colorSchemeModule,
);

type MemoryStorage = PreferencesStorage & { saved: ThemePreference | null };

function memoryStorage(initial: ThemePreference | null = null): MemoryStorage {
  const s: MemoryStorage = {
    saved: initial,
    getThemePreference: jest.fn(async (): Promise<ThemePreference> => s.saved ?? 'system'),
    setThemePreference: jest.fn(async (v: ThemePreference) => {
      s.saved = v;
    }),
  };
  return s;
}

function Probe({ next }: { next?: ThemePreference }) {
  const { preference, resolved, loaded, saveError, setPreference } = useThemePreference();
  const theme = useTheme();
  return (
    <>
      <Text testID="state">{`${preference}|${resolved}|${loaded ? 'loaded' : 'loading'}|${saveError ? 'error' : 'ok'}`}</Text>
      <Text testID="bg" style={{ backgroundColor: theme.background }}>
        bg
      </Text>
      {next ? <Pressable accessibilityRole="button" accessibilityLabel="set" onPress={() => setPreference(next)} /> : null}
    </>
  );
}

beforeEach(() => setOsColorScheme('light'));
afterEach(() => jest.restoreAllMocks());

describe('useThemePreference', () => {
  it('defaults to system and follows the OS setting live', async () => {
    const storage = memoryStorage();
    await render(
      <ThemePreferenceProvider storage={storage}>
        <Probe />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('system|light|loaded|ok'));
    await act(async () => setOsColorScheme('dark'));
    expect(screen.getByTestId('state')).toHaveTextContent('system|dark|loaded|ok');
    expect(screen.getByTestId('bg')).toHaveStyle({ backgroundColor: Colors.dark.background });
  });

  it('loads a stored preference', async () => {
    await render(
      <ThemePreferenceProvider storage={memoryStorage('dark')}>
        <Probe />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('dark|dark|loaded|ok'));
  });

  it('an override ignores the OS setting', async () => {
    setOsColorScheme('dark');
    await render(
      <ThemePreferenceProvider storage={memoryStorage('light')}>
        <Probe />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('light|light|loaded|ok'));
    expect(screen.getByTestId('bg')).toHaveStyle({ backgroundColor: Colors.light.background });
  });

  it('setPreference applies immediately and persists', async () => {
    const storage = memoryStorage();
    await render(
      <ThemePreferenceProvider storage={storage}>
        <Probe next="dark" />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent(/loaded/));
    await fireEvent.press(screen.getByRole('button', { name: 'set' }));
    expect(screen.getByTestId('state')).toHaveTextContent('dark|dark|loaded|ok');
    expect(storage.setThemePreference).toHaveBeenCalledWith('dark');
    expect(storage.saved).toBe('dark');
  });

  it('an invalid value in the real device storage resolves to system', async () => {
    const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
    store.set(THEME_PREFERENCE_KEY, 'neon');
    await render(
      <ThemePreferenceProvider>
        <Probe next="dark" />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('system|light|loaded|ok'));
    await fireEvent.press(screen.getByRole('button', { name: 'set' }));
    await waitFor(() => expect(store.get(THEME_PREFERENCE_KEY)).toBe('dark'));
    store.delete(THEME_PREFERENCE_KEY);
  });

  it('a read error falls back to system and is logged (invalid values: see preferences-storage tests)', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failing: PreferencesStorage = {
      getThemePreference: jest.fn(async () => {
        throw new Error('locked');
      }),
      setThemePreference: jest.fn(async () => undefined),
    };
    await render(
      <ThemePreferenceProvider storage={failing}>
        <Probe />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('system|light|loaded|ok'));
    expect(warn).toHaveBeenCalled();
  });

  it('logs and flags a failed save, but keeps the new mode', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage: PreferencesStorage = {
      getThemePreference: jest.fn(async () => 'system' as const),
      setThemePreference: jest.fn(async () => {
        throw new Error('quota');
      }),
    };
    await render(
      <ThemePreferenceProvider storage={storage}>
        <Probe next="dark" />
      </ThemePreferenceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent(/loaded/));
    await fireEvent.press(screen.getByRole('button', { name: 'set' }));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('dark|dark|loaded|error'));
    expect(warn).toHaveBeenCalledWith('Could not save the display preference.', expect.any(Error));
  });

  it('a choice made before the stored value loads wins', async () => {
    let resolveLoad: (v: ThemePreference) => void = () => undefined;
    const storage: PreferencesStorage = {
      getThemePreference: jest.fn(() => new Promise<ThemePreference>((r) => (resolveLoad = r))),
      setThemePreference: jest.fn(async () => undefined),
    };
    await render(
      <ThemePreferenceProvider storage={storage}>
        <Probe next="light" />
      </ThemePreferenceProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'set' }));
    await act(async () => resolveLoad('dark'));
    expect(screen.getByTestId('state')).toHaveTextContent('light|light|loaded|ok');
  });

  it('outside the provider reports system and does not throw', async () => {
    await render(<Probe />);
    expect(screen.getByTestId('state')).toHaveTextContent('system|light|loaded|ok');
  });
});
