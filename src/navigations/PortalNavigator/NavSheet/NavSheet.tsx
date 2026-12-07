import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@packages/ui/BrandMark';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { SidebarNav } from '../SidebarNav';
import { styles } from './styles';

export type NavSheetProps = { visible: boolean; onClose: () => void };

/** Modal navigation for narrow screens: the same nav as the sidebar (the account menu is in the app bar). */
export function NavSheet({ visible, onClose }: NavSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: theme.scrim }]}>
        <View
          accessibilityViewIsModal
          aria-modal
          accessibilityLabel="Navigation menu"
          style={[
            styles.panel,
            {
              backgroundColor: theme.surfaceContainerLow,
              borderRightColor: theme.outlineVariant,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
            },
          ]}>
          <View style={[styles.header, { borderBottomColor: theme.outlineVariant }]}>
            <View style={styles.headerBrand}>
              <BrandMark size={36} />
              <View>
                <Text style={[Typography.titleMdDisplay, { color: theme.primary }]}>CityPass Cebu</Text>
                <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>Cebu City Hall Portal</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close navigation menu"
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
              <Icon name="close" size={24} color={theme.onSurface} />
            </Pressable>
          </View>
          <ScrollView style={styles.scroll}>
            <SidebarNav onNavigate={onClose} showBrand={false} />
          </ScrollView>
        </View>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityElementsHidden
          importantForAccessibility="no"
          accessibilityLabel="Close navigation menu backdrop"
        />
      </View>
    </Modal>
  );
}
