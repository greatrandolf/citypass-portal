import { Platform, StyleSheet, type TextStyle } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.md, minWidth: 0 },
  // The background is set from Colors.light.qrLight (white in every theme) in the component.
  qrFrame: { alignSelf: 'center', padding: Spacing.sm, borderWidth: 1, borderRadius: Radius.md },
  linkBox: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.smd, minWidth: 0 },
  // The URL has no spaces: let the browser break it anywhere so it never overflows at 320 px.
  // `wordBreak` is a react-native-web style missing from React Native's TextStyle type.
  link: { flexShrink: 1, ...(Platform.OS === 'web' ? ({ wordBreak: 'break-all' } as unknown as TextStyle) : null) },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.smd },
});
