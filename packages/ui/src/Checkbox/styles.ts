import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius } from '@/constants/theme';

export const styles = StyleSheet.create({
  hit: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: Radius.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
