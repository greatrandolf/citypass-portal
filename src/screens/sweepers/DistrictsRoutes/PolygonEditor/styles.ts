import type { CSSProperties } from 'react';
import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  region: { width: '100%', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1 },
  placeholder: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.lg },
  center: { textAlign: 'center' },
  error: { width: '100%', justifyContent: 'center', padding: Spacing.md },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});

/** DOM styles (web only). isolation keeps Leaflet's z-indices inside the editor (menus render above it). */
export const editorWrapperStyle: CSSProperties = { position: 'relative', zIndex: 0, isolation: 'isolate', width: '100%' };
export const editorContainerStyle: CSSProperties = { height: '100%', width: '100%' };
/** The fixed crosshair at the map centre (keyboard and touch users add points there). */
export const crosshairStyle: CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: 24,
  height: 24,
  marginLeft: -12,
  marginTop: -12,
  zIndex: 1000,
  pointerEvents: 'none',
};
export function overlayStyle(position: { right?: number; left?: number; bottom?: number; top?: number }): CSSProperties {
  return { position: 'absolute', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: Spacing.sm, ...position };
}
