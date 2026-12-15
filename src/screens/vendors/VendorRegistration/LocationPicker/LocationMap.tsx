import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';
import type { LocationMapProps } from './types';

export const NATIVE_MAP_TEXT = 'The map is available in the web portal.';

/** iOS/Android fallback: Leaflet is web-only (the portal ships on the web). */
export function LocationMap({ height }: LocationMapProps) {
  const theme = useTheme();
  return (
    <View testID="location-map-fallback" style={[styles.region, styles.placeholder, { height, backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]}>
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant, textAlign: 'center' }]}>{NATIVE_MAP_TEXT}</Text>
    </View>
  );
}
