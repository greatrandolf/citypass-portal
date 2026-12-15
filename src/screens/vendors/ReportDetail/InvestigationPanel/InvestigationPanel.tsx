import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { TextField } from '@packages/ui/TextField';

import { Typography } from '@/constants/theme';
import { useUpdateReport } from '@/hooks/use-reports';
import { useTheme } from '@/hooks/use-theme';
import { ReportError, REPORT_ERROR_MESSAGES, type InvestigationStatus, type ReportDetail } from '@/services';
import { INVESTIGATION_CONTENT, investigationActions } from '@/utils/report-labels';

import { styles } from './styles';

export const INVESTIGATION_NOTE_MAX = 1000;
export const RESOLVE_NEEDS_NOTE = 'Add a note to resolve this report.';

/** What a save does: a status change (with an optional note), or a note on its own. */
type Pending = InvestigationStatus | 'note';

/**
 * The investigation workflow of one report (D4): New → Under investigation → Resolved, Reopen,
 * and officer notes (at most 1000 characters). Resolving needs a note. One request at a time: a
 * double click sends one save. On an error the typed note is kept.
 */
export function InvestigationPanel({ report }: { report: ReportDetail }) {
  const theme = useTheme();
  const update = useUpdateReport();
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const inFlight = useRef(false);

  const current = report.investigation.status;
  const content = INVESTIGATION_CONTENT[current];
  const actions = investigationActions(current);
  const trimmed = note.trim();
  const tooLong = trimmed.length > INVESTIGATION_NOTE_MAX;
  const busy = pending !== null;

  const save = async (what: Pending) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(what);
    setError(null);
    setSaved(null);
    try {
      await update.mutateAsync({
        scanId: report.scanId,
        input: what === 'note' ? { note: trimmed } : { status: what, ...(trimmed ? { note: trimmed } : {}) },
      });
      setNote('');
      setSaved(what === 'note' ? 'Note added.' : `Marked ${INVESTIGATION_CONTENT[what].label.toLowerCase()}.`);
    } catch (e) {
      setError(e instanceof ReportError ? e.message : REPORT_ERROR_MESSAGES.unknown);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };

  const resolveAvailable = actions.some((a) => a.to === 'resolved');

  return (
    <View style={styles.root} testID="investigation-panel">
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" aria-level={2} style={[Typography.titleMd, { color: theme.onSurface }]}>
          Investigation
        </Text>
        <Badge label={content.label} variant={content.badge} accessibilityLabel={`Investigation status: ${content.label}`} testID="investigation-status" />
      </View>

      {error ? <Banner variant="error" message={error} onDismiss={() => setError(null)} testID="investigation-error" /> : null}
      {saved ? <Banner variant="success" message={saved} onDismiss={() => setSaved(null)} testID="investigation-saved" /> : null}

      <TextField
        label="Investigation note"
        value={note}
        onChangeText={setNote}
        multiline
        numberOfLines={4}
        maxLength={INVESTIGATION_NOTE_MAX}
        placeholder="What was checked, who was contacted, the outcome…"
        error={tooLong ? `The note must be ${INVESTIGATION_NOTE_MAX} characters or fewer.` : undefined}
        helperText={`${note.length}/${INVESTIGATION_NOTE_MAX} characters`}
        editable={!busy}
        testID="investigation-note"
      />

      <View style={styles.actions}>
        {actions.map((action) => {
          const needsNote = action.to === 'resolved' && !trimmed;
          return (
            <Button
              key={action.to}
              label={action.label}
              loadingLabel="Saving…"
              loading={pending === action.to}
              disabled={(busy && pending !== action.to) || needsNote || tooLong}
              variant={action.to === 'resolved' ? 'primary' : 'outline'}
              icon={action.to === 'resolved' ? 'check-circle' : action.to === 'investigating' && current === 'resolved' ? 'undo' : 'search'}
              accessibilityHint={needsNote ? RESOLVE_NEEDS_NOTE : undefined}
              onPress={() => void save(action.to)}
              testID={`investigation-${action.to}`}
              style={styles.button}
            />
          );
        })}
        <Button
          label="Add note"
          loadingLabel="Saving…"
          loading={pending === 'note'}
          disabled={(busy && pending !== 'note') || !trimmed || tooLong}
          variant="secondary"
          icon="edit"
          onPress={() => void save('note')}
          testID="investigation-add-note"
          style={styles.button}
        />
      </View>
      {resolveAvailable && !trimmed ? (
        <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]} testID="investigation-resolve-help">
          {RESOLVE_NEEDS_NOTE}
        </Text>
      ) : null}
    </View>
  );
}
