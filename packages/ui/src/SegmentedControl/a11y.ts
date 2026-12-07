import { Platform } from 'react-native';

/**
 * `aria-checked` for a radio or checkbox on web. react-native-web does not derive it from
 * `accessibilityState.checked`, so it is set explicitly; native uses `accessibilityState` instead.
 */
export function ariaChecked(checked: boolean | 'mixed'): { 'aria-checked'?: boolean | 'mixed' } {
  return Platform.OS === 'web' ? { 'aria-checked': checked } : {};
}

/** `aria-disabled` on web (react-native-web does not always derive it); native uses `accessibilityState`. */
export function ariaDisabled(disabled: boolean | undefined): { 'aria-disabled'?: boolean } {
  return Platform.OS === 'web' && disabled ? { 'aria-disabled': true } : {};
}
