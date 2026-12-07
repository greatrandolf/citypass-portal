import { useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import {
  Modal,
  View,
  useWindowDimensions,
  type HostInstance,
  type KeyDownEvent,
  type Role,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type PopoverProps = {
  visible: boolean;
  /** Backdrop press, Escape (web) and the Android back button. */
  onRequestClose: () => void;
  /** The trigger; the panel opens under it, right-aligned to it. */
  anchorRef: RefObject<HostInstance | null>;
  /** Preferred panel width; never wider than the window minus `Spacing.sm` on each side. */
  width: number;
  /** The panel's accessible name. */
  accessibilityLabel: string;
  /** ARIA role of the panel (`dialog` also sets `aria-modal`). */
  role?: Extract<Role, 'menu' | 'dialog'>;
  /** Forwarded to the panel (react-native-web passes it to the DOM), e.g. menu arrow keys. */
  onKeyDown?: (event: KeyDownEvent) => void;
  /** Extra panel styles (padding, gap). */
  panelStyle?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
};

/** Where the panel goes: below the trigger, measured in window coordinates. */
type Anchor = { top: number; triggerRight: number | null };

/** Used until the trigger has been measured (and in tests, where measuring is a no-op). */
export const POPOVER_FALLBACK_ANCHOR: Anchor = { top: 64, triggerRight: null };

/**
 * Panel width and right offset for a trigger whose right edge is at `triggerRight` (window x):
 * right-aligned to the trigger, clamped so the panel keeps `Spacing.sm` from both window edges.
 */
export function popoverPosition(
  windowWidth: number,
  preferredWidth: number,
  triggerRight: number | null,
): { width: number; right: number } {
  const width = Math.max(0, Math.min(preferredWidth, windowWidth - 2 * Spacing.sm));
  const wanted = triggerRight === null ? Spacing.sm : windowWidth - triggerRight;
  const maxRight = Math.max(Spacing.sm, windowWidth - width - Spacing.sm);
  return { width, right: Math.min(Math.max(Spacing.sm, wanted), maxRight) };
}

/**
 * Anchored dropdown shell: a transparent Modal (no scrim) with a panel under the trigger. Closes on
 * an outside press, Escape and Android back. On web, react-native-web's Modal traps Tab focus in the
 * panel, focuses its first focusable child on open and gives focus back to the trigger on close.
 */
export function Popover({
  visible,
  onRequestClose,
  anchorRef,
  width,
  accessibilityLabel,
  role = 'dialog',
  onKeyDown,
  panelStyle,
  testID,
  children,
}: PopoverProps) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [anchor, setAnchor] = useState<Anchor>(POPOVER_FALLBACK_ANCHOR);

  useLayoutEffect(() => {
    if (!visible) return;
    anchorRef.current?.measureInWindow((x, y, w, h) => {
      if (![x, y, w, h].every(Number.isFinite)) return;
      setAnchor({ top: y + h + Spacing.xs, triggerRight: x + w });
    });
  }, [visible, windowWidth, anchorRef]);

  const position = popoverPosition(windowWidth, width, anchor.triggerRight);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      <View style={styles.overlay}>
        <View
          testID={testID}
          role={role}
          aria-modal={role === 'dialog' ? true : undefined}
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          onKeyDown={onKeyDown}
          style={[
            styles.panel,
            {
              top: anchor.top,
              right: position.right,
              width: position.width,
              backgroundColor: theme.surfaceContainerLowest,
              borderColor: theme.outlineVariant,
            },
            panelStyle,
          ]}>
          {children}
        </View>
        {/*
          A plain responder View, not a Pressable: react-native-web gives every Pressable a tabIndex,
          and its Modal focus trap would then focus the backdrop instead of the first menu item.
        */}
        <View
          testID={testID ? `${testID}-backdrop` : undefined}
          style={styles.backdrop}
          onStartShouldSetResponder={() => true}
          onResponderRelease={onRequestClose}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      </View>
    </Modal>
  );
}
