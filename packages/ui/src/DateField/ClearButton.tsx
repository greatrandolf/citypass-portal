import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

type ClearButtonProps = {
  /** The field's label; the button is announced as "Clear <label>". */
  fieldLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The "Clear" text button shared by the web and native date fields. */
export function ClearButton({ fieldLabel, onPress, style, testID }: ClearButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Clear ${fieldLabel}`}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.clear, style, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
      <Text style={[Typography.labelLg, { color: theme.primary }]}>Clear</Text>
    </Pressable>
  );
}
