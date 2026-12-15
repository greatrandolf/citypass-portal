import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.smd },
  item: { gap: Spacing.xs, borderLeftWidth: 3, paddingLeft: Spacing.smd },
});
