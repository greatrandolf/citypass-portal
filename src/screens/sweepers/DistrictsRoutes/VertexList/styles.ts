import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.sm, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  tools: { flexDirection: 'row', gap: Spacing.sm },
  list: { gap: Spacing.xs },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    paddingLeft: Spacing.smd,
    paddingVertical: Spacing.xxs,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  rowText: { flexShrink: 1, minWidth: 0 },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: Spacing.sm },
  addField: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  addButton: { marginTop: 24 },
});
