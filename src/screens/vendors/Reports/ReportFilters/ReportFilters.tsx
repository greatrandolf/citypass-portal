import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { DateField } from '@packages/ui/DateField';
import { SegmentedControl, type SegmentedOption } from '@packages/ui/SegmentedControl';
import { SelectField } from '@packages/ui/SelectField';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { INVESTIGATION_STATUSES, REPORT_STATUSES, type InvestigationStatus, type ReportStatus } from '@/services';
import { activeFilterCount, type RangePreset, type ReportFilters as Filters } from '@/utils/report-groups';
import { INVESTIGATION_CONTENT, REPORT_STATUS_CONTENT } from '@/utils/report-labels';

import { styles } from './styles';

export type RangeChoice = RangePreset | 'custom';

const RANGE_OPTIONS: readonly SegmentedOption<RangeChoice>[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days', accessibilityLabel: 'Last 7 days' },
  { value: '30d', label: '30 days', accessibilityLabel: 'Last 30 days' },
  { value: 'custom', label: 'Custom' },
];

/** Sentinel option for "no filter" (SelectField shows '' as its placeholder). */
const ALL = 'all';

export type ReportFiltersProps = {
  range: RangeChoice;
  onRangeChange: (next: RangeChoice) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  /** Inline error of the custom range (no request is sent while it is set). */
  rangeError: string | null;
  /** Latest selectable date (today in Manila). */
  maxDate: string;
  filters: Filters;
  onFiltersChange: (next: Filters) => void;
  reporters: { uid: string; name: string }[];
  onRefresh: () => void;
  refreshing: boolean;
  /** Narrow screens: the three filters collapse behind "Filters (n)". */
  collapsible: boolean;
  open: boolean;
  onToggleOpen: () => void;
};

/** Date range (server), plus "Reported by", "Result" and "Investigation" (client side, no request). */
export function ReportFilters({
  range,
  onRangeChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  rangeError,
  maxDate,
  filters,
  onFiltersChange,
  reporters,
  onRefresh,
  refreshing,
  collapsible,
  open,
  onToggleOpen,
}: ReportFiltersProps) {
  const theme = useTheme();
  const count = activeFilterCount(filters);
  const names = new Map(reporters.map((r) => [r.uid, r.name]));
  const showFilters = !collapsible || open;

  return (
    <View style={styles.root} testID="report-filters">
      <View style={styles.row}>
        <SegmentedControl label="Date range" options={RANGE_OPTIONS} value={range} onChange={onRangeChange} style={styles.range} testID="report-range" />
        <View style={styles.actions}>
          {collapsible ? (
            <Button
              label={count > 0 ? `Filters (${count})` : 'Filters'}
              variant="secondary"
              size="sm"
              icon="filter-list"
              onPress={onToggleOpen}
              accessibilityHint={open ? 'Hides the filters' : 'Shows the filters'}
              testID="report-filters-toggle"
              style={styles.button}
            />
          ) : null}
          <Button
            label="Refresh"
            loadingLabel="Refreshing"
            variant="secondary"
            size="sm"
            icon="refresh"
            loading={refreshing}
            onPress={onRefresh}
            testID="report-refresh"
            style={styles.button}
          />
        </View>
      </View>

      {range === 'custom' ? (
        <View style={styles.row}>
          <DateField label="From" value={customFrom} onChange={onCustomFromChange} max={maxDate} style={styles.date} testID="report-from" />
          <DateField label="To" value={customTo} onChange={onCustomToChange} max={maxDate} style={styles.date} testID="report-to" />
        </View>
      ) : null}
      {rangeError ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" testID="report-range-error" style={[Typography.labelMd, { color: theme.error }]}>
          {rangeError}
        </Text>
      ) : null}

      {showFilters ? (
        <View style={styles.row} testID="report-filter-fields">
          <SelectField<string>
            label="Reported by"
            value={filters.reporterUid || ALL}
            options={[ALL, ...reporters.map((r) => r.uid)]}
            optionLabel={(uid) => (uid === ALL ? 'All inspectors' : (names.get(uid) ?? uid))}
            onChange={(uid) => onFiltersChange({ ...filters, reporterUid: uid === ALL ? '' : uid })}
            style={styles.select}
            testID="report-filter-reporter"
          />
          <SelectField<ReportStatus | typeof ALL>
            label="Result"
            value={filters.status || ALL}
            options={[ALL, ...REPORT_STATUSES]}
            optionLabel={(s) => (s === ALL ? 'All results' : REPORT_STATUS_CONTENT[s].label)}
            onChange={(s) => onFiltersChange({ ...filters, status: s === ALL ? '' : s })}
            style={styles.select}
            testID="report-filter-status"
          />
          <SelectField<InvestigationStatus | typeof ALL>
            label="Investigation"
            value={filters.investigation || ALL}
            options={[ALL, ...INVESTIGATION_STATUSES]}
            optionLabel={(s) => (s === ALL ? 'All statuses' : INVESTIGATION_CONTENT[s].label)}
            onChange={(s) => onFiltersChange({ ...filters, investigation: s === ALL ? '' : s })}
            style={styles.select}
            testID="report-filter-investigation"
          />
        </View>
      ) : null}
    </View>
  );
}
