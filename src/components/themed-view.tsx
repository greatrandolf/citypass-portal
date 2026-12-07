import { View, type ViewProps } from 'react-native';

import type { ColorRole } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  /** Background color role. Defaults to `background`. */
  type?: ColorRole;
};

export function ThemedView({ style, type = 'background', ...otherProps }: ThemedViewProps) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme[type] }, style]} {...otherProps} />;
}
