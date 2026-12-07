import { StyleSheet, type ViewStyle } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

/**
 * Web-only CSS (react-native-web passes it through): pins the queue header to the top of the page's
 * scroll view while rows scroll under it. React Native's style types have no `position: 'sticky'`.
 */
const stickyWeb = { position: 'sticky', top: 0, zIndex: 2 } as unknown as ViewStyle;

/**
 * Web only (Amendment C): an expanded row's summary pins under the sticky queue header, within its
 * own summary + editor block. `top` is set at render time from the measured header height.
 * zIndex sits just below the header's.
 */
const rowStickyWeb = { position: 'sticky', zIndex: 1 } as unknown as ViewStyle;

/**
 * Web only: `overflow: hidden` would make the table the sticky row's scroll container (so it never
 * sticks). `clip` still clips the rounded corners without creating a scroll container.
 */
const tableClipWeb = { overflow: 'clip' } as unknown as ViewStyle;

export const styles = StyleSheet.create({
  /** Two rows: title + filter, then the buttons + Search (Revision 3). */
  header: { gap: Spacing.smd },
  /** Title block left, association filter right-aligned at the title's height. */
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.md },
  /** Narrow screens: the filter drops to its own full-width line under the title block. */
  headerTopCompact: { flexDirection: 'column', alignItems: 'stretch', gap: Spacing.smd },
  headerText: { gap: Spacing.xxs, flexShrink: 0.5, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  table: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  /** The column header row sits in the sticky header; the table continues right under it. */
  tableUnderHead: { borderTopWidth: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingRight: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, paddingVertical: Spacing.smd },
  rowDivider: { borderTopWidth: 1 },
  /** Separates a pinned (expanded) row from the form scrolling under it. */
  rowPinned: { borderBottomWidth: 1 },
  colCheck: { width: 44 },
  colVendor: { flex: 2.2, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: Spacing.xs },
  colId: { flex: 1.8, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.xs },
  colExpiry: { flex: 1.3, minWidth: 0, paddingHorizontal: Spacing.xs },
  colAction: { flexShrink: 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 6, paddingLeft: Spacing.xs },
  headLabel: { paddingVertical: Spacing.smd },
  thumb: { width: 36, height: 36, borderRadius: Radius.sm, borderWidth: 1 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  editToggle: { width: 32, height: 32, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  /** The buttons, then Search filling the rest of the line. */
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  headerButtons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  search: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 },
  searchCompact: { flexGrow: 1, flexBasis: '100%' },
  /** The association filter, right of the title block: about a third of a wide card. */
  filter: { flexGrow: 0, flexShrink: 1, flexBasis: 360, minWidth: 200, maxWidth: 360 },
  filterCompact: { alignSelf: 'stretch', width: '100%' },
  /** Spacing lives in `stickyHeader` and `body` so the column header row meets the table. */
  cardRoot: { gap: 0 },
  /** Covers the card's top padding too, so a stuck header has room above the title. */
  stickyHeader: { gap: Spacing.md, marginTop: -Spacing.lg, paddingTop: Spacing.lg },
  /** Without the column header row, keep a gap above the body. */
  stickyHeaderPadded: { paddingBottom: Spacing.md },
  stickyWeb,
  rowStickyWeb,
  tableClipWeb,
  sentinel: { height: 1, marginBottom: -1 },
  body: { gap: Spacing.md },
  vendorText: { flex: 1, minWidth: 0 },
  card: { padding: Spacing.smd, gap: Spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, paddingLeft: 44 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', top: Spacing.lg, gap: Spacing.sm, paddingLeft: 44 },
  metaItem: { gap: 2 },
  selectAllRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  state: { alignItems: 'center', justifyContent: 'center', gap: Spacing.smd, padding: Spacing.lg },
  showMore: { alignSelf: 'center' },
  noMatchActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.sm },
});
