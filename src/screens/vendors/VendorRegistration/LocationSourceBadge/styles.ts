import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { width: '100%', gap: Spacing.xs, marginTop: -Spacing.xs },
  /** The badge and "View store photo" on one line, vertically centred; wraps left-aligned (D9). */
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.sm, rowGap: Spacing.xs },
  /** Overrides the Badge's default `alignSelf: 'flex-start'`, which sat it higher than the 32 px button. */
  badgeInRow: { alignSelf: 'center' },
  inlineAction: { alignSelf: 'center', margin: 0 },
});
