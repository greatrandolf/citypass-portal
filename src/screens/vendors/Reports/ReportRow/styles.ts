import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Radius.lg,
    marginTop: Spacing.sm,
  },
  compact: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.smd, padding: Spacing.smd },
  wide: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md },
  body: { flex: 1, minWidth: 0, gap: Spacing.xs },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  result: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minWidth: 0 },
  colTime: { width: 72 },
  colResult: { width: 130 },
  colVendor: { flex: 1.3, minWidth: 0 },
  colReporter: { flex: 1, minWidth: 0 },
  colNote: { flex: 1.4, minWidth: 0 },
  colStatus: { width: 150, alignItems: 'flex-start' },
});
