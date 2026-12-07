import { Text, type TextProps } from 'react-native';

import { Typography, type ColorRole, type TypographyVariant } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  /** A `Typography` token. Defaults to `bodyMd`. */
  type?: TypographyVariant;
  /** A color role from the active palette. Defaults to `onSurface`. */
  themeColor?: ColorRole;
};

export function ThemedText({ style, type = 'bodyMd', themeColor = 'onSurface', ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return <Text style={[Typography[type], { color: theme[themeColor] }, style]} {...rest} />;
}
