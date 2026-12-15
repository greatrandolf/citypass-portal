// Leaflet's base styles, loaded with the vendor screen on web (the JS stays in the lazy chunk).
import 'leaflet/dist/leaflet.css';

import { useEffect, useState, type ComponentType } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { loadLocationMap } from './load-location-map';
import { styles } from './styles';
import type { LocationMapProps } from './types';

export const MAP_LOADING_TEXT = 'Loading map…';
export const MAP_ERROR_TEXT = 'The map could not be loaded. Check your connection and try again.';

type LoadState = { status: 'loading' } | { status: 'ready'; Map: ComponentType<LocationMapProps> } | { status: 'error' };

/** Web shell: lazy-loads the Leaflet map and shows loading and error states. */
export function LocationMap(props: LocationMapProps) {
  const theme = useTheme();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadLocationMap().then(
      (mod) => {
        if (!cancelled) setState({ status: 'ready', Map: mod.LeafletLocationMap });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const frame = [styles.region, { height: props.height, borderColor: theme.outlineVariant }];
  return (
    <View role="region" aria-label={props.label} accessibilityLabel={props.label} testID="location-map-region">
      {state.status === 'ready' ? (
        <View style={frame}>
          <state.Map {...props} />
        </View>
      ) : state.status === 'loading' ? (
        <View testID="location-map-loading" style={[frame, styles.placeholder, { backgroundColor: theme.surfaceContainerLow }]}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{MAP_LOADING_TEXT}</Text>
        </View>
      ) : (
        <View testID="location-map-error" style={[frame, styles.placeholder, { backgroundColor: theme.surfaceContainerLow }]}>
          <Banner variant="error" message={MAP_ERROR_TEXT}>
            <Button
              label="Retry"
              variant="outline"
              size="sm"
              icon="refresh"
              onPress={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            />
          </Banner>
        </View>
      )}
    </View>
  );
}
