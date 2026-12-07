import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  card: { width: '100%', maxWidth: 460, borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.smd, paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg },
  headerText: { flex: 1, minWidth: 0 },
  subtitle: { opacity: 0.85 },
  rule: { height: 6 },
  body: { padding: Spacing.lg, gap: Spacing.lg },
  center: { textAlign: 'center' },
  loading: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  identity: { alignItems: 'center', gap: Spacing.xs },
  photoFrame: { borderWidth: 3, borderRadius: Radius.xl, overflow: 'hidden', marginBottom: Spacing.sm },
  /** The frame draws the border and the corners. */
  initials: { borderWidth: 0, borderRadius: 0 },
  name: { textTransform: 'uppercase' },
  details: { borderTopWidth: 1 },
  row: { gap: Spacing.xxs, paddingVertical: Spacing.smd, borderBottomWidth: 1 },
});
