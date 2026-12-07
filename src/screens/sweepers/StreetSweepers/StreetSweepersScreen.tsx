import { Link, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { SelectField } from '@packages/ui/SelectField';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useActiveAssignmentsQuery, useCleanersQuery, useDistrictsQuery, useRoutesQuery } from '@/hooks/use-sweepers';
import { useTheme, useThemeName } from '@/hooks/use-theme';
import type { District } from '@/services/sweepers';
import { filterRoutes } from '@/utils/sweeper-search';
import { manilaToday } from '@/utils/sweeper-schedule';

import { mapHeight } from './RouteMap/map-style';
import { RouteMapCard } from './RouteMapCard';
import { RouteRoster } from './RouteRoster';
import { buildRouteViews, cleanersByRoute, districtSummary, pickDistrict } from './route-views';
import { SelectedRouteCard } from './SelectedRouteCard';
import { styles } from './styles';

export const pageTitle = (districtName: string) => `${districtName} Cleaners — Route Assignment`;
export const FALLBACK_TITLE = 'Cleaners — Route Assignment';
export const PAGE_SUBTITLE = 'Route assignments and live check-in status for the district’s street sweepers.';
export const NO_DISTRICTS_TEXT = 'No districts yet.';
export const ADD_DISTRICT_LINK = 'Add one in Districts & Routes';
export const LOAD_ERROR_TEXT = 'The route assignments could not be loaded.';
export const STALE_TEXT = 'Statuses could not be refreshed. Showing the last loaded data.';
export const REFRESH_NOTE = 'Check-ins from the field appear within a minute. Statuses use Philippine time.';
export const LOADING_LABEL = 'Loading route assignments';
/** Statuses are recomputed on this tick (a shift ending turns its route gray without a refetch). */
export const STATUS_TICK_MS = 30_000;

/**
 * The district's route map and assignments: district choice (`?district=`), the route roster (also
 * the legend), the map and the selected route's card. Route colours show only for a verified
 * check-in in the current shift (plan D3); statuses recompute every 30 s and routes refetch every 60 s.
 */
export function StreetSweepersScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol, isTwoColumn } = useBreakpoint();
  const params = useLocalSearchParams<{ district?: string }>();
  const districts = useDistrictsQuery();
  const district = useMemo(() => pickDistrict(districts.data ?? [], params.district), [districts.data, params.district]);
  const sortedDistricts = useMemo(() => [...(districts.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [districts.data]);
  const byId = useMemo(() => new Map(sortedDistricts.map((d) => [d.id, d])), [sortedDistricts]);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title={district ? `${district.name} Route Map` : 'Route Map'} />
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={[isFormTwoCol ? Typography.headlineLg : Typography.headlineMd, { color: theme.onSurface }]}>
              {district ? pageTitle(district.name) : FALLBACK_TITLE}
            </Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{PAGE_SUBTITLE}</Text>
          </View>
          {district && sortedDistricts.length > 0 ? (
            <SelectField
              label="District"
              value={district.id}
              options={sortedDistricts.map((d) => d.id)}
              optionLabel={(id) => byId.get(id)?.name ?? id}
              onChange={(id) => router.setParams({ district: id })}
              style={styles.districtSelect}
              testID="district-select"
            />
          ) : null}
        </View>

        {districts.isError ? (
          <ErrorBanner retrying={districts.isFetching} onRetry={() => void districts.refetch()} />
        ) : districts.isPending ? (
          <LoadingState isTwoColumn={isTwoColumn} />
        ) : !district ? (
          <Card style={styles.emptyCard} testID="no-districts">
            <Text style={[Typography.bodyLg, { color: theme.onSurface }]}>{NO_DISTRICTS_TEXT}</Text>
            <Link href="/street-sweepers/areas" style={[Typography.labelLg, styles.link, { color: theme.primary }]}>
              {ADD_DISTRICT_LINK}
            </Link>
          </Card>
        ) : (
          // Keyed by district: switching districts starts a fresh selection, search and map view.
          <DistrictWorkspace key={district.id} district={district} isTwoColumn={isTwoColumn} />
        )}
      </View>
    </ScrollView>
  );
}

