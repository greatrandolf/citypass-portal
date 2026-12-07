import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center' },
  labelHit: { flex: 1, minWidth: 0, paddingVertical: Spacing.sm },
  children: { paddingLeft: Spacing.lg },
  group: { marginTop: Spacing.xs },
  hint: { paddingLeft: Spacing.xl, paddingBottom: Spacing.xs },
});
