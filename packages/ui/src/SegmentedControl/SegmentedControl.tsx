import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from '../Icon';
import { ariaChecked, ariaDisabled } from './a11y';
import { styles } from './styles';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  /** One-line explanation, shown under the label in the `list` layout. */
  description?: string;
  icon?: IconName;
  /** This option alone is unavailable (dimmed, not pressable), e.g. "Satellite, coming soon". */
  disabled?: boolean;
  /** Accessible name when it differs from the visible label. Defaults to `label`. */
  accessibilityLabel?: string;
};

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  /** Accessible name of the radio group, e.g. "Display mode". */
  label: string;
  /** `segmented`: one row of equal pills. `list`: stacked rows with descriptions. */
  layout?: 'segmented' | 'list';
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Single-choice group exposed as a radio group: `role="radiogroup"` on the container and
 * `role="radio"` on each option, with `aria-checked` on web and `accessibilityState.checked` on
 * native.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  layout = 'segmented',
  disabled,
  testID,
  style,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const isList = layout === 'list';
  return (
    <View
      testID={testID}
      role="radiogroup"
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        isList ? styles.list : styles.segmented,
        !isList && { backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant },
        style,
      ]}>
      {options.map((option) => {
        const checked = option.value === value;
        const optionDisabled = !!disabled || !!option.disabled;
        const fg = checked ? (isList ? theme.primary : theme.onPrimary) : theme.onSurface;
        return (
          <Pressable
            key={option.value}
            testID={testID ? `${testID}-${option.value}` : undefined}
            role="radio"
            {...ariaChecked(checked)}
            accessibilityRole="radio"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityHint={option.description}
            accessibilityState={{ checked, disabled: optionDisabled }}
            {...ariaDisabled(optionDisabled)}
            disabled={optionDisabled}
            onPress={() => {
              if (!checked && !optionDisabled) onChange(option.value);
            }}
            style={({ pressed }) => [
              isList ? styles.listItem : styles.segment,
              isList
                ? {
                    borderColor: checked ? theme.primary : theme.outlineVariant,
                    backgroundColor: checked
                      ? theme.surfaceContainerHigh
                      : pressed
                        ? theme.surfaceContainer
                        : theme.surfaceContainerLowest,
                  }
                : checked
                  ? { backgroundColor: theme.primary }
                  : pressed
                    ? { backgroundColor: theme.surfaceContainerHigh }
                    : null,
              optionDisabled && styles.disabled,
            ]}>
            {isList ? (
              <View
                style={[styles.radio, { borderColor: checked ? theme.primary : theme.outline }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants">
                {checked ? <View style={[styles.radioDot, { backgroundColor: theme.primary }]} /> : null}
              </View>
            ) : null}
            {option.icon ? <Icon name={option.icon} size={isList ? 22 : 18} color={fg} /> : null}
            <View style={isList ? styles.listText : null}>
              <Text style={[isList ? Typography.labelLg : Typography.labelMd, { color: isList ? theme.onSurface : fg }]}>
                {option.label}
              </Text>
              {isList && option.description ? (
                <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{option.description}</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
