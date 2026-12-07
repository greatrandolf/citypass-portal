import { useId, useState } from 'react';
import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { ClearButton } from './ClearButton';
import { styles, webInputBase } from './styles';
import type { DateFieldProps } from './types';

/**
 * Web date field: a native `<input type="date">`, so the browser's calendar popup does the picking.
 * Same label / helper / error layout as `TextField`. Value in and out is `YYYY-MM-DD`.
 * SSR-safe: no `window` / `document` access.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
  helperText,
  warning,
  min,
  max,
  editable = true,
  clearable = false,
  onFocus,
  style,
  testID,
}: DateFieldProps) {
  const theme = useTheme();
  const scheme = useThemeName();
  const [focused, setFocused] = useState(false);
  const messageId = `date-field-msg${useId().replace(/[^A-Za-z0-9]/g, '')}`;

  const borderColor = error ? theme.error : focused ? theme.primary : theme.outlineVariant;
  const message = error ?? warning ?? helperText;
  const messageColor = error ? theme.error : warning ? theme.warning : theme.onSurfaceVariant;
  // Chrome's date input has no clear control of its own.
  const showClear = clearable && editable && value !== '';

  return (
    <View style={[styles.root, style]}>
      <Text style={[Typography.labelMd, { color: theme.onSurface }]} aria-hidden>
        {label}
      </Text>
      <View style={styles.inputRow}>
        <View style={styles.inputCell}>
          <input
            type="date"
            value={value}
            min={min}
            max={max}
            disabled={!editable}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={message ? messageId : undefined}
            data-testid={testID}
            onChange={(e) => onChange(e.currentTarget.value)}
            onFocus={() => {
              setFocused(true);
              onFocus?.();
            }}
            onBlur={() => setFocused(false)}
            style={{
              ...webInputBase,
              borderColor,
              backgroundColor: editable ? theme.surfaceContainerLowest : theme.surfaceContainer,
              color: theme.onSurface,
              // Calendar popup and picker icon follow the app theme.
              colorScheme: scheme,
              boxShadow: focused ? `0 0 0 1px ${borderColor}` : 'none',
            }}
          />
        </View>
        {showClear ? (
          <ClearButton fieldLabel={label} onPress={() => onChange('')} testID={testID ? `${testID}-clear` : undefined} />
        ) : null}
      </View>
      {message ? (
        <Text
          id={messageId}
          role={error ? 'alert' : undefined}
          aria-live="polite"
          testID={testID && warning && !error ? `${testID}-warning` : undefined}
          style={[error || warning ? Typography.labelMd : Typography.labelSm, styles.message, { color: messageColor }]}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}
