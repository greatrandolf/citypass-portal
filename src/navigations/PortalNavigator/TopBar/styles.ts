import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    borderBottomWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.smd,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  compact: { paddingHorizontal: Spacing.md },
  breadcrumb: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm, flexShrink: 1, minWidth: 0 },
  // flexShrink lets the row narrow to the line on phones so its buttons wrap (RN-web defaults it to 0).
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.smd, flexShrink: 1 },
  // Wide: keeps the account menu at the right end even when the bar or the row wraps (1024-1440 px).
  actionsWide: { justifyContent: 'flex-end', marginLeft: 'auto' },
});
