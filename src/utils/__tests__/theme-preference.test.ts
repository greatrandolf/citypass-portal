import { isThemePreference, parseThemePreference, resolveTheme } from '@/utils/theme-preference';

describe('theme preference helpers', () => {
  it.each(['system', 'light', 'dark'])('accepts %s', (v) => {
    expect(isThemePreference(v)).toBe(true);
    expect(parseThemePreference(v)).toBe(v);
  });

  it.each([null, undefined, '', 'Dark', 'auto', 1, {}])('parses %p as system', (v) => {
    expect(parseThemePreference(v)).toBe('system');
  });

  it('resolves overrides regardless of the OS', () => {
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
  });

  it('resolves system from the OS, defaulting to light', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', null)).toBe('light');
    expect(resolveTheme('system', 'unspecified')).toBe('light');
  });
});
