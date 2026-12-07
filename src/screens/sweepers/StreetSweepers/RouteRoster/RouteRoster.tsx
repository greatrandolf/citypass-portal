import { Pressable, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { SearchField } from '@packages/ui/SearchField';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { statusDotColor } from '@/utils/route-color';

import type { RouteView } from '../route-views';
import { styles } from './styles';

export const NO_ROUTES_TEXT = 'No routes in this district yet.';
export const UNASSIGNED_TEXT = 'No cleaner assigned';

export type RouteRosterProps = {
  districtName: string;
  /** Rows to show (already filtered by the query), by route number. */
  routes: readonly RouteView[];
  /** Number of routes before filtering, for "Showing N of M routes". */
  total: number;
  query: string;
  onQueryChange: (query: string) => void;
  selectedRouteId: string | null;
  onSelect: (routeId: string) => void;
};

/** The district's routes with their assigned cleaners and status text; also the map's legend. */
export function RouteRoster({ districtName, routes, total, query, onQueryChange, selectedRouteId, onSelect }: RouteRosterProps) {
  const theme = useTheme();
  const searching = query.trim().length > 0;
  const clear = () => onQueryChange('');

  return (
    <Card style={styles.card} testID="route-roster">
      <View style={styles.headerText}>
        <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
          {`${districtName} Routes`}
        </Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Select a route to see its assignments on the map</Text>
      </View>

      <SearchField
        label="Filter routes"
        placeholder="Filter by route #, label or cleaner..."
        value={query}
        onChangeText={onQueryChange}
        onClear={clear}
      />

      {searching ? (
        <Text
          accessibilityLiveRegion="polite"
          aria-live="polite"
          testID="roster-count"
          style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>
          {`Showing ${routes.length} of ${total} routes`}
        </Text>
      ) : null}

      {total === 0 ? (
        <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]} testID="no-routes">
          {NO_ROUTES_TEXT}
        </Text>
      ) : routes.length === 0 ? (
        <View style={styles.noMatch}>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{`No routes match “${query.trim()}”.`}</Text>
          <Button label="Clear search" variant="text" size="sm" icon="close" onPress={clear} />
        </View>
      ) : (
        <View style={styles.list}>
          {routes.map((v) => (
            <RouteRow key={v.route.id} view={v} selected={v.route.id === selectedRouteId} onSelect={onSelect} />
          ))}
        </View>
      )}
    </Card>
  );
}

function RouteRow({ view, selected, onSelect }: { view: RouteView; selected: boolean; onSelect: (routeId: string) => void }) {
  const theme = useTheme();
  const { route, status, statusText, cleaners } = view;
  const names = cleaners.length > 0 ? cleaners.map((c) => c.fullName).join('; ') : UNASSIGNED_TEXT;
  const checkedIn = status.kind === 'checked-in';
  return (
    <Pressable
      testID={`route-row-${route.number}`}
      accessibilityRole="button"
      accessibilityLabel={`Route ${route.number}, ${route.label}, ${names}, ${statusText}`}
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={() => onSelect(route.id)}
      style={({ pressed }) => [
        styles.row,
        selected
          ? { backgroundColor: theme.surfaceContainerHigh, borderLeftColor: theme.primary }
          : pressed
            ? { backgroundColor: theme.surfaceContainer }
            : null,
      ]}>
      <View style={styles.rowMain}>
        {/* Decorative: the status text says the same. Gray unless the shift has a verified check-in. */}
        <View
          testID={`route-dot-${route.number}`}
          style={[styles.dot, { backgroundColor: statusDotColor(status.kind, route.number) }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        />
        <Text style={[Typography.monoSm, styles.number, { color: theme.onSurfaceVariant }]}>{route.number}</Text>
        <View style={styles.text}>
          <Text style={[Typography.labelMd, { color: theme.onSurface }]}>{route.label}</Text>
          <Text style={[Typography.labelSm, { color: cleaners.length > 0 ? theme.onSurface : theme.onSurfaceVariant }]}>{names}</Text>
        </View>
      </View>
      <Text
        testID={`route-status-${route.number}`}
        style={[Typography.labelSm, styles.status, { color: checkedIn ? theme.success : selected ? theme.primary : theme.onSurfaceVariant }]}>
        {statusText}
      </Text>
    </Pressable>
  );
}
