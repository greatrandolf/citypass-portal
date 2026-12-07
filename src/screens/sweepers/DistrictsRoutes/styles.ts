import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md, minWidth: 0 },
  headerText: { gap: Spacing.xs, minWidth: 0 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: Spacing.md },
  toolbarButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  districtSelect: { flexGrow: 0, flexShrink: 1, flexBasis: 260, minWidth: 0 },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  stack: { gap: Spacing.md },
  left: { flex: 4, minWidth: 0 },
  right: { flex: 8, minWidth: 0 },
  listCard: { gap: Spacing.md, minWidth: 0 },
  listHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  listTitle: { flexShrink: 1 },
  list: { gap: Spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.smd,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  number: { width: 20, textAlign: 'right', fontVariant: ['tabular-nums'] },
  rowText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  hint: { minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  state: { alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  empty: { paddingVertical: Spacing.lg, textAlign: 'center' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});
