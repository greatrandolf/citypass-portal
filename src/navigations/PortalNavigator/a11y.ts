import { Platform } from 'react-native';

/**
 * `aria-current="page"` for the active nav link. React Native's types do not include it, but
 * react-native-web forwards it to the DOM; native uses `accessibilityState.selected` instead.
 */
export function ariaCurrentPage(active: boolean): object {
  return Platform.OS === 'web' && active ? { 'aria-current': 'page' } : {};
}
