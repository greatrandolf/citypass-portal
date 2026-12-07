import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    gap: Spacing.mdl,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  column: { flexDirection: 'column', alignItems: 'flex-start' },
  photo: { width: 96, height: 96, borderRadius: Radius.md, borderWidth: 1 },
  body: { flex: 1, minWidth: 0, gap: Spacing.sm, alignSelf: 'stretch' },
  text: { gap: Spacing.xxs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.smd, paddingTop: Spacing.xs },
});
