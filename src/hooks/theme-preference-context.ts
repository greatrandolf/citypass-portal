import { createContext, use } from 'react';

import type { ThemePreference } from '@/types/theme-preference';

export type ThemePreferenceState = {
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
  /** False until the stored value has been read (always false during SSR and hydration). */
  loaded: boolean;
  /** Set when the last change could not be saved on this device; the change still applies. */
  saveError: boolean;
};

/**
 * Kept separate from `use-theme-preference` so `use-color-scheme` can read the override without
 * importing the provider (which itself reads the color scheme).
 */
export const ThemePreferenceContext = createContext<ThemePreferenceState | null>(null);

/** The stored preference, or `'system'` outside the provider (isolated component tests). */
export function useThemePreferenceOverride(): ThemePreference {
  return use(ThemePreferenceContext)?.preference ?? 'system';
}
