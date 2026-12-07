import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { styles } from './styles';

export type DialogProps = {
  visible: boolean;
  /** Visible heading and the dialog's accessible name. */
  title: string;
  /** Escape (web), the Android back button, the close button and the backdrop. */
  onRequestClose: () => void;
  children: ReactNode;
  /** Pinned under the scrolling body (e.g. a discard confirmation). */
  footer?: ReactNode;
  /** Fills the screen (phones); otherwise a centered panel. */
  fullScreen?: boolean;
  /** Widest the centered panel gets (ignored when `fullScreen`). */
  maxWidth?: number;
  /**
   * Content beside the scrolling body, in its own scroll view (e.g. a live preview that stays in
   * view while the body scrolls). Ignored when `fullScreen`: the caller stacks it in the body.
   */
  aside?: ReactNode;
  /** Width of the `aside` pane. */
  asideWidth?: number;
  /** Also gives `<testID>-body` (the scrolling body) and `<testID>-aside`. */
  testID?: string;
};

export const DIALOG_MAX_WIDTH = 760;
const DEFAULT_ASIDE_WIDTH = 360;

/**
 * Modal dialog: scrim, titled panel with a close button, and a scrolling body. On web,
 * react-native-web's Modal traps focus inside the dialog and closes it on Escape.
 */
export function Dialog({
  visible,
  title,
  onRequestClose,
  children,
  footer,
  fullScreen = false,
  maxWidth = DIALOG_MAX_WIDTH,
  aside,
  asideWidth = DEFAULT_ASIDE_WIDTH,
  testID,
}: DialogProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const showAside = !!aside && !fullScreen;
  const body = (
    <ScrollView
      testID={testID ? `${testID}-body` : undefined}
      style={showAside ? styles.scrollInRow : styles.scroll}
      contentContainerStyle={fullScreen ? styles.bodyCompact : styles.body}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} aria-label={title}>
      <View style={[styles.overlay, fullScreen && styles.overlayFull, { backgroundColor: theme.scrim }]}>
        <Pressable
          style={styles.backdrop}
          onPress={onRequestClose}
          accessible={false}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          aria-modal
          accessibilityLabel={title}
          style={[
            styles.surface,
            fullScreen ? styles.surfaceFull : { maxWidth },
            { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant },
            fullScreen && { paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}>
          <View style={[styles.header, fullScreen && styles.headerCompact, { borderBottomColor: theme.outlineVariant }]}>
            <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, styles.title, { color: theme.onSurface }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Close ${title}`}
              onPress={onRequestClose}
              style={({ pressed }) => [styles.close, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
              <Icon name="close" size={24} color={theme.onSurface} />
            </Pressable>
          </View>
          {showAside ? (
            <View style={styles.row}>
              {body}
              <ScrollView
                testID={testID ? `${testID}-aside` : undefined}
                style={[
                  styles.aside,
                  { width: asideWidth, borderLeftColor: theme.outlineVariant, backgroundColor: theme.surfaceContainerLow },
                ]}
                contentContainerStyle={styles.asideBody}
                keyboardShouldPersistTaps="handled">
                {aside}
              </ScrollView>
            </View>
          ) : (
            body
          )}
          {footer ? <View style={[styles.footer, { borderTopColor: theme.outlineVariant }]}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}
