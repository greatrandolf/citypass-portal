import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  overlayFull: { padding: 0, alignItems: 'stretch', justifyContent: 'flex-start' },
  backdrop: { ...StyleSheet.absoluteFill },
  surface: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '100%',
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  surfaceFull: { flex: 1, maxWidth: '100%', borderRadius: 0, borderWidth: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  headerCompact: { paddingLeft: Spacing.md },
  title: { flexShrink: 1, minWidth: 0 },
  close: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  scroll: { flexShrink: 1 },
  /** Body and aside side by side; shrinks with the panel so neither pane overflows it. */
  row: { flexDirection: 'row', flexShrink: 1, minHeight: 0 },
  scrollInRow: { flex: 1, minWidth: 0, minHeight: 0 },
  /** `flexGrow: 0`: react-native-web's ScrollView defaults to `flexGrow: 1`, which split the free space with the body. */
  aside: { flexGrow: 0, flexShrink: 0, minHeight: 0, borderLeftWidth: 1 },
  asideBody: { padding: Spacing.lg, gap: Spacing.lg },
  body: { padding: Spacing.lg, gap: Spacing.lg },
  bodyCompact: { padding: Spacing.md, gap: Spacing.md },
  footer: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.smd, borderTopWidth: 1, gap: Spacing.sm },
});
