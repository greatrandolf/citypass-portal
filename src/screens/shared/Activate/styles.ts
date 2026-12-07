import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  card: { width: '100%', maxWidth: 460, borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  header: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.lg, paddingHorizontal: Spacing.lg },
  subtitle: { opacity: 0.85, textAlign: 'center' },
  center: { textAlign: 'center' },
  rule: { height: 6 },
  body: { padding: Spacing.lg },
  section: { gap: Spacing.md },
  loading: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.lg },
  account: { gap: Spacing.xxs },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.xs },
});
