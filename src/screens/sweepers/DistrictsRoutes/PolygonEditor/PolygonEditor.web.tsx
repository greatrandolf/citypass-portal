// Leaflet's base styles and the map theme (shared with the route map), loaded eagerly on web.
import 'leaflet/dist/leaflet.css';
import '../../StreetSweepers/RouteMap/route-map.css';

import { useEffect, useState, type ComponentType } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { loadPolygonEditor } from './load-polygon-editor';
import { styles } from './styles';
import type { PolygonEditorProps } from './types';

export const EDITOR_LOADING_TEXT = 'Loading map…';
export const EDITOR_ERROR_TEXT = 'The map could not be loaded. Check your connection and try again.';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; Editor: ComponentType<PolygonEditorProps> }
  | { status: 'error' };

/** Web shell: lazy-loads the Leaflet editor on the client and shows loading and error states. */
export function PolygonEditor(props: PolygonEditorProps) {
  const theme = useTheme();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadPolygonEditor().then(
      (mod) => {
        if (!cancelled) setState({ status: 'ready', Editor: mod.LeafletPolygonEditor });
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

  const frame = [styles.region, { height: props.height, borderColor: theme.outlineVariant }];

  return (
    <View role="region" aria-label={props.label} accessibilityLabel={props.label} testID="polygon-editor">
      {state.status === 'ready' ? (
        <View style={frame}>
          <state.Editor {...props} />
        </View>
      ) : state.status === 'loading' ? (
        <View testID="polygon-editor-loading" style={[frame, styles.placeholder, { backgroundColor: theme.surfaceContainerLow }]}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{EDITOR_LOADING_TEXT}</Text>
        </View>
      ) : (
        <View testID="polygon-editor-error" style={[frame, styles.error, { backgroundColor: theme.surfaceContainerLow }]}>
          <Banner variant="error" message={EDITOR_ERROR_TEXT}>
            <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={retry} style={styles.retry} />
          </Banner>
        </View>
      )}
    </View>
  );
}
