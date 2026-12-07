import { Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Cleaner } from '@/services/sweepers';

import { styles } from './styles';

export type CleanerRowProps = {
  cleaner: Cleaner;
  summary: string;
  more: string | null;
  onEdit: () => void;
  onToggleActive: () => void;
};

/** One cleaner: ID, name, status badge, assignment summary, and Edit + Deactivate / Reactivate (no delete). */
export function CleanerRow({ cleaner, summary, more, onEdit, onToggleActive }: CleanerRowProps) {
  const theme = useTheme();
  const active = cleaner.status === 'active';
  return (
    <Card style={styles.card} testID={`cleaner-row-${cleaner.id}`}>
      <View style={styles.main}>
        <View style={styles.idRow}>
          <Text style={[Typography.monoMd, { color: theme.primary }]}>{cleaner.id}</Text>
          <Badge label={active ? 'Active' : 'Inactive'} variant={active ? 'success' : 'neutral'} />
        </View>
        <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{cleaner.fullName}</Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID={`cleaner-summary-${cleaner.id}`}>
          {more ? `${summary} ${more}` : summary}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label="Edit" variant="outline" icon="edit" accessibilityLabel={`Edit ${cleaner.fullName}`} onPress={onEdit} />
        <Button
          label={active ? 'Deactivate' : 'Reactivate'}
          variant={active ? 'text' : 'tonal'}
          icon={active ? 'person-off' : 'person-check'}
          accessibilityLabel={`${active ? 'Deactivate' : 'Reactivate'} ${cleaner.fullName}`}
          onPress={onToggleActive}
        />
      </View>
    </Card>
  );
}
