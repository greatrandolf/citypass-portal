import { StyleSheet } from 'react-native';

import { MinTouchTarget, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.smd },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  button: { minHeight: MinTouchTarget },
});
