import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: 1040, alignSelf: 'center', gap: Spacing.md, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md },
  headerAction: { alignItems: 'flex-end', gap: Spacing.xxs },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: Spacing.xs, minWidth: 0 },
  list: { gap: Spacing.smd },
  state: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.xl },
  stateBox: { gap: Spacing.md, alignItems: 'flex-start' },
  center: { textAlign: 'center' },
  dialogFooter: { flexDirection: 'row', justifyContent: 'flex-end' },
});
