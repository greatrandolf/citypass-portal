import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    padding: Spacing.xs,
    gap: Spacing.xs,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.smd,
    borderRadius: Radius.md,
  },
  list: { gap: Spacing.sm },
  listItem: {
    minHeight: MinTouchTarget + 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.smd,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  listText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  radio: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: Radius.full },
  disabled: { opacity: 0.6 },
});
