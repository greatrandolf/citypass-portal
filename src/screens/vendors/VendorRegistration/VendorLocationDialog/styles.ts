import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  content: { gap: Spacing.lg },
  /** Map and photo side by side (window ≥ 900 px). */
  panesRow: { flexDirection: 'row', gap: Spacing.md, alignItems: 'stretch' },
  /** Stacked on narrow widths. */
  panesColumn: { flexDirection: 'column', gap: Spacing.md },
  paneSlot: { flex: 1, minWidth: 0 },
  pane: { width: '100%', borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  centered: { alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  image: { width: '100%', height: '100%' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
  state: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  noPin: { borderRadius: Radius.lg, borderWidth: 1, paddingHorizontal: Spacing.lg },
  details: { gap: Spacing.sm },
  detailsHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  detailsTitle: { gap: Spacing.xs, flexShrink: 1 },
  detailsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.md, rowGap: Spacing.xs },
  badgeInRow: { alignSelf: 'center' },
  inlineAction: { alignSelf: 'center' },
  mono: { fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  /** Visually hidden, still read by screen readers (the live region). */
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
