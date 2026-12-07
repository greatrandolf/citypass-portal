import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Colors } from '@/constants/theme';
import { ThemePreferenceProvider } from '@/hooks/use-theme-preference';
import type { PreferencesStorage } from '@/services';
import type { ThemePreference } from '@/types/theme-preference';

import { setOsColorScheme } from '../../../../../jest/os-color-scheme';
import { SettingsScreen } from '..';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual('../../../../../jest/os-color-scheme').colorSchemeModule,
);

function storageWith(initial: ThemePreference, overrides: Partial<PreferencesStorage> = {}): PreferencesStorage {
  let saved = initial;
  return {
    getThemePreference: jest.fn(async () => saved),
    setThemePreference: jest.fn(async (v: ThemePreference) => {
      saved = v;
    }),
    ...overrides,
  };
}

async function renderSettings(storage: PreferencesStorage) {
  await render(
    <ThemePreferenceProvider storage={storage}>
      <SettingsScreen />
    </ThemePreferenceProvider>,
  );
}

beforeEach(() => setOsColorScheme('light'));
afterEach(() => jest.restoreAllMocks());

describe('SettingsScreen', () => {
  it('shows Appearance with System, Light and Dark as a radio group, one selected (TS1)', async () => {
    await renderSettings(storageWith('system'));
    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Appearance' })).toBeOnTheScreen();
    const group = await screen.findByLabelText('Display mode');
    expect(group).toHaveProp('role', 'radiogroup');
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['System', 'Light', 'Dark']);
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'System' })).toHaveProp('accessibilityState', expect.objectContaining({ checked: true }));
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
    expect(screen.getByText('Match your device setting.')).toBeOnTheScreen();
  });

  it('shows a loader until the stored preference is read', async () => {
    let resolve: (v: ThemePreference) => void = () => undefined;
    await renderSettings(storageWith('system', { getThemePreference: () => new Promise((r) => (resolve = r)) }));
    expect(screen.getByRole('progressbar', { name: 'Loading display preference' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Display mode')).toBeNull();
    await act(async () => resolve('dark'));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });

  it('choosing Dark re-themes immediately and persists; the preview follows (TS2)', async () => {
    const storage = storageWith('light');
    await renderSettings(storage);
    expect(await screen.findByRole('radio', { name: 'Light' })).toBeChecked();
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.light.surfaceContainerLowest });
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Light' })).not.toBeChecked();
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.dark.surfaceContainerLowest });
    expect(screen.getByTestId('theme-preview')).toHaveStyle({ backgroundColor: Colors.dark.surface });
    expect(screen.getByTestId('theme-status')).toHaveTextContent('Always Dark, whatever your device uses.');
    expect(storage.setThemePreference).toHaveBeenCalledWith('dark');
  });

  it('System follows the OS setting as it changes (TS2)', async () => {
    await renderSettings(storageWith('system'));
    expect(await screen.findByTestId('theme-status')).toHaveTextContent('Following your device: currently Light.');
    await act(async () => setOsColorScheme('dark'));
    expect(screen.getByTestId('theme-status')).toHaveTextContent('Following your device: currently Dark.');
    expect(screen.getByTestId('appearance-card')).toHaveStyle({ backgroundColor: Colors.dark.surfaceContainerLowest });
  });

  it('shows an error banner when the choice cannot be saved', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderSettings(
      storageWith('system', {
        setThemePreference: async () => {
          throw new Error('quota');
        },
      }),
    );
    await fireEvent.press(await screen.findByRole('radio', { name: 'Light' }));
    expect(await screen.findByTestId('theme-save-error')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
  });

  it('keeps the light preview in light mode', async () => {
    await renderSettings(storageWith('light'));
    await waitFor(() => expect(screen.getByTestId('theme-preview')).toHaveStyle({ backgroundColor: Colors.light.surface }));
  });
});
