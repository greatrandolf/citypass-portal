import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { padding: Spacing.mdl, gap: Spacing.lg },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  brandText: { flexShrink: 1 },
  group: { gap: 6 },
  subGroup: { gap: Spacing.xs, paddingTop: Spacing.md, borderTopWidth: 1 },
  groupLabel: { paddingHorizontal: Spacing.smd, paddingVertical: Spacing.xs, textTransform: 'uppercase', letterSpacing: 1 },
  moduleItem: {
    minHeight: MinTouchTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.smd,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  moduleText: { flex: 1, minWidth: 0 },
  comingSoon: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.sm,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  subItem: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.smd,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
  },
  subItemText: { flex: 1, minWidth: 0 },
  disabled: { opacity: 0.7 },
});
