/**
 * Web device preferences, backed by window.localStorage. Guarded for server rendering, where
 * `window` does not exist; callers read it only after hydration (from an effect).
 */
import type { PreferencesStorage } from './preferences-storage';

import { parseThemePreference } from '@/utils/theme-preference';

export type { PreferencesStorage } from './preferences-storage';

export const THEME_PREFERENCE_KEY = 'citypass.theme-preference';

function getStore(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    // Access can throw when storage is disabled (e.g. some private modes).
    return null;
  }
}

export const preferencesStorage: PreferencesStorage = {
  async getThemePreference() {
    return parseThemePreference(getStore()?.getItem(THEME_PREFERENCE_KEY));
  },
  async setThemePreference(value) {
    getStore()?.setItem(THEME_PREFERENCE_KEY, value);
  },
};
