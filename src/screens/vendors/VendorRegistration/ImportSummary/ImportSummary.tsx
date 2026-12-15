import { useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import type { ImportBatchRef, ImportStopped, WorkbookImportResult } from '@/hooks/use-vendors';
import { useTheme } from '@/hooks/use-theme';
import type { SkippedRow } from '@/services/vendors';
import { describeBatch } from '@/utils/import-batches';

import { styles } from './styles';

/** Most entries listed per group when expanded. */
const MAX_LISTED = 100;

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** A skipped row the backend reported as a duplicate, with what it matched. */
export type DuplicateSkip = SkippedRow & { duplicateOf: NonNullable<SkippedRow['duplicateOf']> };

export function isDuplicateSkip(row: SkippedRow): row is DuplicateSkip {
  return !!row.duplicateOf;
}

/** "matches CEB-VND-… (Name)" for a stored vendor, or "matches row R in this file" (with its sheet). */
export function duplicateMatchText(row: DuplicateSkip): string {
  const match = row.duplicateOf;
  if (match.id) return `matches ${match.id} (${match.fullName})`;
  if (match.row === undefined) return `matches an earlier row in this file (${match.fullName})`;
  const sheet = match.sheet && match.sheet !== row.sheet ? `${match.sheet}, ` : '';
  return `matches ${sheet}row ${match.row} in this file`;
}

/** The backend's `BUSY_REASON` (import-vendors.ts): rows not reached before the contention deadline. */
export const BUSY_SKIP_REASON = 'Many vendors were being registered at the same time. Import this row again';

export function isBusySkip(row: SkippedRow): boolean {
  return row.reason === BUSY_SKIP_REASON;
}

export function importSummaryMessage(
  result: Pick<WorkbookImportResult, 'created' | 'skipped' | 'warnings' | 'associations'>,
): string {
  const duplicates = result.skipped.filter(isDuplicateSkip).length;
  const busy = result.skipped.filter(isBusySkip).length;
  const counts = [
    ...(duplicates > 0 ? [plural(duplicates, 'duplicate')] : []),
    ...(busy > 0 ? [`${busy} not imported — busy, import again`] : []),
  ];
  return (
    `Imported ${plural(result.created.length, 'vendor')} from ${plural(result.associations.length, 'association')}. ` +
    `Skipped ${plural(result.skipped.length, 'row')}${counts.length > 0 ? ` (${counts.join(', ')})` : ''}. ` +
    `${plural(result.warnings.length, 'warning')}.`
  );
}

/** Shown when a batched import stops at a failed batch (no automatic retry). */
export function importStoppedMessage(stop: Pick<ImportStopped, 'batch' | 'total' | 'percent'>): string {
  return (
    `Import stopped at ${stop.percent}% (batch ${stop.batch} of ${stop.total}). ` +
    'Rows already saved are kept — import the same file again to finish; saved rows are skipped as duplicates.'
  );
}

const BATCH_STATUS_TEXT: Record<ImportBatchRef['status'], string> = {
  imported: 'imported',
  failed: 'failed',
  'not-run': 'not run',
};

/** "Batch 2 of 5 (imported): Sheet3 rows 4–503". */
export function batchLines(batches: readonly ImportBatchRef[]): string[] {
  return batches.map((b, i) => `Batch ${i + 1} of ${batches.length} (${BATCH_STATUS_TEXT[b.status]}): ${describeBatch(b)}`);
}

export type ImportSummaryProps = {
  result: WorkbookImportResult | null;
  error: string | null;
  onDismiss: () => void;
  /** Previews a stored vendor (the one a duplicate row matched). */
  onViewVendor?: (id: string) => void;
};

/** Always-visible red list of rows skipped as duplicates (AC3/AC4). */
function DuplicateGroup({
  rows,
  color,
  onViewVendor,
}: {
  rows: DuplicateSkip[];
  /** The banner's text colour (header and notes); the rows themselves are red. */
  color: string;
  onViewVendor?: (id: string) => void;
}) {
  const theme = useTheme();
  if (rows.length === 0) return null;
  const fg = theme.onErrorContainer;
  return (
    <View style={styles.group} testID="import-duplicates">
      <Text accessibilityRole="header" style={[Typography.labelLg, { color }]}>
        Duplicates ({rows.length})
      </Text>
      <Text style={[Typography.labelMd, { color }]}>
        Not imported: these vendors are already registered.
      </Text>
      {rows.slice(0, MAX_LISTED).map((row) => {
        const matchId = row.duplicateOf.id;
        return (
          <View
            key={`${row.sheet}\u0000${row.row}`}
            testID={`import-duplicate-${row.sheet}-${row.row}`}
            style={[styles.duplicateRow, { backgroundColor: theme.errorContainer, borderLeftColor: theme.error }]}>
            <View style={styles.duplicateText}>
              <Text style={[Typography.labelLg, { color: fg }]}>
                Duplicate: {row.fullName ?? row.duplicateOf.fullName}
              </Text>
              <Text style={[Typography.labelMd, { color: fg }]}>
                {row.sheet}, row {row.row} · {duplicateMatchText(row)}
              </Text>
            </View>
            {matchId && onViewVendor ? (
              <Button
                label="View"
                variant="outline"
                size="sm"
                icon="visibility"
                accessibilityLabel={`View ${matchId}`}
                onPress={() => onViewVendor(matchId)}
                testID={`import-duplicate-view-${matchId}`}
              />
            ) : null}
          </View>
        );
      })}
      {rows.length > MAX_LISTED ? (
        <Text style={[Typography.labelMd, { color }]}>…and {rows.length - MAX_LISTED} more.</Text>
      ) : null}
    </View>
  );
}

function Group({ title, lines, color }: { title: string; lines: string[]; color: string }) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[Typography.labelLg, { color }]}>
        {title}
      </Text>
      {lines.slice(0, MAX_LISTED).map((line, i) => (
        <Text key={`${i}-${line}`} style={[Typography.labelMd, { color }]}>
          {line}
        </Text>
      ))}
      {lines.length > MAX_LISTED ? (
        <Text style={[Typography.labelMd, { color }]}>…and {lines.length - MAX_LISTED} more.</Text>
      ) : null}
    </View>
  );
}

