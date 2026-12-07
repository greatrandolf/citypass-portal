import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { gap: Spacing.md, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.md },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: Spacing.xxs, minWidth: 0 },
  toggle: { minWidth: 200 },
});
