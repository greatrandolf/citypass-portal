import type { SegmentedOption } from '@packages/ui/SegmentedControl';

import type { ThemePreference } from '@/types/theme-preference';

/** The three display modes, in the order they are offered (Settings, quick toggle, login). */
export const THEME_MODE_OPTIONS: readonly SegmentedOption<ThemePreference>[] = [
  { value: 'system', label: 'System', description: 'Match your device setting.', icon: 'system-mode' },
  { value: 'light', label: 'Light', description: 'Light background with dark text.', icon: 'light-mode' },
  { value: 'dark', label: 'Dark', description: 'Dark background, easier on the eyes at night.', icon: 'dark-mode' },
];

export function themeModeLabel(preference: ThemePreference): string {
  return THEME_MODE_OPTIONS.find((o) => o.value === preference)?.label ?? 'System';
}
