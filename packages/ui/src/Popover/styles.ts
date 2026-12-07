import { StyleSheet } from 'react-native';

import { Radius, Shadows } from '@/constants/theme';

export const styles = StyleSheet.create({
  overlay: { flex: 1 },
  // Rendered after the panel (so the web focus trap never lands on it); the panel sits above it.
  backdrop: { ...StyleSheet.absoluteFill },
  panel: {
    position: 'absolute',
    zIndex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    boxShadow: Shadows.card,
  },
});
