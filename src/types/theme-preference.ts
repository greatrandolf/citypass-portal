/** How the portal is displayed: follow the OS, or force a palette. */
export type ThemePreference = 'system' | 'light' | 'dark';

/** The palette actually in use after applying the preference. */
export type ResolvedTheme = 'light' | 'dark';
