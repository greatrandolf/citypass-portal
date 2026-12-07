import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.lg,
    minWidth: 0,
  },
  main: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: Spacing.xs },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  name: { flexShrink: 1 },
  email: { flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  device: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, flexShrink: 1, minWidth: 0 },
});
