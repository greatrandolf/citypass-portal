import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

/** Widest the stacked card preview gets in the centered dialog (640–1023 px windows). */
const STACKED_PREVIEW_MAX_WIDTH = 360;

export const styles = StyleSheet.create({
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, paddingTop: Spacing.sm },
  /** Centered dialog: the preview above the form, centered and capped. */
  previewStacked: { width: '100%', maxWidth: STACKED_PREVIEW_MAX_WIDTH, alignSelf: 'center' },
  /** Full-screen dialog (phones): the preview spans the body. */
  previewStackedFull: { width: '100%' },
});
