import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: 1040, alignSelf: 'center', gap: Spacing.md, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: Spacing.xs, minWidth: 0 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: Spacing.md },
  search: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  segmented: { flexGrow: 0, minWidth: 240 },
  list: { gap: Spacing.smd },
  state: { alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  empty: { paddingVertical: Spacing.lg, textAlign: 'center' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});
