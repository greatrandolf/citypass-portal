// Leaflet's base styles and the map theme, loaded eagerly on web (CSS does not touch `window`).
import 'leaflet/dist/leaflet.css';
import './route-map.css';

import { useEffect, useState, type ComponentType } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { loadLeafletMap } from './load-leaflet-map';
import { styles } from './styles';
import type { RouteMapProps } from './types';

export const MAP_LOADING_TEXT = 'Loading map…';
export const MAP_ERROR_TEXT = 'The map could not be loaded. Check your connection and try again.';
/** The map region's accessible name, e.g. "District 2 route map". */
export const mapRegionLabel = (districtName: string) => `${districtName} route map`;

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; Map: ComponentType<RouteMapProps> }
  | { status: 'error' };

/**
 * Web map shell: lazy-loads Leaflet on the client (never in the entry bundle or a server render)
 * and shows loading and error states. The roster and card keep working in every state.
 */
export function RouteMap(props: RouteMapProps) {
  const theme = useTheme();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadLeafletMap().then(
      (mod) => {
        if (!cancelled) setState({ status: 'ready', Map: mod.LeafletRouteMap });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  const regionLabel = mapRegionLabel(props.district.name);
  const frame = [styles.region, { height: props.height, borderColor: theme.outlineVariant }];

  return (
    <View role="region" aria-label={regionLabel} accessibilityLabel={regionLabel} testID="route-map">
      {state.status === 'ready' ? (
        <View style={frame}>
          <state.Map {...props} />
        </View>
      ) : state.status === 'loading' ? (
        <View
          testID="route-map-loading"
          style={[frame, styles.placeholder, { backgroundColor: theme.surfaceContainerLow }]}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{MAP_LOADING_TEXT}</Text>
        </View>
      ) : (
        <View
          testID="route-map-error"
          style={[frame, styles.error, { backgroundColor: theme.surfaceContainerLow }]}>
          <Banner variant="error" message={MAP_ERROR_TEXT}>
            <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={retry} style={styles.retry} />
          </Banner>
        </View>
      )}
    </View>
  );
}
