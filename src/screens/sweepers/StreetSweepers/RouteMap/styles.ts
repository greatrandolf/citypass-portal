import type { CSSProperties } from 'react';
import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

import type { ZoomControlLayout } from './map-style';

export const styles = StyleSheet.create({
  region: { width: '100%', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1 },
  placeholder: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  center: { textAlign: 'center' },
  error: { width: '100%', justifyContent: 'center', padding: Spacing.md },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});

/**
 * DOM styles for the Leaflet map (web only). position + z-index + isolation keep Leaflet's pane and
 * control z-indices (400-1000) inside the map, so the account menu and nav sheet render above it.
 */
export const mapWrapperStyle: CSSProperties = { position: 'relative', zIndex: 0, isolation: 'isolate', width: '100%' };
export const mapContainerStyle: CSSProperties = { height: '100%', width: '100%' };
/** The zoom button column; its insets come from `zoomControlLayout(mapWidth)` (compact on narrow maps). */
export function zoomOverlayStyle({ right, bottom, gap }: ZoomControlLayout): CSSProperties {
  return { position: 'absolute', right, bottom, zIndex: 1000, display: 'flex', flexDirection: 'column', gap };
}
