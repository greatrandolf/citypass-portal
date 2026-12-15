import { useMemo, useState, type ReactNode } from 'react';
import { SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useReportsQuery } from '@/hooks/use-reports';
import { useTheme } from '@/hooks/use-theme';
import { ReportError, REPORT_ERROR_MESSAGES, type ReportRange, type ReportSummary } from '@/services';
import {
  applyReportFilters,
  countSummary,
  groupByManilaDay,
  manilaDay,
  NO_FILTERS,
  presetRange,
  reportersOf,
  validateRange,
  type ReportFilters as Filters,
  type ReportSection,
} from '@/utils/report-groups';

import { ReportFilters, type RangeChoice } from './ReportFilters';
import { ReportGroup } from './ReportGroup';
import { ReportRow } from './ReportRow';
import { styles } from './styles';

export const REPORTS_TITLE = 'Inspection Reports';
export const REPORTS_TEXT = {
  loading: 'Loading reports…',
  emptyRange: 'No reports in this period.',
  emptyFilters: 'No reports match these filters.',
  invalidRange: 'Fix the dates above to see reports.',
  loadError: 'The reports could not be loaded.',
  truncated: 'Showing the 500 most recent reports in this range. Narrow the dates to see older ones.',
} as const;

const SKELETON_ROWS = [0, 1, 2];

/**
 * Inspection Reports log (inspector-reports-log): the reports inspectors filed from the CityPass
 * Verifier, grouped by Manila day of the scan, newest first. The date range is a server request;
 * the other filters only narrow the loaded rows. Rows open the report's detail.
 */
export function ReportsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol, hasSidebar } = useBreakpoint();
  const now = useNow(60_000);
  const today = manilaDay(now);

  const [rangeChoice, setRangeChoice] = useState<RangeChoice>('7d');
  const [customFrom, setCustomFrom] = useState(() => presetRange('7d', now).from);
  const [customTo, setCustomTo] = useState(today);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const rangeError = rangeChoice === 'custom' ? validateRange(customFrom, customTo, now) : null;
  const range: ReportRange | null =
    rangeChoice === 'custom' ? (rangeError ? null : { from: customFrom, to: customTo }) : presetRange(rangeChoice, now);

  const query = useReportsQuery(range);
  const all = useMemo(() => query.data?.reports ?? [], [query.data]);
  const visible = useMemo(() => applyReportFilters(all, filters), [all, filters]);
  const sections = useMemo(() => groupByManilaDay(visible, now), [visible, now]);
  const reporters = useMemo(() => reportersOf(all), [all]);

  const errorMessage = query.error instanceof ReportError ? query.error.message : REPORT_ERROR_MESSAGES.unknown;
  const failed = !!range && query.isError && !query.data;
  const loading = !!range && !failed && query.isPending;
  const ready = !!range && !!query.data;

  let empty: ReactNode = null;
  if (!range) {
    empty = <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>{REPORTS_TEXT.invalidRange}</Text>;
  } else if (failed) {
    empty = (
      <Banner variant="error" message={`${REPORTS_TEXT.loadError} ${errorMessage}`} testID="reports-error">
        <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={() => void query.refetch()} style={styles.retry} />
      </Banner>
    );
  } else if (loading) {
    empty = (
      <View accessible accessibilityRole="progressbar" accessibilityLabel={REPORTS_TEXT.loading} aria-busy testID="reports-loading" style={styles.skeletons}>
        {SKELETON_ROWS.map((n) => (
          <View key={n} style={[styles.skeleton, { backgroundColor: theme.surfaceContainer }]} />
        ))}
      </View>
    );
  } else if (ready && all.length === 0) {
    empty = <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>{REPORTS_TEXT.emptyRange}</Text>;
  } else if (ready && visible.length === 0) {
    empty = (
      <View style={styles.emptyBlock}>
        <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>{REPORTS_TEXT.emptyFilters}</Text>
        <Button label="Clear filters" variant="outline" icon="close" onPress={() => setFilters(NO_FILTERS)} testID="reports-clear-filters" />
      </View>
    );
  }

  const header = (
    <View style={styles.header}>
      <DocumentTitle title={REPORTS_TITLE} />
      <View style={styles.headerText}>
        <Text accessibilityRole="header" aria-level={1} style={[isFormTwoCol ? Typography.headlineLg : Typography.headlineMd, { color: theme.onSurface }]}>
          {REPORTS_TITLE}
        </Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
          Problems inspectors reported from the CityPass Verifier, with the captured ID-card photo, newest first.
        </Text>
        {ready ? (
          <Text accessibilityLiveRegion="polite" aria-live="polite" testID="reports-count" style={[Typography.labelLg, { color: theme.onSurface }]}>
            {visible.length === all.length ? countSummary(all) : `${countSummary(visible)} (of ${all.length})`}
          </Text>
        ) : null}
      </View>
      <ReportFilters
        range={rangeChoice}
        onRangeChange={(next) => {
          // Custom starts from the range shown so far.
          if (next === 'custom' && range) {
            setCustomFrom(range.from);
            setCustomTo(range.to);
          }
          setRangeChoice(next);
        }}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        rangeError={rangeError}
        maxDate={today}
        filters={filters}
        onFiltersChange={setFilters}
        reporters={reporters}
        onRefresh={() => void query.refetch()}
        refreshing={!!range && query.isFetching && !query.isPending}
        collapsible={!isFormTwoCol}
        open={filtersOpen}
        onToggleOpen={() => setFiltersOpen((o) => !o)}
      />
      {ready && query.isError ? (
        <Banner variant="error" message={`${REPORTS_TEXT.loadError} ${errorMessage}`} testID="reports-refresh-error">
          <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={() => void query.refetch()} style={styles.retry} />
        </Banner>
      ) : null}
      {ready && query.data?.truncated ? <Banner variant="info" message={REPORTS_TEXT.truncated} testID="reports-truncated" /> : null}
      {hasSidebar && ready && visible.length > 0 ? <TableHeader /> : null}
    </View>
  );

  return (
    <SectionList<ReportSummary, ReportSection>
      style={styles.list}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}
      sections={empty ? [] : sections}
      keyExtractor={(item) => item.scanId}
      ListHeaderComponent={header}
      ListEmptyComponent={empty ? <View style={styles.page}>{empty}</View> : undefined}
      renderSectionHeader={({ section }) => (
        <View style={styles.page}>
          <ReportGroup title={section.title} count={section.data.length} />
        </View>
      )}
      renderItem={({ item }) => (
        <View style={styles.page}>
          <ReportRow report={item} wide={hasSidebar} />
        </View>
      )}
      stickySectionHeadersEnabled={false}
      initialNumToRender={12}
      testID="reports-list"
    />
  );
}

/** Column titles of the wide (table-like) layout; hidden from assistive tech (each row has a full label). */
function TableHeader() {
  const theme = useTheme();
  const cell = [Typography.labelSm, { color: theme.onSurfaceVariant }];
  return (
    <View style={styles.tableHeader} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[cell, styles.thTime]}>TIME</Text>
      <Text style={[cell, styles.thResult]}>RESULT</Text>
      <Text style={[cell, styles.thVendor]}>VENDOR</Text>
      <Text style={[cell, styles.thReporter]}>REPORTED BY</Text>
      <Text style={[cell, styles.thNote]}>NOTE</Text>
      <Text style={[cell, styles.thPhoto]}>PHOTO</Text>
      <Text style={[cell, styles.thStatus]}>STATUS</Text>
    </View>
  );
}
