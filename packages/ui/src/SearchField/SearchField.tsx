import { useState } from 'react';
import { Pressable, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { styles } from './styles';

export type SearchFieldProps = Omit<TextInputProps, 'style' | 'value' | 'onChangeText' | 'accessibilityLabel'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Accessible name (there is no visible label; the placeholder is a hint only). */
  label: string;
  /** Called by the clear (×) button and by Escape on web. Defaults to `onChangeText('')`. */
  onClear?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A labelled search input with a leading magnifier and a clear button while non-empty. */
export function SearchField({ value, onChangeText, label, onClear, style, onFocus, onBlur, onKeyPress, ...inputProps }: SearchFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = focused ? theme.primary : theme.outlineVariant;
  const clear = onClear ?? (() => onChangeText(''));
  return (
    <View
      style={[
        styles.root,
        { borderColor, backgroundColor: theme.surfaceContainerLowest, boxShadow: focused ? `0 0 0 1px ${borderColor}` : undefined },
        style,
      ]}>
      <Icon name="search" size={20} color={theme.onSurfaceVariant} />
      <TextInput
        accessibilityLabel={label}
        role="searchbox"
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={theme.onSurfaceVariant}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        {...inputProps}
        onKeyPress={(e) => {
          if (e.nativeEvent.key === 'Escape' && value) clear();
          onKeyPress?.(e);
        }}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[Typography.bodyMd, styles.input, { color: theme.onSurface }]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={clear}
          style={({ pressed }) => [styles.clear, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
          <Icon name="close" size={20} color={theme.onSurfaceVariant} />
        </Pressable>
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}
