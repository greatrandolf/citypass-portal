import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { TextField } from '../TextField';
import { ClearButton } from './ClearButton';
import { styles } from './styles';
import type { DateFieldProps } from './types';

/**
 * Native fallback: a `YYYY-MM-DD` text field (no native date-picker dependency). The web build uses
 * `DateField.web.tsx`, which opens the browser calendar.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
  helperText,
  warning,
  editable = true,
  clearable = false,
  onFocus,
  style,
  testID,
}: DateFieldProps) {
  const theme = useTheme();
  const showWarning = !error && !!warning;
  const showClear = clearable && editable && value !== '';
  return (
    <View style={[styles.root, style]}>
      <TextField
        label={label}
        value={value}
        onChangeText={onChange}
        error={error}
        helperText={showWarning ? undefined : helperText}
        placeholder="YYYY-MM-DD"
        inputMode="numeric"
        maxLength={10}
        editable={editable}
        onFocus={onFocus}
        testID={testID}
      />
      {showClear ? (
        <ClearButton
          fieldLabel={label}
          onPress={() => onChange('')}
          style={styles.clearNative}
          testID={testID ? `${testID}-clear` : undefined}
        />
      ) : null}
      {showWarning ? (
        <Text
          accessibilityLiveRegion="polite"
          testID={testID ? `${testID}-warning` : undefined}
          style={[Typography.labelMd, styles.message, { color: theme.warning }]}>
          {warning}
        </Text>
      ) : null}
    </View>
  );
}
