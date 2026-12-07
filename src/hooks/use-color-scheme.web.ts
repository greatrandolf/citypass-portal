import { useSyncExternalStore } from 'react';
import { useColorScheme as useOSColorScheme } from 'react-native';

import type { ResolvedTheme } from '@/types/theme-preference';
import { resolveTheme } from '@/utils/theme-preference';

import { useThemePreferenceOverride } from './theme-preference-context';

const noopSubscribe = () => () => {};

/**
 * To support static rendering, this value needs to be re-calculated on the client side for web.
 * The server snapshot (and hydration pass) reports "not hydrated", so both render 'light'. After
 * hydration the user's Light/Dark override applies, else the OS setting (live).
 */
export function useColorScheme(): ResolvedTheme {
  const hasHydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const preference = useThemePreferenceOverride();
  const os = useOSColorScheme();
  return hasHydrated ? resolveTheme(preference, os) : 'light';
}
