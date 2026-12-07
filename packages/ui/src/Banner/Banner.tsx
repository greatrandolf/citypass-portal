import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Typography, type ColorPalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from '../Icon';
import { styles } from './styles';

export type BannerVariant = 'success' | 'error' | 'info';

/** `tonal` (default): container colors with a leading icon. `solid`: a filled toast, no icon. */
export type BannerAppearance = 'tonal' | 'solid';

export type BannerProps = {
  variant: BannerVariant;
  message: string;
  appearance?: BannerAppearance;
  title?: string;
  /** Extra content under the message (e.g. a list of skipped rows). */
  children?: ReactNode;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

type BannerColors = { bg: string; fg: string; border: string; icon: IconName };

function bannerColors(variant: BannerVariant, appearance: BannerAppearance, t: ColorPalette): BannerColors {
  if (appearance === 'solid') {
    switch (variant) {
      case 'success':
        return { bg: t.success, fg: t.onSuccess, border: t.success, icon: 'check-circle' };
      case 'error':
        return { bg: t.error, fg: t.onError, border: t.error, icon: 'error' };
      case 'info':
        return { bg: t.inverseSurface, fg: t.inverseOnSurface, border: t.inverseSurface, icon: 'info' };
    }
  }
  switch (variant) {
    case 'success':
      return { bg: t.successContainer, fg: t.onSuccessContainer, border: t.success, icon: 'check-circle' };
    case 'error':
      return { bg: t.errorContainer, fg: t.onErrorContainer, border: t.error, icon: 'error' };
    case 'info':
      return { bg: t.surfaceContainerHigh, fg: t.onSurface, border: t.outlineVariant, icon: 'info' };
  }
}

export function Banner({
  variant,
  message,
  appearance = 'tonal',
  title,
  children,
  onDismiss,
  style,
  testID,
}: BannerProps) {
  const t = useTheme();
  const solid = appearance === 'solid';
  const colors = bannerColors(variant, appearance, t);
  return (
    <View
      testID={testID}
      // Errors interrupt; success and info are announced politely (Android live region).
      accessibilityLiveRegion={variant === 'error' ? 'assertive' : 'polite'}
      style={[styles.root, solid && styles.solid, { backgroundColor: colors.bg, borderColor: colors.border }, style]}>
      {solid ? null : <Icon name={colors.icon} size={20} color={colors.fg} style={styles.icon} />}
      <View style={styles.body}>
        {title ? <Text style={[Typography.titleMd, { color: colors.fg }]}>{title}</Text> : null}
        {/* The role sits on the message so action buttons inside the banner stay focusable. */}
        <Text
          accessibilityRole={variant === 'error' ? 'alert' : undefined}
          style={[solid ? Typography.titleMd : Typography.bodyMd, { color: colors.fg }]}>
          {message}
        </Text>
        {children}
      </View>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss message"
          onPress={onDismiss}
          style={({ pressed }) => [
            styles.dismiss,
            // A tonal fill would clash with a solid background, so solid dims instead.
            pressed && (solid ? styles.dismissPressedSolid : { backgroundColor: t.surfaceContainerHigh }),
          ]}>
          <Icon name="close" size={18} color={colors.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}
