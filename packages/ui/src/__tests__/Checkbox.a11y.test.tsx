import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { Checkbox, type CheckboxValue } from '../Checkbox';

// BUG-2 (AC26/AC38): react-native-web does not derive `aria-checked` from
// `accessibilityState.checked`, so screen readers on web could not tell a row's selection state.
//
// Native RN's Pressable folds `aria-checked` into `accessibilityState` and drops the prop, while
// react-native-web forwards it to the DOM. To see exactly what Checkbox hands to Pressable, this
// file renders Pressable as a pass-through host element.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => require('react').createElement('PressableProbe', props),
}));

describe('Checkbox aria-checked', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each<[CheckboxValue]>([[true], [false], ['mixed']])('passes aria-checked=%p on web', async (checked) => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<Checkbox testID="box" checked={checked} onChange={() => undefined} label="Select row" />);
    const box = screen.getByTestId('box');
    expect(box).toHaveProp('aria-checked', checked);
    expect(box).toHaveProp('accessibilityState', expect.objectContaining({ checked }));
  });

  it('keeps accessibilityState on native and adds no aria-checked', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Checkbox testID="box" checked="mixed" onChange={() => undefined} label="Select row" />);
    const box = screen.getByTestId('box');
    expect(box).toHaveProp('accessibilityState', expect.objectContaining({ checked: 'mixed' }));
    expect(box).not.toHaveProp('aria-checked');
  });
});
