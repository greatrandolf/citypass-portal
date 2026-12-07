import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: Spacing.lg },
  header: { gap: Spacing.sm },
  sectionHeader: { gap: Spacing.xs },
  body: { gap: Spacing.lg },
  bodyWide: { flexDirection: 'row', alignItems: 'flex-start' },
  options: { flex: 1, minWidth: 0 },
  previewColumn: { gap: Spacing.sm, flexShrink: 0, maxWidth: 240 },
  loading: { alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  preview: {
    width: 220,
    height: 140,
    flexDirection: 'row',
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewSidebar: { width: 56, padding: Spacing.sm, gap: Spacing.sm, borderRightWidth: 1 },
  previewNavActive: { height: 14, borderRadius: Radius.sm },
  previewMain: { flex: 1 },
  previewTopBar: { height: 20, borderBottomWidth: 1 },
  previewCard: { margin: Spacing.sm, padding: Spacing.sm, gap: Spacing.sm, borderRadius: Radius.md, borderWidth: 1 },
  previewTitle: { height: 8, width: '70%', borderRadius: Radius.sm },
  previewLine: { height: 6, borderRadius: Radius.sm, opacity: 0.6 },
  previewButton: { height: 14, width: 48, borderRadius: Radius.sm },
});