function ErrorBanner({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  return (
    <Banner variant="error" message={LOAD_ERROR_TEXT} testID="sweepers-error">
      <Button
        label="Retry"
        variant="outline"
        size="sm"
        icon="refresh"
        loading={retrying}
        loadingLabel="Retrying…"
        onPress={onRetry}
        style={styles.retry}
      />
    </Banner>
  );
}

function LoadingState({ isTwoColumn }: { isTwoColumn: boolean }) {
  const theme = useTheme();
  const { width } = useBreakpoint();
  return (
    <View
      style={isTwoColumn ? styles.grid : styles.stack}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={LOADING_LABEL}
      aria-busy
      testID="sweepers-loading">
      <Card style={[styles.placeholder, isTwoColumn && styles.left]}>
        <ActivityIndicator color={theme.primary} />
      </Card>
      <Card style={[styles.placeholder, { height: mapHeight(width) }, isTwoColumn && styles.right]}>
        <ActivityIndicator color={theme.primary} />
      </Card>
    </View>
  );
}

function DistrictWorkspace({ district, isTwoColumn }: { district: District; isTwoColumn: boolean }) {
  const theme = useTheme();
  const scheme = useThemeName();
  const { width } = useBreakpoint();
  const now = useNow(STATUS_TICK_MS);
  const routes = useRoutesQuery(district.id);
  const cleaners = useCleanersQuery();
  const assignments = useActiveAssignmentsQuery();
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const views = useMemo(
    () => buildRouteViews(routes.data ?? [], assignments.data ?? [], cleaners.data ?? [], now),
    [routes.data, assignments.data, cleaners.data, now],
  );
  const summary = useMemo(() => districtSummary(views), [views]);
  const visible = useMemo(() => filterRoutes(views.map((v) => v.route), cleanersByRoute(views), query), [views, query]);
  const visibleViews = useMemo(() => {
    const ids = new Set(visible.map((r) => r.id));
    return views.filter((v) => ids.has(v.route.id));
  }, [views, visible]);
  // The first route is selected until the user picks one; a route that disappears drops the selection.
  const selectedId = chosen && views.some((v) => v.route.id === chosen) ? chosen : (views[0]?.route.id ?? null);
  const selected = views.find((v) => v.route.id === selectedId) ?? null;
  const onSelect = useCallback((id: string) => setChosen(id), []);

  // An error replaces the workspace only when there is nothing to show; a failed background refresh
  // keeps the last data with a notice.
  const failed = (routes.isError && !routes.data) || (cleaners.isError && !cleaners.data) || (assignments.isError && !assignments.data);
  const stale = !failed && (routes.isError || cleaners.isError || assignments.isError);
  const pending = routes.isPending || cleaners.isPending || assignments.isPending;
  const fetching = routes.isFetching || cleaners.isFetching || assignments.isFetching;
  const refetchAll = () => {
    void routes.refetch();
    void cleaners.refetch();
    void assignments.refetch();
  };

  if (failed) return <ErrorBanner retrying={fetching} onRetry={refetchAll} />;
  if (pending) return <LoadingState isTwoColumn={isTwoColumn} />;

  const rosterCard = (
    <RouteRoster
      districtName={district.name}
      routes={visibleViews}
      total={views.length}
      query={query}
      onQueryChange={setQuery}
      selectedRouteId={selectedId}
      onSelect={onSelect}
    />
  );
  const mapCard = (
    <RouteMapCard
      district={district}
      routes={views}
      selectedRouteId={selectedId}
      onSelect={onSelect}
      height={mapHeight(width)}
      scheme={scheme}
    />
  );

  // One tree for both layouts (only the styles change), so crossing the two-column breakpoint keeps
  // the mounted map instead of creating a new one.
  return (
    <View style={styles.stack}>
      <View style={styles.toolbar}>
        <View style={styles.chips}>
          <Badge label={`${summary.activeCleaners} Active Cleaners`} variant="success" testID="active-count" />
          <Badge label={`${summary.checkedIn} of ${summary.total} routes checked in`} variant="neutral" testID="checked-in-count" />
        </View>
        <Button
          label="Refresh status"
          variant="outline"
          size="sm"
          icon="refresh"
          loading={fetching}
          loadingLabel="Refreshing status"
          onPress={refetchAll}
          testID="refresh-status"
        />
      </View>
      <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{REFRESH_NOTE}</Text>
      {stale ? <Banner variant="info" message={STALE_TEXT} testID="sweepers-stale" /> : null}
      <View style={isTwoColumn ? styles.grid : styles.stack} testID="sweepers-workspace">
        <View style={isTwoColumn ? styles.left : undefined}>{rosterCard}</View>
        <View style={isTwoColumn ? [styles.right, styles.sticky] : styles.stack}>
          {mapCard}
          {selected ? <SelectedRouteCard view={selected} cleaners={cleaners.data ?? []} today={manilaToday(now)} /> : null}
        </View>
      </View>
    </View>
  );
}
