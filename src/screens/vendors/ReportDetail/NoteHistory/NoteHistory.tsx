import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { InvestigationNote } from '@/services';
import { formatManilaDateTime } from '@/utils/dates';
import { transitionText } from '@/utils/report-labels';

import { styles } from './styles';

/** "Ana Test · Dec 08, 2026, 10:50 AM · New → Under investigation". */
export function noteHeading(note: InvestigationNote): string {
  return [note.byName || 'Unknown officer', formatManilaDateTime(note.at) ?? '', transitionText(note.from, note.to)].filter(Boolean).join(' · ');
}

/** The investigation history, newest first. Notes are plain text (never HTML). */
export function NoteHistory({ notes }: { notes: InvestigationNote[] }) {
  const theme = useTheme();
  return (
    <View style={styles.root} testID="note-history">
      <Text accessibilityRole="header" aria-level={2} style={[Typography.titleMd, { color: theme.onSurface }]}>
        History
      </Text>
      {notes.length === 0 ? (
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>No investigation notes yet.</Text>
      ) : (
        notes.map((note, i) => (
          <View key={`${note.at}-${i}`} style={[styles.item, { borderLeftColor: theme.outlineVariant }]} testID={`note-${i}`}>
            <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>{noteHeading(note)}</Text>
            {note.text ? <Text style={[Typography.bodyMd, { color: theme.onSurface }]}>{note.text}</Text> : null}
          </View>
        ))
      )}
    </View>
  );
}
