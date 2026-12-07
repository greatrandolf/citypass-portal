import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { gap: Spacing.md, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.sm },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: Spacing.xxs },
  section: { gap: Spacing.sm },
  list: { gap: Spacing.sm },
  item: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    padding: Spacing.smd,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  itemText: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: Spacing.xxs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
