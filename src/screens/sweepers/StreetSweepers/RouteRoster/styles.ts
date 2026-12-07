import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { gap: Spacing.md, minWidth: 0 },
  headerText: { gap: Spacing.xxs, minWidth: 0 },
  list: { gap: Spacing.xs },
  row: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.sm,
    rowGap: Spacing.xxs,
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.smd,
    // Room for the selected row's 3 px accent bar, so rows do not shift when selected.
    paddingLeft: Spacing.smd - 3,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    borderRadius: Radius.md,
  },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: Spacing.smd, flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
  dot: { width: 12, height: 12, borderRadius: Radius.full },
  number: { width: 20, textAlign: 'right', fontVariant: ['tabular-nums'] },
  text: { flexShrink: 1, minWidth: 0, gap: Spacing.xxs },
  status: { flexShrink: 1, textAlign: 'right', marginLeft: 'auto' },
  empty: { paddingVertical: Spacing.lg, textAlign: 'center' },
  noMatch: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.lg },
});
