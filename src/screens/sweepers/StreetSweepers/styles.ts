import { Platform, StyleSheet } from 'react-native';

import { MaxContentWidth, MinTouchTarget, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md, minWidth: 0 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 320, gap: Spacing.xs, minWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, flexShrink: 1, minWidth: 0 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  districtSelect: { flexGrow: 0, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  emptyCard: { gap: Spacing.sm, alignItems: 'flex-start' },
  link: { textDecorationLine: 'underline', minHeight: MinTouchTarget, paddingVertical: Spacing.smd },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  stack: { gap: Spacing.md },
  left: { flex: 5, minWidth: 0 },
  right: { flex: 7, minWidth: 0, gap: Spacing.lg },
  // Web only: the map and card stay in view while a long roster scrolls (optional, not an AC).
  sticky: Platform.OS === 'web' ? { position: 'sticky', top: Spacing.md } : {},
  placeholder: { minHeight: 240, alignItems: 'center', justifyContent: 'center' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});
