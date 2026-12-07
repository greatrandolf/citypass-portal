import { Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';
import type { PolygonEditorProps } from './types';

export const NATIVE_EDITOR_TEXT = 'Drawing shapes is available in the web portal.';

/**
 * iOS/Android fallback: Leaflet is web-only. The vertex list (with "Add point (lat, lng)") still
 * works, so a shape can be entered without the map.
 */
export function PolygonEditor({ height }: PolygonEditorProps) {
  const theme = useTheme();
  return (
    <View
      testID="polygon-editor-fallback"
      style={[styles.region, styles.placeholder, { height, backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]}>
      <Icon name="map" size={32} color={theme.onSurfaceVariant} />
      <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>{NATIVE_EDITOR_TEXT}</Text>
    </View>
  );
}
