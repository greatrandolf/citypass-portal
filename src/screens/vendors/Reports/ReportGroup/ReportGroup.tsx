import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type ReportGroupProps = { title: string; count: number };

/** Day header of the log ("Today", "Yesterday", "Tue, Dec 1, 2026"). */
export function ReportGroup({ title, count }: ReportGroupProps) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.surface, borderBottomColor: theme.outlineVariant }]} testID={`report-group-${title}`}>
      <Text accessibilityRole="header" aria-level={2} style={[Typography.titleMd, { color: theme.onSurface }]}>
        {title}
      </Text>
      <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{`${count} ${count === 1 ? 'report' : 'reports'}`}</Text>
    </View>
  );
}
