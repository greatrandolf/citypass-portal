import { StyleSheet } from 'react-native';

import { Radius } from '@/constants/theme';

export const THUMB_SIZE = 56;

export const styles = StyleSheet.create({
  frame: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  placeholder: { textAlign: 'center', paddingHorizontal: 2 },
});
