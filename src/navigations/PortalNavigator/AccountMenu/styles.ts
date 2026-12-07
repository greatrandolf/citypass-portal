import { Platform, StyleSheet, type TextStyle } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

/** Preferred panel width; `Popover` narrows it to the window minus `Spacing.sm` on each side. */
export const ACCOUNT_MENU_WIDTH = 288;

/** Cap for the wide trigger's name/role column, so a long name truncates instead of widening the top bar. */
export const TRIGGER_TEXT_MAX_WIDTH = 200;

/**
 * Lets an unbroken email wrap inside the panel on web. React Native's TextStyle type has no
 * `overflowWrap`; react-native-web passes it through to CSS. Native uses `numberOfLines` instead.
 */
const webWrapAnywhere = Platform.select<TextStyle>({
  web: { overflowWrap: 'anywhere' } as unknown as TextStyle,
  default: {},
});

export const styles = StyleSheet.create({
  trigger: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  triggerFull: {
    gap: Spacing.sm,
    paddingLeft: Spacing.xs,
    paddingRight: Spacing.xs,
    flexShrink: 1,
    minWidth: 0,
  },
  triggerText: { flexShrink: 1, minWidth: 0, maxWidth: TRIGGER_TEXT_MAX_WIDTH },
  panel: { paddingVertical: Spacing.sm },
  profile: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.smd,
  },
  profileText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  email: webWrapAnywhere,
  divider: { height: 1, marginBottom: Spacing.sm },
  items: { paddingHorizontal: Spacing.sm, gap: Spacing.xxs },
  item: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.smd,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
  },
});
