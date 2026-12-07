import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  form: { gap: Spacing.md, minWidth: 0 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Spacing.sm },
  group: { gap: Spacing.sm },
  groupHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  days: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.sm, rowGap: Spacing.xs },
  day: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xxs, minWidth: 84 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
});
