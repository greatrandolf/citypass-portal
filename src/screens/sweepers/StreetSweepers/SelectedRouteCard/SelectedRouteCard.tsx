import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Typography } from '@/constants/theme';
import { useEndAssignment } from '@/hooks/use-sweepers';
import { useTheme } from '@/hooks/use-theme';
import { SweepersError, SWEEPERS_ERROR_MESSAGES, type Assignment, type Cleaner } from '@/services';
import { formatDays, formatShift } from '@/utils/sweeper-schedule';

import { AssignmentDialog } from '../AssignmentDialog';
import type { RouteView } from '../route-views';
import { styles } from './styles';

export const NO_ASSIGNMENTS_TEXT = 'No cleaner is assigned to this route.';

/** "Mon–Fri · 4:00–8:00 AM" */
export const scheduleText = (a: Assignment) => `${formatDays(a.daysOfWeek)} · ${formatShift(a.startMinute, a.endMinute)}`;
/** "From 2026-12-07" or "From 2026-12-07 until 2026-12-31" */
export const datesText = (a: Assignment) => `From ${a.startDate}${a.endDate ? ` until ${a.endDate}` : ''}`;

export type SelectedRouteCardProps = {
  view: RouteView;
  /** Every cleaner (names for the assignment list; the active ones for the dialog). */
  cleaners: readonly Cleaner[];
  /** Manila today. */
  today: string;
};

type Notice = { variant: 'success' | 'error'; message: string };

/**
 * The selected route: number, label, street, status, and its active assignments with **End**
 * (confirmed). **Assign cleaner** opens the assignment dialog. Print and Verify stay disabled (v1).
 */
export function SelectedRouteCard({ view, cleaners, today }: SelectedRouteCardProps) {
  const theme = useTheme();
  const endAssignment = useEndAssignment();
  const { route, status, statusText, assignments } = view;
  const byId = useMemo(() => new Map(cleaners.map((c) => [c.id, c])), [cleaners]);
  const [assigning, setAssigning] = useState(false);
  const [ending, setEnding] = useState<Assignment | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const nameOf = (id: string) => byId.get(id)?.fullName ?? id;
  const checkedIn = status.kind === 'checked-in';

  const confirmEnd = async () => {
    if (!ending) return;
    setEndError(null);
    try {
      await endAssignment.mutateAsync(ending.id);
      setNotice({ variant: 'success', message: `${nameOf(ending.cleanerId)} is no longer assigned to Route ${route.number}.` });
      setEnding(null);
    } catch (e) {
      setEndError(e instanceof SweepersError ? e.message : SWEEPERS_ERROR_MESSAGES.unknown);
    }
  };

  return (
    <Card style={styles.card} testID="selected-route-card">
      <View style={styles.header}>
        <View style={styles.text}>
          <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
            {`Route #${route.number} • ${route.label}`}
          </Text>
          {route.street ? <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{route.street}</Text> : null}
        </View>
        <Badge label={statusText} variant={checkedIn ? 'success' : 'neutral'} accessibilityLabel={`Status: ${statusText}`} testID="selected-route-status" />
      </View>

      {notice ? <Banner variant={notice.variant} message={notice.message} onDismiss={() => setNotice(null)} testID="route-notice" /> : null}

      <View style={styles.section}>
        <Text accessibilityRole="header" aria-level={3} style={[Typography.titleMd, { color: theme.onSurface }]}>
          Assignments
        </Text>
        {assignments.length === 0 ? (
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID="no-assignments">
            {NO_ASSIGNMENTS_TEXT}
          </Text>
        ) : (
          <View style={styles.list}>
            {assignments.map((a) => (
              <View key={a.id} style={[styles.item, { borderColor: theme.outlineVariant }]} testID={`assignment-${a.id}`}>
                <View style={styles.itemText}>
                  <Text style={[Typography.labelLg, { color: theme.onSurface }]}>{nameOf(a.cleanerId)}</Text>
                  <Text style={[Typography.monoSm, { color: theme.onSurfaceVariant }]}>{a.cleanerId}</Text>
                  <Text style={[Typography.bodyMd, { color: theme.onSurface }]}>{scheduleText(a)}</Text>
                  <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{datesText(a)}</Text>
                </View>
                <Button
                  label="End"
                  variant="outline"
                  icon="close"
                  accessibilityLabel={`End assignment of ${nameOf(a.cleanerId)}`}
                  onPress={() => {
                    setEndError(null);
                    setEnding(a);
                  }}
                  testID={`end-${a.id}`}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <Button label="Assign cleaner" icon="person-add" onPress={() => setAssigning(true)} testID="assign-cleaner" />
        <Button label="Print Sweeper ID" variant="outline" icon="print" disabled accessibilityLabel="Print Sweeper ID, coming soon" />
        <Button label="Verify QR" variant="outline" icon="qr-code-scanner" disabled accessibilityLabel="Verify QR, coming soon" />
      </View>

      {assigning ? (
        <AssignmentDialog
          route={route}
          cleaners={cleaners}
          today={today}
          onClose={() => setAssigning(false)}
          onSaved={(a) => {
            setAssigning(false);
            setNotice({ variant: 'success', message: `${nameOf(a.cleanerId)} was assigned to Route ${route.number}.` });
          }}
        />
      ) : null}

      <ConfirmDialog
        visible={!!ending}
        title="End assignment"
        message={
          ending
            ? `End ${nameOf(ending.cleanerId)}'s assignment to Route ${route.number} (${scheduleText(ending)})? It stops now; the record is kept.`
            : ''
        }
        confirmLabel="End assignment"
        busy={endAssignment.isPending}
        error={endError}
        onConfirm={() => void confirmEnd()}
        onCancel={() => setEnding(null)}
        testID="end-dialog"
      />
    </Card>
  );
}
