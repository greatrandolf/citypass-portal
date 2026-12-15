import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

const PAGE = { width: '100%', maxWidth: 1180, alignSelf: 'center', minWidth: 0 } as const;

export const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: PAGE,
  header: { ...PAGE, gap: Spacing.md },
  headerText: { gap: Spacing.xs, minWidth: 0 },
  empty: { paddingVertical: Spacing.lg, textAlign: 'center' },
  emptyBlock: { alignItems: 'center', gap: Spacing.sm, paddingBottom: Spacing.lg },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm, minHeight: MinTouchTarget },
  skeletons: { gap: Spacing.sm, paddingTop: Spacing.sm },
  skeleton: { height: 80, borderRadius: Radius.lg },
  // Same widths as ReportRow's wide columns (+ the row's 1 px border and 16 px padding).
  tableHeader: { flexDirection: 'row', gap: Spacing.md, paddingHorizontal: Spacing.md + 1 },
  thTime: { width: 72 },
  thResult: { width: 130 },
  thVendor: { flex: 1.3, minWidth: 0 },
  thReporter: { flex: 1, minWidth: 0 },
  thNote: { flex: 1.4, minWidth: 0 },
  thPhoto: { width: 56 },
  thStatus: { width: 150 },
});
