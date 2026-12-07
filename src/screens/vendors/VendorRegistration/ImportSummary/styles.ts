import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  list: { gap: Spacing.sm, paddingTop: Spacing.xs },
  toggle: { alignSelf: 'flex-start' },
  group: { gap: Spacing.xxs },
  duplicateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderLeftWidth: 4,
    borderRadius: Radius.sm,
  },
  // Text takes the row and wraps; the View button drops below it when there is no room (320 px).
  duplicateText: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, gap: Spacing.xxs },
});
