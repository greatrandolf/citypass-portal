import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, View, type LayoutChangeEvent } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Checkbox, type CheckboxValue } from '@packages/ui/Checkbox';
import { SearchField } from '@packages/ui/SearchField';
import { SelectField } from '@packages/ui/SelectField';

import { Breakpoints, Shadows, Typography } from '@/constants/theme';
import { useStuck } from '@/hooks/use-stuck';
import { useTheme } from '@/hooks/use-theme';
import type { Vendor } from '@/services';
import {
  ALL_ASSOCIATIONS,
  associationDisplayName,
  associationOptionLabel,
  associationTabs,
  matchesAssociation,
  NO_ASSOCIATION,
  type AssociationTab,
} from '@/utils/association-filter';
import { getExpiryStatus } from '@/utils/expiry';
import { matchesWords, tokenizeQuery, vendorSearchText } from '@/utils/vendor-search';
import { ALL_STATUSES, matchesStatus, type VendorStatusFilter } from '@/utils/vendor-status-filter';

import { BatchQueueRow } from './BatchQueueRow';
import { styles } from './styles';
import { VendorStatusMenu } from './VendorStatusMenu';

export const QUEUE_PAGE_SIZE = 50;

export const EMPTY_QUEUE_TEXT = 'No vendors yet — import the association list or register a vendor.';

/** Below this card width the table switches to stacked row cards. */
const TABLE_MIN_WIDTH = 560;

/** Typing settles this long before the list is filtered. */
export const SEARCH_DEBOUNCE_MS = 120;

/** Accessible name of the association filter dropdown. */
export const ASSOCIATION_FILTER_LABEL = 'Filter by association';

/**
 * The no-match message; names the association when one other than ALL is selected, and the status
 * ("active" / "deactivated") when the status filter is set (Amendment F). Without a search it reads
 * e.g. "No deactivated vendors."
 */
export function noMatchText(
  query: string,
  tab?: Pick<AssociationTab, 'value' | 'label'>,
  status: VendorStatusFilter = ALL_STATUSES,
): string {
  const trimmed = query.trim();
  const tail = trimmed ? ` match \u201c${trimmed}\u201d.` : '.';
  const state =
    status === 'active' ? 'active ' : status === 'pending-ci' ? 'pending CI ' : status === 'deactivated' ? 'deactivated ' : '';
  if (!tab || tab.value === ALL_ASSOCIATIONS) return `No ${state}vendors${tail}`;
  if (tab.value === NO_ASSOCIATION) return `No ${state}vendors without an association${tail}`;
  return `No ${state}${tab.label} vendors${tail}`;
}

/**
 * Note under the header buttons while selected vendors are hidden (Amendment A). `search` when only
 * the search hides them; `filters` when an association filter is selected too.
 */
export function hiddenSelectedText(count: number, reason: 'search' | 'filters' = 'search'): string {
  return `${count} selected ${count === 1 ? 'vendor' : 'vendors'} hidden by the ${reason} won't be printed.`;
}

/**
 * Note under the header buttons while selected vendors the queue shows are deactivated: Print
 * Selected and Export Print Batch skip them (AC7).
 */
export function deactivatedSkippedText(count: number): string {
  return count === 1
    ? "1 selected vendor is deactivated and won't be printed."
    : `${count} selected vendors are deactivated and won't be printed.`;
}

export type BatchQueueProps = {
  vendors: readonly Vendor[] | undefined;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  sourceName: string | null;
  /** Web portal only: offer the import action in the empty state. */
  canImport: boolean;
  onImport: () => void;
  isImporting: boolean;
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string, selected: boolean) => void;
  onToggleAll: (ids: readonly string[], selected: boolean) => void;
  previewId: string | null;
  onPreview: (id: string) => void;
  /** Prints the selected vendors that match the applied search (see `selectedForPrint`). */
  onPrintSelected: () => void;
  /**
   * Reports the applied (debounced) search, so printing and the top bar's Export Print Batch use the
   * same filtered set. Reset to '' when the queue unmounts (the search box starts empty again).
   */
  onSearchChange?: (query: string) => void;
  /**
   * Reports the selected association filter (`ALL_ASSOCIATIONS`, a code, or `NO_ASSOCIATION`), for the
   * same reason as `onSearchChange`. Reset to ALL when the queue unmounts.
   */
  onAssociationChange?: (association: string) => void;
  /**
   * Reports the status filter chosen in the "Vendor" column header (Amendment F), for the same reason
   * as `onSearchChange`. Reset to all when the queue unmounts.
   */
  onStatusChange?: (status: VendorStatusFilter) => void;
  isPrinting: boolean;
  windowWidth: number;
  /** Opens the "Add vendor" dialog. */
  onAdd: () => void;
  /** Row whose inline editor is open (at most one). */
  editingId: string | null;
  /** Rows with a save in flight: their Edit toggle is disabled. */
  savingIds?: ReadonlySet<string>;
  onToggleEdit: (id: string) => void;
  renderEditor: (vendor: Vendor) => ReactNode;
  /** Asks to deactivate a checked, active vendor (the screen confirms first). */
  onDeactivate?: (id: string) => void;
  /** Asks to restore a checked, deactivated vendor (the screen confirms first). */
  onRestore?: (id: string) => void;
};

