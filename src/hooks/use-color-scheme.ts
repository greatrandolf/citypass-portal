import { useColorScheme as useOSColorScheme } from 'react-native';

import type { ResolvedTheme } from '@/types/theme-preference';
import { resolveTheme } from '@/utils/theme-preference';

import { useThemePreferenceOverride } from './theme-preference-context';

/** The active scheme: the user's Light/Dark override, else the OS setting (live). */
export function useColorScheme(): ResolvedTheme {
  const preference = useThemePreferenceOverride();
  const os = useOSColorScheme();
  return resolveTheme(preference, os);
}
