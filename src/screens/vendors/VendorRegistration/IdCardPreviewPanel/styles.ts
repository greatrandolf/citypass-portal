import { StyleSheet } from 'react-native';

import { MinTouchTarget, Spacing } from '@/constants/theme';

/** How far the floating flip button reaches down into the card, in px. */
export const FLIP_BUTTON_INSET = 60;

export const styles = StyleSheet.create({
  root: { gap: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.sm },
  headerText: { gap: Spacing.xxs, flexShrink: 1, flexGrow: 1, flexBasis: 0, minWidth: 0, alignItems: 'flex-start' },
  subtitle: { marginBottom: Spacing.xs },
  /** Icon actions stay on the title row at every width; the title wraps instead. */
  actions: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, flexShrink: 0 },
  /**
   * The card's own box (same width and centring as the card: full width up to 420 px), so the
   * floating flip button below is anchored to the card's corner, not the panel's.
   */
  stack: { position: 'relative', width: '100%', maxWidth: 420, alignSelf: 'center' },
  /** Card click target (pointer shortcut) holding both stacked sides. */
  sides: { position: 'relative' },
  /**
   * Round flip button sitting inside the card's top-right corner; fixed colours. A sibling of the
   * faces (never rotates or clips with them). Fully within the card's box: its right edge is
   * FLIP_BUTTON_INSET / 4 px in from the card's right edge, and its bottom edge is
   * FLIP_BUTTON_INSET px below the card's top edge (so its top edge is
   * FLIP_BUTTON_INSET - MinTouchTarget px below it). No overhang past the card.
   */
  flipButton: {
    position: 'absolute',
    top: FLIP_BUTTON_INSET - MinTouchTarget,
    right: FLIP_BUTTON_INSET / 4,
    zIndex: 1,
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: MinTouchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
  },
  /** Hovered / pressed: slightly darker. */
  flipButtonActive: { backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  /** Either side: the turned-away face is not drawn. */
  face: { backfaceVisibility: 'hidden' },
  /** The inactive card side: laid out over the active one (so it can be measured); its opacity is animated. */
  hiddenFace: { position: 'absolute', top: 0, left: 0, right: 0 },
});
