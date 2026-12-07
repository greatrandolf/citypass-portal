import { Pressable, Text, View } from 'react-native';

import { BrandMark } from '@packages/ui/BrandMark';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AccountMenu } from '../AccountMenu';
import { styles } from './styles';

/** Top app bar for widths below the sidebar breakpoint. */
export function AppBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLow, borderBottomColor: theme.outlineVariant }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open navigation menu"
        onPress={onOpenMenu}
        style={({ pressed }) => [styles.menuButton, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
        <Icon name="menu" size={24} color={theme.onSurface} />
      </Pressable>
      <BrandMark size={32} />
      <View style={styles.brandText}>
        <Text accessibilityRole="header" style={[Typography.titleMdDisplay, { color: theme.primary }]} numberOfLines={1}>
          CityPass Cebu
        </Text>
        <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]} numberOfLines={1}>
          Cebu City Hall Portal
        </Text>
      </View>
      <AccountMenu variant="compact" testID="appbar-account-menu" />
    </View>
  );
}
