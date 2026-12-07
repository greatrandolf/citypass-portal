import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  full: { width: '100%' },
  half: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  section: { gap: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1 },
  retry: { alignSelf: 'flex-start' },
  fieldGroup: { gap: Spacing.xs },
  sectionHeading: { gap: Spacing.xxs },
});
