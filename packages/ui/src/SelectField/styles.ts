import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

/** Height of one option row (see `option`). */
const OPTION_HEIGHT = MinTouchTarget + 4;
export const OPTION_LIST_MAX_HEIGHT = Math.round(OPTION_HEIGHT * 7.5);

export const styles = StyleSheet.create({
  root: { gap: 6, minWidth: 0 },
  trigger: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  value: { flex: 1, minWidth: 0 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  sheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    overflow: 'hidden',
    /** Never taller than the backdrop's padded area; the option list shrinks and scrolls instead. */
    maxHeight: '100%',
  },
  /** About 7.5 rows: a half-visible last row shows that the list scrolls. */
  optionList: { flexGrow: 0, flexShrink: 1, maxHeight: OPTION_LIST_MAX_HEIGHT },
  sheetTitle: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  option: {
    minHeight: MinTouchTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.smd,
  },
  optionText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  message: { paddingHorizontal: Spacing.xxs },
});
