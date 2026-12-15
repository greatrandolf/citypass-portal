import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.lg },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.smd,
  },
  headerText: { flexShrink: 1, minWidth: 0 },
  idPreview: { alignItems: 'flex-end', gap: Spacing.xs },
  idChip: {
    paddingHorizontal: Spacing.smd,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.smd,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  footerNote: { flexShrink: 1, flexBasis: 200, flexGrow: 1 },
  footerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.smd },
});
