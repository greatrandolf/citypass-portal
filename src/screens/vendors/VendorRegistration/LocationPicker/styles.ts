import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  region: { width: '100%', borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1 },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.lg },
});
