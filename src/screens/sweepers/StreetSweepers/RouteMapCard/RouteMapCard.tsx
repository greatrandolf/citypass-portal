import { useState } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';
import { SegmentedControl, type SegmentedOption } from '@packages/ui/SegmentedControl';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { RouteMap, type RouteMapProps } from '../RouteMap';
import { styles } from './styles';

type MapType = 'map' | 'satellite';

/** Satellite imagery has no keyless source with clear production terms, so it stays disabled (plan D2). */
const MAP_TYPES: readonly SegmentedOption<MapType>[] = [
  { value: 'map', label: 'Map' },
  { value: 'satellite', label: 'Satellite', disabled: true, accessibilityLabel: 'Satellite, coming soon' },
];

export const STATUS_CAPTION =
  'Route colours appear only while a shift has a verified check-in. Gray routes are unassigned, off shift, or awaiting check-in.';

/** "<District> Assigned Areas": the map type toggle, the route map and the colour caption. */
export function RouteMapCard(props: RouteMapProps) {
  const theme = useTheme();
  const [mapType, setMapType] = useState<MapType>('map');
  return (
    <Card style={styles.card} testID="route-map-card">
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
            {`${props.district.name} Assigned Areas`}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            Cebu City, Philippines • Select a route on the map or in the list to see its assignments
          </Text>
        </View>
        <SegmentedControl label="Map type" options={MAP_TYPES} value={mapType} onChange={setMapType} style={styles.toggle} />
      </View>
      <RouteMap {...props} />
      <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{STATUS_CAPTION}</Text>
    </Card>
  );
}
