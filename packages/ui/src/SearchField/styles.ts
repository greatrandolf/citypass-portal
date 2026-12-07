import { Platform, StyleSheet } from 'react-native';

import { MinTouchTarget, Radius } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingLeft: 12,
    gap: 8,
    minWidth: 0,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: MinTouchTarget - 2,
    paddingVertical: 10,
    // The web focus ring is drawn on the row border instead.
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : null),
  },
  clear: {
    width: MinTouchTarget,
    height: MinTouchTarget - 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  /** Keeps the input's right padding when there is no clear button. */
  spacer: { width: 12 },
});
