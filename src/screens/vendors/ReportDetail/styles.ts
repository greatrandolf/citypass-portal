import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: 1180, alignSelf: 'center', gap: Spacing.md, minWidth: 0 },
  back: { alignSelf: 'flex-start', minHeight: MinTouchTarget },
  state: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.xl },
  center: { textAlign: 'center' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm, minHeight: MinTouchTarget },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  photoColumn: { flex: 1, minWidth: 0 },
  detailColumn: { flex: 1, minWidth: 0, gap: Spacing.md },
  stack: { gap: Spacing.md, minWidth: 0 },
  card: { gap: Spacing.smd },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.smd },
  resultIcon: { width: 44, height: 44, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  resultText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  rowLabel: { width: 120, paddingTop: 2 },
  rowValue: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0 },
  checks: { gap: Spacing.xxs },
  vendor: { gap: Spacing.xs, alignItems: 'flex-start' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  inlineButton: { minHeight: MinTouchTarget },
});
