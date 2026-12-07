import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type HostInstance,
  type KeyDownEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from '../Icon';
import { ariaChecked } from '../SegmentedControl/a11y';
import { styles } from './styles';

export type SelectFieldProps<T extends string> = {
  label: string;
  /** The chosen option; '' shows the placeholder (unless '' is itself one of the options). */
  value: T | '';
  options: readonly T[];
  onChange: (value: T) => void;
  /** Shown (and announced as the value) while nothing is chosen. */
  placeholder?: string;
  /** Display text for an option (default: the option value itself). */
  optionLabel?: (option: T) => string;
  /** Text the closed field shows for the chosen option (default: `optionLabel`), e.g. without a count. */
  valueLabel?: (option: T) => string;
  /** Optional second line under an option (e.g. a full name); also appended to its accessible name. */
  optionDescription?: (option: T) => string | undefined;
  /** Hide the visible label above the field (e.g. a compact filter in a toolbar); it still names the field. */
  hideLabel?: boolean;
  /** Not openable; e.g. while there is nothing to choose from (show why in `placeholder`). */
  disabled?: boolean;
  error?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const DEFAULT_PLACEHOLDER = 'Select…';

/** Keys that move focus between the options of the open list (web). */
const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * A labelled select that opens a modal option list (same behavior on every platform). The list is
 * a `radiogroup` named after the label. On web, react-native-web's Modal traps Tab in the list and
 * gives focus back to the trigger when it closes; Escape closes only the list (not an enclosing
 * dialog); Arrow Up/Down, Home and End move between the options; Enter or Space chooses the
 * focused option; Arrow Down/Up on the closed field opens it. Long lists scroll inside the sheet
 * (its height is capped), so the page never grows.
 */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  optionLabel = (option) => option,
  valueLabel,
  optionDescription,
  hideLabel = false,
  disabled = false,
  error,
  style,
  testID,
}: SelectFieldProps<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  /** The list has finished opening (Modal `onShow`); reset on close. */
  const [shown, setShown] = useState(false);
  const optionRefs = useRef(new Map<T, HostInstance>());
  const close = () => {
    setOpen(false);
    setShown(false);
  };

  // Web: while the list is open, Escape closes only the list. The capture listener runs before
  // react-native-web's Modal listeners, so an enclosing dialog (e.g. Add vendor) never sees it,
  // even during the list's fade-in, before the list has become the active modal.
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      setShown(false);
    };
    document.addEventListener('keyup', onKeyUp, true);
    return () => document.removeEventListener('keyup', onKeyUp, true);
  }, [open]);

  const choose = (option: T) => {
    onChange(option);
    close();
  };

  // A '' option (e.g. "Not set") is a real choice: show its label, not the placeholder.
  const hasValue = value !== '' || (options as readonly string[]).includes('');
  const chosenLabel = valueLabel ?? optionLabel;
  const shownText = hasValue ? chosenLabel(value as T) : (placeholder ?? DEFAULT_PLACEHOLDER);
  const announcedValue = hasValue ? chosenLabel(value as T) : disabled || placeholder ? shownText : 'Not selected';

  // Web: Arrow Up/Down, Home and End move focus through the options (they do not choose).
  const onOptionKeyDown = (index: number, e: KeyDownEvent) => {
    const key = e.nativeEvent.key;
    if (key === ' ' || key === 'Spacebar') {
      // react-native-web activates a radio on Enter only; Space is handled here.
      e.preventDefault();
      choose(options[index]);
      return;
    }
    if (!NAV_KEYS.has(key)) return;
    e.preventDefault();
    const last = options.length - 1;
    const target =
      key === 'Home' ? 0 : key === 'End' ? last : key === 'ArrowDown' ? Math.min(index + 1, last) : Math.max(index - 1, 0);
    optionRefs.current.get(options[target])?.focus();
  };

  // Web: start keyboard users on the checked option (else the first) once the list is shown. This
  // runs as an effect, not inside `onShow`: react-native-web makes the list the active modal in the
  // same render as `shown`, and its focus traps react in their own effects, which run before this
  // one. Focusing inside `onShow` was undone (inside a Dialog, the dialog's still-active trap pulled
  // focus back, then the list's trap moved it to the "Close … options" backdrop).
  useEffect(() => {
    if (!shown || Platform.OS !== 'web') return;
    const target = optionRefs.current.get(value as T) ?? (options[0] !== undefined ? optionRefs.current.get(options[0]) : undefined);
    target?.focus();
    // Only when the list opens, not when the value or options change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  return (
    <View style={[styles.root, style]}>
      {hideLabel ? null : (
        <Text style={[Typography.labelMd, { color: theme.onSurface }]} accessibilityElementsHidden importantForAccessibility="no">
          {label}
        </Text>
      )}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        // react-native-web drops `accessibilityValue`, and the label replaces the field's text: on web the
        // chosen option is part of the label.
        accessibilityLabel={Platform.OS === 'web' ? `${label}, ${announcedValue}` : label}
        accessibilityValue={{ text: announcedValue }}
        accessibilityHint={error}
        accessibilityState={{ expanded: open, disabled }}
        // react-native-web 0.21 does not map `accessibilityState` to ARIA; set it directly.
        aria-expanded={open}
        disabled={disabled}
        onPress={() => setOpen(true)}
        // Web: Arrow Down/Up on the closed field opens the list, like a native select.
        onKeyDown={(e: KeyDownEvent) => {
          if (e.nativeEvent.key !== 'ArrowDown' && e.nativeEvent.key !== 'ArrowUp') return;
          e.preventDefault();
          if (!disabled) setOpen(true);
        }}
        style={[
          styles.trigger,
          {
            borderColor: error ? theme.error : theme.outlineVariant,
            backgroundColor: disabled ? theme.surfaceContainer : theme.surfaceContainerLowest,
          },
        ]}>
        <Text numberOfLines={1} style={[Typography.bodyMd, styles.value, { color: value ? theme.onSurface : theme.onSurfaceVariant }]}>
          {shownText}
        </Text>
        <Icon name="expand-more" size={20} color={theme.onSurfaceVariant} />
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[Typography.labelMd, styles.message, { color: theme.error }]}>
          {error}
        </Text>
      ) : null}
      <Modal visible={open && !disabled} transparent animationType="fade" onRequestClose={close} onShow={() => setShown(true)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: theme.scrim }]}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={`Close ${label} options`}>
          {/*
            The list claims presses that land between options, so they do not reach the backdrop.
            A plain View (not a Pressable), so it is not an extra Tab stop on web.
          */}
          <View
            role="radiogroup"
            aria-label={label}
            accessibilityViewIsModal
            onStartShouldSetResponder={() => true}
            testID={testID ? `${testID}-options` : undefined}
            style={[styles.sheet, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}>
            <Text accessibilityRole="header" style={[Typography.titleMd, styles.sheetTitle, { color: theme.onSurface }]}>
              {label}
            </Text>
            {/* Capped height: a long list (e.g. 20+ associations) scrolls here, the title stays put. */}
            <ScrollView style={styles.optionList} testID={testID ? `${testID}-scroll` : undefined}>
              {options.map((option, index) => {
                const selected = option === value;
                const text = optionLabel(option);
                const description = optionDescription?.(option);
                return (
                  <Pressable
                    key={option}
                    ref={(node) => {
                      if (node) optionRefs.current.set(option, node);
                      else optionRefs.current.delete(option);
                    }}
                    testID={testID ? `${testID}-option-${option}` : undefined}
                    accessibilityRole="radio"
                    accessibilityLabel={description ? `${text}, ${description}` : text}
                    accessibilityState={{ checked: selected }}
                    {...ariaChecked(selected)}
                    onPress={() => choose(option)}
                    onKeyDown={(e: KeyDownEvent) => onOptionKeyDown(index, e)}
                    style={({ pressed }) => [
                      styles.option,
                      (pressed || selected) && { backgroundColor: theme.surfaceContainerHigh },
                    ]}>
                    <View style={styles.optionText}>
                      <Text style={[Typography.bodyMd, { color: selected ? theme.primary : theme.onSurface }]}>{text}</Text>
                      {description ? (
                        <Text numberOfLines={1} style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>
                          {description}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? <Icon name="check" size={20} color={theme.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
