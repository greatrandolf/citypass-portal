import { StyleSheet } from 'react-native';

import { SidebarWidth } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  wide: { flexDirection: 'row' },
  sidebar: { width: SidebarWidth, borderRightWidth: 1 },
  sidebarScroll: { flex: 1 },
  main: { flex: 1, minWidth: 0 },
  content: { flex: 1, minWidth: 0 },
});