export function BatchQueue({
  vendors,
  isLoading,
  error,
  onRetry,
  sourceName,
  canImport,
  onImport,
  isImporting,
  selectedIds,
  onToggle,
  onToggleAll,
  previewId,
  onPreview,
  onPrintSelected,
  onSearchChange,
  onAssociationChange,
  onStatusChange,
  isPrinting,
  windowWidth,
  onAdd,
  editingId,
  savingIds,
  onToggleEdit,
  renderEditor,
  onDeactivate,
  onRestore,
}: BatchQueueProps) {
  const t = useTheme();
  const [visible, setVisible] = useState(QUEUE_PAGE_SIZE);
  const [cardWidth, setCardWidth] = useState<number | null>(null);
  // Web: the sticky header's height, so an expanded row pins right under it (Amendment C).
  const [headerHeight, setHeaderHeight] = useState(0);
  // `query` follows the input; `appliedQuery` filters the list once typing settles.
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { sentinelRef, stuck } = useStuck();
  const onSearchChangeRef = useRef(onSearchChange);
  useEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  }, [onSearchChange]);

  const onAssociationChangeRef = useRef(onAssociationChange);
  useEffect(() => {
    onAssociationChangeRef.current = onAssociationChange;
  }, [onAssociationChange]);
  const [association, setAssociation] = useState<string>(ALL_ASSOCIATIONS);

  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);
  const [status, setStatus] = useState<VendorStatusFilter>(ALL_STATUSES);

  useEffect(
    () => () => {
      if (debounce.current) clearTimeout(debounce.current);
      onSearchChangeRef.current?.('');
      onAssociationChangeRef.current?.(ALL_ASSOCIATIONS);
      onStatusChangeRef.current?.(ALL_STATUSES);
    },
    [],
  );

  const applyQuery = useCallback((next: string) => {
    setAppliedQuery(next);
    onSearchChangeRef.current?.(next);
    // A new search starts on the first page.
    setVisible(QUEUE_PAGE_SIZE);
  }, []);

  const onChangeQuery = useCallback(
    (next: string) => {
      setQuery(next);
      if (debounce.current) clearTimeout(debounce.current);
      if (!next.trim()) {
        debounce.current = null;
        applyQuery('');
        return;
      }
      debounce.current = setTimeout(() => applyQuery(next), SEARCH_DEBOUNCE_MS);
    },
    [applyQuery],
  );
  const clearQuery = useCallback(() => onChangeQuery(''), [onChangeQuery]);

  const list = useMemo(() => vendors ?? [], [vendors]);
  // Filter options come from the loaded vendors (codes with vendors only), so they follow imports and edits.
  const tabs = useMemo(() => associationTabs(list), [list]);
  const selectedTab = tabs.find((tab) => tab.value === association);
  // The selected code left the data (e.g. its last vendor moved to another association): back to
  // ALL, on the first page (a filter change, like choosing an option).
  if (!selectedTab && association !== ALL_ASSOCIATIONS) {
    setAssociation(ALL_ASSOCIATIONS);
    setVisible(QUEUE_PAGE_SIZE);
  }
  const activeAssociation = selectedTab ? association : ALL_ASSOCIATIONS;
  // Reports every change (a choice or the fallback above) so Print/Export use the same filter.
  useEffect(() => {
    onAssociationChangeRef.current?.(activeAssociation);
  }, [activeAssociation]);

  const onChangeAssociation = useCallback((next: string) => {
    setAssociation(next);
    // A new filter starts on the first page, as a new search does.
    setVisible(QUEUE_PAGE_SIZE);
  }, []);

  const onChangeStatus = useCallback((next: VendorStatusFilter) => {
    setStatus(next);
    onStatusChangeRef.current?.(next);
    setVisible(QUEUE_PAGE_SIZE);
  }, []);

  const searchIndex = useMemo(() => list.map((v) => [v, vendorSearchText(v)] as const), [list]);
  const words = useMemo(() => tokenizeQuery(appliedQuery), [appliedQuery]);
  const searching = words.length > 0;
  const tabFiltering = activeAssociation !== ALL_ASSOCIATIONS;
  const statusFiltering = status !== ALL_STATUSES;
  const filtering = searching || tabFiltering || statusFiltering;
  // Tab AND status AND search. Filtering keeps the list's (newest-first) order.
  const filtered = useMemo(
    () =>
      filtering
        ? searchIndex
            .filter(
              ([v, text]) => matchesAssociation(v, activeAssociation) && matchesStatus(v, status) && matchesWords(text, words),
            )
            .map(([v]) => v)
        : list,
    [filtering, searchIndex, activeAssociation, status, words, list],
  );
  const filterOptions = useMemo(() => {
    const byValue = new Map(tabs.map((tab) => [tab.value, tab] as const));
    return {
      values: tabs.map((tab) => tab.value),
      // "PLAZAVA (47)" in the list, with the full name under it; the closed field shows "PLAZAVA".
      label: (value: string) => {
        const tab = byValue.get(value);
        return tab ? associationOptionLabel(tab) : value;
      },
      valueLabel: (value: string) => byValue.get(value)?.label ?? value,
      description: (value: string) => {
        const tab = byValue.get(value);
        return tab ? associationDisplayName(tab) : undefined;
      },
    };
  }, [tabs]);
  const showFilter = !isLoading && !error && list.length > 0;
  const hiddenReason = tabFiltering || statusFiltering ? 'filters' : 'search';

  // Select all acts on the visible (filtered) rows. Print Selected counts (and prints) only the
  // selected vendors the tab and search show; selections they hide are kept but not printed (Amendment A).
  const ids = filtered.map((v) => v.id);
  const visibleSelected = ids.filter((id) => selectedIds.has(id)).length;
  const selectedCount = list.filter((v) => selectedIds.has(v.id)).length;
  const hiddenSelected = selectedCount - visibleSelected;
  // Deactivated vendors are never printed (AC7): the count and the print skip them, with a note.
  const skippedDeactivated = filtered.filter((v) => v.status === 'revoked' && selectedIds.has(v.id)).length;
  const printCount = visibleSelected - skippedDeactivated;
  const allState: CheckboxValue = visibleSelected === 0 ? false : visibleSelected === ids.length ? true : 'mixed';
  const compact = windowWidth < Breakpoints.formTwoCol || (cardWidth !== null && cardWidth < TABLE_MIN_WIDTH);
  const today = new Date();
  const shown = filtered.slice(0, visible);
  const showRows = !isLoading && !error && list.length > 0 && filtered.length > 0;
  // The column header row is part of the sticky header (table layout only). It stays while a filter
  // or search matches nothing, so the status filter in it can be changed back (Amendment F).
  const showHead = showFilter && !compact;
  const statusMenu = <VendorStatusMenu value={status} onChange={onChangeStatus} testID="vendor-status-filter" />;

  const onLayout = (e: LayoutChangeEvent) => setCardWidth(e.nativeEvent.layout.width);
  const onHeaderLayout = (e: LayoutChangeEvent) => setHeaderHeight(e.nativeEvent.layout.height);
  const sticky = Platform.OS === 'web';

  const selectAll = (
    <Checkbox
      checked={allState}
      label={filtering ? 'Select all matching rows' : 'Select all rows'}
      disabled={ids.length === 0}
      onChange={() => onToggleAll(ids, allState !== true)}
      testID="select-all"
    />
  );

  let body: ReactNode;
  if (isLoading) {
    body = (
      <View style={styles.state} accessibilityRole="progressbar" accessibilityLabel="Loading vendors">
        <ActivityIndicator color={t.primary} />
        <Text style={[Typography.bodyMd, { color: t.onSurfaceVariant }]}>Loading vendors…</Text>
      </View>
    );
  } else if (error) {
    body = (
      <Banner variant="error" message={error}>
        <Button label="Retry" icon="refresh" variant="outline" size="sm" onPress={onRetry} style={styles.showMore} />
      </Banner>
    );
  } else if (list.length === 0) {
    body = (
      <View style={styles.state} testID="queue-empty">
        <Text style={[Typography.titleMd, { color: t.onSurface, textAlign: 'center' }]}>{EMPTY_QUEUE_TEXT}</Text>
        <Button label="Add vendor" icon="person-add" onPress={onAdd} testID="empty-add-vendor" />
        {canImport ? (
          <Button
            label="Import Google XLS"
            loadingLabel="Importing…"
            variant="secondary"
            icon="upload-file"
            loading={isImporting}
            onPress={onImport}
            testID="empty-import"
          />
        ) : (
          <Text style={[Typography.bodyMd, { color: t.onSurfaceVariant, textAlign: 'center' }]}>
            Association lists are imported from the web portal.
          </Text>
        )}
      </View>
    );
  } else if (filtered.length === 0) {
    body = (
      <View style={styles.state} testID="queue-no-match">
        <Text style={[Typography.titleMd, { color: t.onSurface, textAlign: 'center' }]}>
          {noMatchText(appliedQuery, selectedTab, status)}
        </Text>
        <View style={styles.noMatchActions}>
          {searching ? (
            <Button label="Clear search" icon="close" variant="outline" size="sm" onPress={clearQuery} testID="no-match-clear" />
          ) : null}
          {statusFiltering ? (
            <Button
              label="Show All Vendors"
              variant="outline"
              size="sm"
              onPress={() => onChangeStatus(ALL_STATUSES)}
              testID="no-match-all-statuses"
            />
          ) : null}
          {tabFiltering ? (
            <Button
              label="Show all associations"
              variant="outline"
              size="sm"
              onPress={() => onChangeAssociation(ALL_ASSOCIATIONS)}
              testID="no-match-all-associations"
            />
          ) : null}
        </View>
      </View>
    );
  } else {
    body = (
      <View
        style={[
          styles.table,
          showHead && styles.tableUnderHead,
          sticky && styles.tableClipWeb,
          { borderColor: t.outlineVariant, backgroundColor: t.surfaceContainerLowest },
        ]}>
        {compact ? (
          <View style={[styles.selectAllRow, { borderBottomColor: t.outlineVariant, backgroundColor: t.surfaceContainerLow }]}>
            {selectAll}
            <Text style={[Typography.labelMd, { color: t.onSurfaceVariant }]}>{filtering ? 'Select all matching' : 'Select all'}</Text>
          </View>
        ) : null}
        {shown.map((v, i) => (
          <BatchQueueRow
            key={v.id}
            vendor={v}
            status={getExpiryStatus(v.expiryDate, today, v.issuedAt)}
            selected={selectedIds.has(v.id)}
            previewed={previewId === v.id}
            compact={compact}
            divider={i > 0}
            onToggle={onToggle}
            onPreview={onPreview}
            expanded={editingId === v.id}
            onToggleEdit={onToggleEdit}
            onDeactivate={onDeactivate}
            onRestore={onRestore}
            editDisabled={savingIds?.has(v.id) ?? false}
            editor={editingId === v.id ? renderEditor(v) : undefined}
            stickyTop={sticky ? headerHeight : undefined}
          />
        ))}
      </View>
    );
  }

  const headRow = showHead ? (
    <View
      testID="queue-head-row"
      style={[styles.headRow, { borderColor: t.outlineVariant, backgroundColor: t.surfaceContainerLow }]}>
      <View style={styles.colCheck}>{selectAll}</View>
      {/* The "Vendor" header is the status filter (Amendment F): plain header text, menu on hover/press. */}
      <View style={styles.colVendor}>{statusMenu}</View>
      <View style={styles.colExpiry}>
        <Text style={[Typography.labelMd, styles.headLabel, { color: t.onSurfaceVariant }]}>Expiry</Text>
      </View>
      <View style={styles.colAction}>
        <Text style={[Typography.labelMd, styles.headLabel, { color: t.onSurfaceVariant }]}>Action</Text>
      </View>
    </View>
  ) : null;

  const countLabel = filtering ? `${filtered.length} / ${list.length}` : String(list.length);
  const countA11y = filtering ? `${filtered.length} of ${list.length} vendors match` : `${list.length} vendors`;

  return (
    <Card style={styles.cardRoot} onLayout={onLayout}>
      {/* Web: marks where the sticky header starts, to draw its shadow once rows scroll under it. */}
      <View ref={sentinelRef} style={styles.sentinel} pointerEvents="none" />
      <View
        testID="queue-sticky-header"
        onLayout={sticky ? onHeaderLayout : undefined}
        style={[
          styles.stickyHeader,
          sticky && styles.stickyWeb,
          !showHead && styles.stickyHeaderPadded,
          { backgroundColor: t.surfaceContainerLowest },
          sticky && stuck && { boxShadow: Shadows.stuck },
        ]}>
        <View style={styles.header}>
          {/* Top row: title block left, association filter right; on narrow screens the filter takes its own line. */}
          <View style={[styles.headerTop, compact && styles.headerTopCompact]} testID="queue-header-top">
            <View style={styles.headerText}>
              <View style={styles.titleRow}>
                <Text accessibilityRole="header" style={[Typography.titleLgDisplay, { color: t.onSurface }]}>
                  Google XLS Batch Queue
                </Text>
                <Badge variant="numeric" label={countLabel} accessibilityLabel={countA11y} testID="queue-count" />
              </View>
              <Text style={[Typography.bodyMd, { color: t.onSurfaceVariant }]} testID="queue-subtitle">
                {sourceName ? (
                  <>
                    Imported from <Text style={[Typography.monoMd, { color: t.primary }]}>{sourceName}</Text> — auto-generates ID & QR
                  </>
                ) : (
                  'Registered and imported vendors — auto-generates ID & QR'
                )}
              </Text>
            </View>
            {showFilter ? (
              <SelectField
                label={ASSOCIATION_FILTER_LABEL}
                hideLabel
                value={activeAssociation}
                options={filterOptions.values}
                optionLabel={filterOptions.label}
                valueLabel={filterOptions.valueLabel}
                optionDescription={filterOptions.description}
                onChange={onChangeAssociation}
                testID="association-filter"
                style={compact ? styles.filterCompact : styles.filter}
              />
            ) : null}
          </View>
          {/* Second row: the buttons, then Search filling the rest (its own line on narrow screens). */}
          <View style={styles.headerActions} testID="queue-header-actions">
            <View style={styles.headerButtons}>
              <Button
                label={`Print Selected (${printCount})`}
                accessibilityHint={
                  [
                    hiddenSelected > 0 ? hiddenSelectedText(hiddenSelected, hiddenReason) : null,
                    skippedDeactivated > 0 ? deactivatedSkippedText(skippedDeactivated) : null,
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                variant="tonal"
                size="sm"
                icon="print"
                disabled={printCount === 0 || isPrinting}
                onPress={onPrintSelected}
                testID="print-selected"
              />
              <Button label="Add vendor" size="sm" icon="person-add" onPress={onAdd} testID="add-vendor" />
            </View>
            <SearchField
              value={query}
              onChangeText={onChangeQuery}
              onClear={clearQuery}
              label="Search vendors"
              placeholder="Search here"
              testID="queue-search"
              style={compact ? styles.searchCompact : styles.search}
            />
          </View>
        </View>
        {hiddenSelected > 0 ? (
          <Text style={[Typography.labelSm, { color: t.onSurfaceVariant }]} testID="hidden-selected">
            {hiddenSelectedText(hiddenSelected, hiddenReason)}
          </Text>
        ) : null}
        {skippedDeactivated > 0 ? (
          <Text style={[Typography.labelSm, { color: t.onSurfaceVariant }]} testID="deactivated-skipped">
            {deactivatedSkippedText(skippedDeactivated)}
          </Text>
        ) : null}
        {showFilter && compact ? (
          <View style={styles.statusCompactRow} testID="queue-status-row">
            {statusMenu}
          </View>
        ) : null}
        {headRow}
      </View>
      <View style={styles.body}>
        {body}
        {showRows && filtered.length > visible ? (
          <Button
            label={`Show more (${filtered.length - visible} remaining)`}
            variant="outline"
            onPress={() => setVisible((n) => n + QUEUE_PAGE_SIZE)}
            style={styles.showMore}
          />
        ) : null}
      </View>
    </Card>
  );
}
