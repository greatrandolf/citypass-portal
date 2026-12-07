/**
 * Native device preferences, backed by expo-secure-store. Device-level (not tied to the signed-in
 * officer), so it survives sign-out.
 */
import * as SecureStore from 'expo-secure-store';

import type { ThemePreference } from '@/types/theme-preference';
import { parseThemePreference } from '@/utils/theme-preference';

export const THEME_PREFERENCE_KEY = 'citypass.theme-preference';

export interface PreferencesStorage {
  /** Resolves `'system'` when nothing (or an invalid value) is stored. */
  getThemePreference(): Promise<ThemePreference>;
  setThemePreference(value: ThemePreference): Promise<void>;
}

export const preferencesStorage: PreferencesStorage = {
  async getThemePreference() {
    return parseThemePreference(await SecureStore.getItemAsync(THEME_PREFERENCE_KEY));
  },
  async setThemePreference(value) {
    await SecureStore.setItemAsync(THEME_PREFERENCE_KEY, value);
  },
};
