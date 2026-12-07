import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { gap: Spacing.md, minWidth: 0 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Spacing.sm },
});
