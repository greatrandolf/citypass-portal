import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing, Typography } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: 6, minWidth: 0 },
  message: { paddingHorizontal: Spacing.xxs },
  /** Web: the date input plus the Clear button on one row. */
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  inputCell: { flex: 1, minWidth: 0 },
  /** Text button: 44 px touch target, no border. */
  clear: {
    minHeight: MinTouchTarget,
    minWidth: MinTouchTarget,
    paddingHorizontal: Spacing.smd,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  /** Native: the Clear button sits under the text field, at its end. */
  clearNative: { alignSelf: 'flex-end' },
});

/**
 * CSS for the web `<input type="date">` (a DOM element, so not a React Native style). Mirrors
 * `TextField`: same height, radius, padding and body type. Colours are added per theme.
 */
export const webInputBase = {
  boxSizing: 'border-box',
  display: 'block',
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  minHeight: MinTouchTarget,
  margin: 0,
  padding: '10px 14px',
  borderRadius: Radius.md,
  borderWidth: 1,
  borderStyle: 'solid',
  fontFamily: Typography.bodyMd.fontFamily,
  fontSize: Typography.bodyMd.fontSize,
  lineHeight: `${Typography.bodyMd.lineHeight}px`,
  letterSpacing: Typography.bodyMd.letterSpacing,
  // The focus ring is drawn with box-shadow (as in TextField), not the global outline.
  outline: 'none',
} as const;
