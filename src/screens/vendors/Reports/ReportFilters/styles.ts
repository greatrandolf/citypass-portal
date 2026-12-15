import { StyleSheet } from 'react-native';

import { MinTouchTarget, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.smd },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: Spacing.smd },
  range: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, maxWidth: 520 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  button: { minHeight: MinTouchTarget },
  date: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, maxWidth: 260 },
  select: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
});
