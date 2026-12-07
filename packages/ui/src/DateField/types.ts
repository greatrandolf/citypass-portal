import type { StyleProp, ViewStyle } from 'react-native';

/** Shared by `DateField.web.tsx` (calendar input) and `DateField.tsx` (native text fallback). */
export type DateFieldProps = {
  /** Visible label; also the input's accessible name. */
  label: string;
  /** `YYYY-MM-DD`, or '' when empty. */
  value: string;
  /** Called with `YYYY-MM-DD` (web: the picked date; '' when cleared). */
  onChange: (value: string) => void;
  error?: string;
  helperText?: string;
  /** Non-blocking notice shown instead of the helper text (an error takes precedence). */
  warning?: string;
  /** Earliest / latest selectable date, `YYYY-MM-DD` (web calendar only). */
  min?: string;
  max?: string;
  editable?: boolean;
  /**
   * Shows a "Clear" text button (accessible name `Clear <label>`, test ID `<testID>-clear`) while
   * the field has a value and is editable. It calls `onChange('')`.
   */
  clearable?: boolean;
  /** Called when the input gains focus (click or Tab on web). */
  onFocus?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};
