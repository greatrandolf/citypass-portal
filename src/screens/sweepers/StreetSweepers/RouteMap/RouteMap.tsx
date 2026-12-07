import { Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';
import type { RouteMapProps } from './types';

export const NATIVE_MAP_TEXT = 'The route map is available in the web portal.';

/**
 * iOS/Android fallback: the portal is web-first and Leaflet is web-only. Accepts the same props as
 * the web map and ignores them; the roster and the selected card still work.
 */
export function RouteMap({ height }: RouteMapProps) {
  const theme = useTheme();
  return (
    <View
      testID="route-map-fallback"
      style={[
        styles.region,
        styles.placeholder,
        { height, backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant },
      ]}>
      <Icon name="map" size={32} color={theme.onSurfaceVariant} />
      <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>{NATIVE_MAP_TEXT}</Text>
    </View>
  );
}
