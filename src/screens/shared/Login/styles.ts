import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.md },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  headerText: { alignItems: 'center', gap: Spacing.xxs },
  subtitle: { opacity: 0.85 },
  rule: { height: 6 },
  body: { padding: Spacing.lg },
  displayControl: { position: 'absolute' },
  footer: { marginTop: Spacing.lg, textAlign: 'center', maxWidth: 420 },
});