export function ImportSummary({ result, error, onDismiss, onViewVendor }: ImportSummaryProps) {
  const theme = useTheme();
  // Expansion belongs to one result: a new import starts collapsed.
  const [expandedFor, setExpandedFor] = useState<WorkbookImportResult | null>(null);
  const expanded = !!result && expandedFor === result;
  if (error) {
    return <Banner variant="error" title="Import failed" message={error} onDismiss={onDismiss} testID="import-error" />;
  }
  if (!result) return null;
  const stopped = result.stopped ?? null;
  const variant = stopped ? 'error' : result.created.length > 0 ? 'success' : 'info';
  const color = stopped ? theme.onErrorContainer : result.created.length > 0 ? theme.onSuccessContainer : theme.onSurface;
  const batchList = batchLines(result.batches ?? []);
  const sheetLines = result.skippedSheets.map((s) => `${s.sheet}: ${s.reason}`);
  const duplicates = result.skipped.filter(isDuplicateSkip);
  const skippedLines = result.skipped
    .filter((s) => !isDuplicateSkip(s))
    .map((s) => `${s.sheet}, row ${s.row}: ${s.reason}`);
  const warningLines = result.warnings.map((w) => `${w.sheet}, row ${w.row}: ${w.message}`);
  const hasDetails = sheetLines.length + skippedLines.length + warningLines.length + batchList.length > 0;
  return (
    <Banner
      variant={variant}
      title={result.sourceName}
      message={importSummaryMessage(result)}
      onDismiss={onDismiss}
      testID="import-summary">
      {stopped ? (
        <View style={styles.group} testID="import-stopped">
          <Text style={[Typography.labelLg, { color }]}>{importStoppedMessage(stopped)}</Text>
          <Text style={[Typography.labelMd, { color }]} testID="import-stopped-reason">
            Batch {stopped.batch} failed: {stopped.reason}
          </Text>
        </View>
      ) : null}
      <DuplicateGroup rows={duplicates} color={color} onViewVendor={onViewVendor} />
      {hasDetails ? (
        <View style={styles.list}>
          <Button
            label={expanded ? 'Hide details' : 'Show details'}
            variant="outline"
            size="sm"
            icon="expand-more"
            onPress={() => setExpandedFor(expanded ? null : result)}
            style={styles.toggle}
            testID="import-details-toggle"
          />
          {expanded ? (
            <>
              <Group title="Batches" lines={batchList} color={color} />
              <Group title="Skipped sheets" lines={sheetLines} color={color} />
              <Group title="Skipped rows" lines={skippedLines} color={color} />
              <Group title="Warnings" lines={warningLines} color={color} />
            </>
          ) : null}
        </View>
      ) : null}
    </Banner>
  );
}
