import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.sm },
  frame: {
    width: '100%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  none: { minHeight: 160, gap: Spacing.sm, padding: Spacing.lg },
  center: { textAlign: 'center' },
  image: { width: '100%', height: '100%' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm, minHeight: MinTouchTarget },
  download: { alignSelf: 'flex-start', minHeight: MinTouchTarget },
});
