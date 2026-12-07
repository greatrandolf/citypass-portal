import type { ResolvedTheme, ThemePreference } from '@/types/theme-preference';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system';

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** Stored values are untrusted: anything unknown (or missing) falls back to `'system'`. */
export function parseThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : DEFAULT_THEME_PREFERENCE;
}

/**
 * Applies the preference to the OS scheme. React Native reports `null` / `'unspecified'` when the OS
 * has no preference; that resolves to light.
 */
export function resolveTheme(preference: ThemePreference, osScheme: string | null | undefined): ResolvedTheme {
  if (preference !== 'system') return preference;
  return osScheme === 'dark' ? 'dark' : 'light';
}
