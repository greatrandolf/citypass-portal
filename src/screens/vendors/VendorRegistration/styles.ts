import { StyleSheet, type ViewStyle } from 'react-native';

import { MaxContentWidth, Shadows, Spacing } from '@/constants/theme';

/**
 * Web-only CSS (react-native-web passes it through): keeps the preview pinned inside the page's
 * scroll view and lets it scroll internally when taller than the viewport. React Native's style
 * types do not include `position: 'sticky'` or `overflowY`, hence the cast.
 */
const stickyWeb = {
  position: 'sticky',
  top: Spacing.xs,
  alignSelf: 'flex-start',
  overflowY: 'auto',
} as unknown as ViewStyle;

/** Above the queue's sticky header (`zIndex: 2`) and its sticky rows. */
export const TOAST_HOST_Z_INDEX = 10;

export const styles = StyleSheet.create({
  /** Screen root: the scroll view plus the floating toast host over it. */
  screen: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.lg },
  pageHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md },
  pageTitle: { gap: Spacing.xs, flexShrink: 1, minWidth: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  /** Below the breakpoint: preview above the queue, spaced like the page. */
  stacked: { gap: Spacing.lg },
  /** The queue with the import progress bar above it while importing. */
  queueStack: { gap: Spacing.md },
  /** Queue: the wider, left column. */
  queueColumn: { flex: 3, minWidth: 0 },
  previewColumn: { flex: 2, minWidth: 0 },
  stickyWeb,
  /**
   * Floats the save toast at the top of the scroll viewport (just under the shell's top bar, which
   * already applied the safe-area inset). `box-none` (as a style; the prop is deprecated) lets
   * clicks in the gutters beside the toast reach the content underneath.
   */
  toastHost: {
    position: 'absolute',
    top: Spacing.sm,
    left: 0,
    right: 0,
    zIndex: TOAST_HOST_Z_INDEX,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  /** Gutters match the page content padding (`content` / `contentCompact`). */
  toastHostWide: { paddingHorizontal: Spacing.lg },
  toastHostCompact: { paddingHorizontal: Spacing.md },
  /** Wrappers that only position the toast: clicks pass through them to the content beneath. */
  toastPassThrough: { pointerEvents: 'box-none' },
  /** The toast fills its grid cell, which matches the queue table's width. */
  toast: { width: '100%', maxWidth: MaxContentWidth, boxShadow: Shadows.card },
});
