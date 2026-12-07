import { Pressable, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { ariaChecked, ariaDisabled } from '../SegmentedControl/a11y';
import { styles } from './styles';

export type CheckboxValue = boolean | 'mixed';

export type CheckboxProps = {
  checked: CheckboxValue;
  onChange: (next: boolean) => void;
  /** Accessible name, e.g. "Select Juan Dela Cruz". */
  label: string;
  disabled?: boolean;
  testID?: string;
};

export function Checkbox({ checked, onChange, label, disabled, testID }: CheckboxProps) {
  const theme = useTheme();
  const on = checked !== false;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      {...ariaChecked(checked)}
      {...ariaDisabled(disabled)}
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      // Mixed and unchecked both select; checked clears.
      onPress={() => onChange(checked !== true)}
      style={({ pressed }) => [styles.hit, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
      <View
        style={[
          styles.box,
          {
            borderColor: on ? theme.primary : theme.outline,
            backgroundColor: on ? theme.primary : theme.surfaceContainerLowest,
          },
        ]}>
        {checked === 'mixed' ? (
          <Icon name="remove" size={16} color={theme.onPrimary} />
        ) : checked ? (
          <Icon name="check" size={16} color={theme.onPrimary} />
        ) : null}
      </View>
    </Pressable>
  );
}
