import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: Spacing.lg },
  contentCompact: { padding: Spacing.md },
  page: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.xl },
  iconWrap: { width: 64, height: 64, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  identity: { alignItems: 'center', gap: Spacing.xxs },
  roles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.sm },
  center: { textAlign: 'center' },
});
