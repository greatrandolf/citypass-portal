import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { SearchField } from '@packages/ui/SearchField';
import { SegmentedControl, type SegmentedOption } from '@packages/ui/SegmentedControl';
import { useBreakpoint } from '@packages/responsive';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import {
  useActiveAssignmentsQuery,
  useCleanersQuery,
  useDistrictsQuery,
  useRoutesOfDistricts,
  useSetCleanerActive,
} from '@/hooks/use-sweepers';
import { useTheme } from '@/hooks/use-theme';
import { SweepersError, SWEEPERS_ERROR_MESSAGES, type Cleaner } from '@/services';
import { filterCleaners } from '@/utils/sweeper-search';

import { assignmentSummary, cleanerAssignments } from './cleaner-summary';
import { CleanerFormDialog } from './CleanerFormDialog';
import { CleanerRow } from './CleanerRow';
import { styles } from './styles';

export const CLEANERS_TITLE = 'Cleaners';
export const CLEANERS_LOAD_ERROR = 'The cleaners could not be loaded.';
export const NO_CLEANERS_TEXT = 'No cleaners yet. Add the first one.';

type StatusFilter = 'active' | 'inactive' | 'all';
const STATUS_OPTIONS: readonly SegmentedOption<StatusFilter>[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'all', label: 'All' },
];

type Notice = { variant: 'success' | 'error'; message: string };
type Confirm = { cleaner: Cleaner; count: number };

/** The deactivation warning, with the number of assignments that end (AC-8). */
export function deactivateMessage(name: string, count: number): string {
  const what =
    count === 0
      ? 'They have no active assignments.'
      : `Their ${count === 1 ? '1 active assignment' : `${count} active assignments`} will end now and those routes will show as unassigned.`;
  return `Deactivate ${name}? ${what} The record is kept and can be reactivated.`;
}

/** Street Sweepers cleaners: add, edit, deactivate and reactivate. Nothing is ever deleted (U5). */
export function CleanersScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol } = useBreakpoint();
  const now = useNow(60_000);
  const cleaners = useCleanersQuery();
  const assignments = useActiveAssignmentsQuery();
  const districts = useDistrictsQuery();
  const districtIds = useMemo(() => (districts.data ?? []).map((d) => d.id), [districts.data]);
  const routes = useRoutesOfDistricts(districtIds);
  const setActive = useSetCleanerActive();

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  // `{ cleaner: null }` = add. The dialog unmounts on close, so its field starts fresh each time.
  const [form, setForm] = useState<{ cleaner: Cleaner | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const routesById = useMemo(() => new Map(routes.routes.map((r) => [r.id, r])), [routes.routes]);
  const districtsById = useMemo(() => new Map((districts.data ?? []).map((d) => [d.id, d])), [districts.data]);
  const all = useMemo(() => cleaners.data ?? [], [cleaners.data]);
  const visible = useMemo(
    () => filterCleaners(all, query).filter((c) => status === 'all' || c.status === status),
    [all, query, status],
  );
  const liveOf = (cleanerId: string) => cleanerAssignments(cleanerId, assignments.data ?? [], routesById, districtsById, now);

  const toggle = async (cleaner: Cleaner) => {
    if (cleaner.status === 'active') {
      setConfirmError(null);
      setConfirm({ cleaner, count: liveOf(cleaner.id).length });
      return;
    }
    try {
      await setActive.mutateAsync({ id: cleaner.id, active: true });
      setNotice({ variant: 'success', message: `${cleaner.fullName} was reactivated. Assign their routes again on the Route Map.` });
    } catch (error) {
      setNotice({ variant: 'error', message: error instanceof SweepersError ? error.message : SWEEPERS_ERROR_MESSAGES.unknown });
    }
  };

  const deactivate = async () => {
    if (!confirm) return;
    setConfirmError(null);
    try {
      const { endedAssignmentIds } = await setActive.mutateAsync({ id: confirm.cleaner.id, active: false });
      const ended = endedAssignmentIds.length;
      setNotice({
        variant: 'success',
        message: `${confirm.cleaner.fullName} was deactivated.${ended > 0 ? ` ${ended === 1 ? '1 assignment' : `${ended} assignments`} ended.` : ''}`,
      });
      setConfirm(null);
    } catch (error) {
      setConfirmError(error instanceof SweepersError ? error.message : SWEEPERS_ERROR_MESSAGES.unknown);
    }
  };

  const loading = cleaners.isPending || assignments.isPending;
  const failed = (cleaners.isError && !cleaners.data) || (assignments.isError && !assignments.data);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title={CLEANERS_TITLE} />
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={[isFormTwoCol ? Typography.headlineLg : Typography.headlineMd, { color: theme.onSurface }]}>
              {CLEANERS_TITLE}
            </Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
              Street sweepers who can be assigned to routes. Cleaners are deactivated, never deleted.
            </Text>
          </View>
          <Button label="Add cleaner" icon="person-add" onPress={() => setForm({ cleaner: null })} testID="add-cleaner" />
        </View>

        {notice ? (
          <Banner variant={notice.variant} message={notice.message} onDismiss={() => setNotice(null)} testID="cleaners-notice" />
        ) : null}

        <View style={styles.filters}>
          <SearchField
            label="Filter cleaners"
            placeholder="Filter by ID or name..."
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery('')}
            style={styles.search}
          />
          <SegmentedControl label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} style={styles.segmented} />
        </View>

        {failed ? (
          <Banner variant="error" message={CLEANERS_LOAD_ERROR} testID="cleaners-error">
            <Button
              label="Retry"
              variant="outline"
              size="sm"
              icon="refresh"
              onPress={() => {
                void cleaners.refetch();
                void assignments.refetch();
              }}
              style={styles.retry}
            />
          </Banner>
        ) : loading ? (
          <View style={styles.state} accessible accessibilityRole="progressbar" accessibilityLabel="Loading cleaners" aria-busy>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : all.length === 0 ? (
          <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>{NO_CLEANERS_TEXT}</Text>
        ) : (
          <>
            <Text
              accessibilityLiveRegion="polite"
              aria-live="polite"
              testID="cleaners-count"
              style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>
              {`Showing ${visible.length} of ${all.length} cleaners`}
            </Text>
            {visible.length === 0 ? (
              <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>No cleaners match these filters.</Text>
            ) : (
              <View style={styles.list}>
                {visible.map((c) => {
                  const { text, more } = assignmentSummary(liveOf(c.id), routesById, districtsById);
                  return (
                    <CleanerRow
                      key={c.id}
                      cleaner={c}
                      summary={text}
                      more={more}
                      onEdit={() => setForm({ cleaner: c })}
                      onToggleActive={() => void toggle(c)}
                    />
                  );
                })}
              </View>
            )}
          </>
        )}
      </View>

      {form ? (
        <CleanerFormDialog
          visible
          cleaner={form.cleaner}
          onClose={() => setForm(null)}
          onSaved={(saved, created) => {
            setForm(null);
            setNotice({
              variant: 'success',
              message: created ? `${saved.fullName} was added as ${saved.id}.` : `${saved.fullName} was saved.`,
            });
          }}
        />
      ) : null}

      <ConfirmDialog
        visible={!!confirm}
        title="Deactivate cleaner"
        message={confirm ? deactivateMessage(confirm.cleaner.fullName, confirm.count) : ''}
        confirmLabel="Deactivate"
        busy={setActive.isPending}
        error={confirmError}
        onConfirm={() => void deactivate()}
        onCancel={() => setConfirm(null)}
        testID="deactivate-dialog"
      />
    </ScrollView>
  );
}
