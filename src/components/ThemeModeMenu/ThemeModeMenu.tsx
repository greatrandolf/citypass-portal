import { useRef, useState } from 'react';
import { Pressable, Text, View, type HostInstance } from 'react-native';

import { Icon } from '@packages/ui/Icon';
import { Popover } from '@packages/ui/Popover';
import { SegmentedControl } from '@packages/ui/SegmentedControl';

import { Typography } from '@/constants/theme';
import { THEME_MODE_OPTIONS, themeModeLabel } from '@/constants/theme-modes';
import { useTheme } from '@/hooks/use-theme';
import { useThemePreference } from '@/hooks/use-theme-preference';
import type { ThemePreference } from '@/types/theme-preference';

import { MENU_WIDTH, styles } from './styles';

export type ThemeModeMenuProps = { testID?: string };

/**
 * Icon-only quick toggle for the display mode (login screen). Opens a small menu with the same
 * System / Light / Dark radio group as Settings. The accessible name includes the current mode.
 */
export function ThemeModeMenu({ testID }: ThemeModeMenuProps) {
  const theme = useTheme();
  const { preference, setPreference } = useThemePreference();
  const trigger = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const current = THEME_MODE_OPTIONS.find((o) => o.value === preference) ?? THEME_MODE_OPTIONS[0];

  const close = () => setOpen(false);
  const choose = (next: ThemePreference) => {
    setPreference(next);
    close();
  };

  return (
    <>
      <Pressable
        ref={trigger}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`Display mode: ${themeModeLabel(preference)}`}
        accessibilityHint="Choose System, Light or Dark"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
        <Icon name={current.icon ?? 'system-mode'} size={22} color={theme.onSurfaceVariant} />
      </Pressable>
      <Popover
        visible={open}
        onRequestClose={close}
        anchorRef={trigger}
        width={MENU_WIDTH}
        role="dialog"
        accessibilityLabel="Display mode"
        testID="theme-mode-menu"
        panelStyle={styles.panel}>
        <View style={styles.header}>
          <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Display mode</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close display mode menu"
            onPress={close}
            style={({ pressed }) => [styles.close, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
            <Icon name="close" size={20} color={theme.onSurfaceVariant} />
          </Pressable>
        </View>
        <SegmentedControl
          label="Display mode"
          layout="list"
          options={THEME_MODE_OPTIONS.map(({ description: _omit, ...rest }) => rest)}
          value={preference}
          onChange={choose}
        />
      </Popover>
    </>
  );
}
