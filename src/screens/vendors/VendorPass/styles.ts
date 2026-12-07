import { StyleSheet } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.lg },
  header: { gap: Spacing.sm, alignItems: 'flex-start' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  column: { flex: 1, minWidth: 0, gap: Spacing.lg },
  /** Front + back of the ID card; wraps to one per row below two card widths. */
  cardPair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, alignItems: 'stretch' },
  cardSide: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, maxWidth: '100%' },
  /** The back fills the row's height so both sides line up when shown side by side. */
  cardBack: { flexGrow: 1 },
  qrBlock: { alignItems: 'center', gap: Spacing.smd },
  qrFrame: { padding: Spacing.smd, borderRadius: 8, borderWidth: 1 },
  qrPlaceholder: { alignItems: 'center', justifyContent: 'center', padding: Spacing.md },
  details: { gap: Spacing.md },
  personal: { gap: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1 },
  detailRow: { gap: Spacing.xxs },
  state: { alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
  centerText: { textAlign: 'center' },
});
