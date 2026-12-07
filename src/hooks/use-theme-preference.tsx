import { use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { preferencesStorage as defaultStorage, type PreferencesStorage } from '@/services';
import type { ResolvedTheme, ThemePreference } from '@/types/theme-preference';
import { DEFAULT_THEME_PREFERENCE } from '@/utils/theme-preference';

import { ThemePreferenceContext, type ThemePreferenceState } from './theme-preference-context';

export type ThemePreferenceProviderProps = {
  children: ReactNode;
  /** Injected in tests; defaults to the platform storage from `@/services`. */
  storage?: PreferencesStorage;
};

/**
 * Device-level display preference (System / Light / Dark). Loads once after mount, so the server
 * render and the hydration pass use the default. Mounted above auth, so it survives sign-out.
 */
export function ThemePreferenceProvider({ children, storage = defaultStorage }: ThemePreferenceProviderProps) {
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_THEME_PREFERENCE);
  const [loaded, setLoaded] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // A choice made before the stored value arrives wins over the stored value.
  const changedRef = useRef(false);

  useEffect(() => {
    let active = true;
    storage
      .getThemePreference()
      .catch((error: unknown) => {
        console.warn('Could not read the display preference; using System.', error);
        return DEFAULT_THEME_PREFERENCE;
      })
      .then((stored) => {
        if (!active) return;
        if (!changedRef.current) setPreferenceState(stored);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [storage]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      changedRef.current = true;
      setPreferenceState(next);
      storage.setThemePreference(next).then(
        () => setSaveError(false),
        (error: unknown) => {
          console.warn('Could not save the display preference.', error);
          setSaveError(true);
        },
      );
    },
    [storage],
  );

  const value = useMemo<ThemePreferenceState>(
    () => ({ preference, setPreference, loaded, saveError }),
    [preference, setPreference, loaded, saveError],
  );
  return <ThemePreferenceContext value={value}>{children}</ThemePreferenceContext>;
}

export type UseThemePreference = ThemePreferenceState & { resolved: ResolvedTheme };

const warnOutsideProvider = () => {
  if (process.env.NODE_ENV !== 'production') {
    console.warn('setPreference was called outside <ThemePreferenceProvider>; the change is ignored.');
  }
};

const FALLBACK: ThemePreferenceState = {
  preference: DEFAULT_THEME_PREFERENCE,
  setPreference: warnOutsideProvider,
  loaded: true,
  saveError: false,
};

/**
 * `{ preference, setPreference, resolved }`. Outside the provider (isolated component tests) it
 * reports System and ignores changes instead of throwing.
 */
export function useThemePreference(): UseThemePreference {
  const state = use(ThemePreferenceContext) ?? FALLBACK;
  const resolved = useColorScheme();
  return useMemo(() => ({ ...state, resolved }), [state, resolved]);
}
