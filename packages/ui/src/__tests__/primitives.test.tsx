import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { contrastRatio } from '@/utils/color-contrast';

import { Badge } from '../Badge';
import { Banner } from '../Banner';
import { Button, variantColors, type ButtonVariant } from '../Button';
import { Checkbox } from '../Checkbox';
import { InitialsAvatar, initialsOf } from '../InitialsAvatar';
import { QrCode } from '../QrCode';
import { SelectField } from '../SelectField';
import { OPTION_LIST_MAX_HEIGHT } from '../SelectField/styles';
import { TextField } from '../TextField';

describe('Button', () => {
  it('presses, and is disabled and busy while loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Save" onPress={onPress} icon="check" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<Button label="Save" loading loadingLabel="Saving" onPress={onPress} />);
    const busy = screen.getByRole('button', { name: 'Saving' });
    expect(busy).toBeDisabled();
    expect(busy).toBeBusy();
    await fireEvent.press(busy);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('meets the 44 px minimum height', async () => {
    await render(<Button label="Go" />);
    expect(screen.getByRole('button', { name: 'Go' })).toHaveStyle({ minHeight: 44 });
  });
});

describe('Button danger variant (vendor-deactivate D2)', () => {
  it('fills with the theme error colour and an on-error label', async () => {
    await render(<Button label="Deactivate" variant="danger" />);
    const button = screen.getByRole('button', { name: 'Deactivate' });
    expect(button).toHaveStyle({ backgroundColor: Colors.light.error, borderColor: Colors.light.error });
    expect(screen.getByText('Deactivate')).toHaveStyle({ color: Colors.light.onError });
  });

  it.each(['light', 'dark'] as const)('label and icon reach 4.5:1 at rest and pressed (%s)', (scheme) => {
    const c = variantColors('danger', Colors[scheme]);
    for (const bg of [c.bg, c.bgPressed]) {
      expect(contrastRatio(c.fg, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.icon, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses white text in light mode', () => {
    expect(variantColors('danger', Colors.light).fg).toBe('#FFFFFF');
  });

  it('is disabled like primary', async () => {
    await render(<Button label="Deactivate" variant="danger" disabled />);
    const danger = screen.getByRole('button', { name: 'Deactivate' });
    expect(danger).toBeDisabled();
    const dangerOpacity = StyleSheet.flatten(danger.props.style).opacity;
    await render(<Button label="Save" disabled />);
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Save' }).props.style).opacity).toBe(dangerOpacity);
  });

  it('leaves the existing variants unchanged', () => {
    const t = Colors.light;
    const expected: Record<Exclude<ButtonVariant, 'danger'>, ReturnType<typeof variantColors>> = {
      primary: { bg: t.primary, bgPressed: t.primaryContainer, fg: t.onPrimary, icon: t.onPrimary, border: t.primary },
      secondary: { bg: t.surfaceContainerLowest, bgPressed: t.surfaceContainerLow, fg: t.onSurface, icon: t.primary, border: t.outlineVariant },
      outline: { bg: t.surfaceContainerLowest, bgPressed: t.surfaceContainerHigh, fg: t.primary, icon: t.primary, border: t.outlineVariant },
      tonal: { bg: t.secondaryContainer, bgPressed: t.secondaryContainer, fg: t.onSecondaryContainer, icon: t.onSecondaryContainer, border: t.secondaryContainer },
      text: { bg: 'transparent', bgPressed: t.surfaceContainerHigh, fg: t.onSurfaceVariant, icon: t.onSurfaceVariant, border: 'transparent' },
    };
    for (const [variant, colors] of Object.entries(expected)) {
      expect(variantColors(variant as ButtonVariant, t)).toEqual(colors);
    }
  });
});

describe('Checkbox', () => {
  it.each([
    [false, true],
    ['mixed' as const, true],
    [true, false],
  ])('checked=%p requests %p', async (checked, next) => {
    const onChange = jest.fn();
    await render(<Checkbox checked={checked} onChange={onChange} label="Select row" />);
    const box = screen.getByRole('checkbox', { name: 'Select row' });
    if (checked === 'mixed') expect(box).toBePartiallyChecked();
    else if (checked) expect(box).toBeChecked();
    else expect(box).not.toBeChecked();
    await fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(next);
  });
});

describe('TextField', () => {
  it('is labelled, announces errors and runs the trailing action', async () => {
    const onAction = jest.fn();
    await render(
      <TextField
        label="Stall"
        value=""
        onChangeText={() => undefined}
        error="Required"
        trailingAction={{ icon: 'close', label: 'Clear stall', onPress: onAction }}
      />,
    );
    expect(screen.getByLabelText('Stall')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear stall' }));
    expect(onAction).toHaveBeenCalled();
  });
});

describe('SelectField', () => {
  it('opens a modal list and selects an option', async () => {
    const onChange = jest.fn();
    await render(<SelectField label="Sector" value="" options={['A', 'B']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sector' }));
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('radio', { name: 'B' }));
    expect(onChange).toHaveBeenCalledWith('B');
  });

  it('the option list is a radiogroup named after the label (VD21)', async () => {
    await render(<SelectField label="Sector" value="B" options={['A', 'B']} onChange={jest.fn()} testID="sector" />);
    expect(screen.queryByTestId('sector-options')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sector' }));
    const list = screen.getByTestId('sector-options');
    expect(list).toHaveProp('role', 'radiogroup');
    expect(list).toHaveProp('aria-label', 'Sector');
    expect(screen.getByRole('radio', { name: 'B' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'A' })).not.toBeChecked();
    // The list claims touches between the options, so only the backdrop closes it.
    expect(list.props.onStartShouldSetResponder()).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Close Sector options' }));
    expect(screen.queryByTestId('sector-options')).toBeNull();
  });

  it("'' can be an option (e.g. \"Not set\"): shown, announced and checked while the value is empty (VD21, VD22)", async () => {
    const onChange = jest.fn();
    const label = (o: string) => (o === '' ? 'Not set' : o);
    await render(<SelectField label="Civil Status" value="" options={['', 'Single']} optionLabel={label} placeholder="Not set" onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: 'Civil Status' });
    expect(trigger).toHaveTextContent('Not set');
    expect(trigger).toHaveAccessibilityValue({ text: 'Not set' });
    await fireEvent.press(trigger);
    expect(screen.getByRole('radio', { name: 'Not set' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Single' }));
    expect(onChange).toHaveBeenCalledWith('Single');
  });

  it('announces the placeholder as the empty value when one is given, else "Not selected" (D8)', async () => {
    const { rerender } = await render(<SelectField label="Sector" value="" options={['A']} onChange={jest.fn()} placeholder="Choose a sector" />);
    expect(screen.getByRole('button', { name: 'Sector' })).toHaveAccessibilityValue({ text: 'Choose a sector' });
    await rerender(<SelectField label="Sector" value="" options={['A']} onChange={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Sector' })).toHaveAccessibilityValue({ text: 'Not selected' });
    expect(screen.getByRole('button', { name: 'Sector' })).toHaveTextContent('Select…');
  });

  it('Space on a focused option chooses it and closes the list (VD25, web keyboard)', async () => {
    const onChange = jest.fn();
    await render(<SelectField label="Sector" value="" options={['A', 'B']} onChange={onChange} testID="sector" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sector' }));
    const preventDefault = jest.fn();
    await fireEvent(screen.getByRole('radio', { name: 'A' }), 'keyDown', { nativeEvent: { key: 'Tab' }, preventDefault });
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole('radio', { name: 'B' }), 'keyDown', { nativeEvent: { key: ' ' }, preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('B');
    expect(screen.queryByTestId('sector-options')).toBeNull();
  });

  it('compact filter use: hidden visible label, short value text, option descriptions (association-filter-tabs R2)', async () => {
    const onChange = jest.fn();
    await render(
      <SelectField
        label="Filter by test"
        hideLabel
        value="AA"
        options={['all', 'AA']}
        optionLabel={(o) => (o === 'all' ? 'All (3)' : `${o} (2)`)}
        valueLabel={(o) => (o === 'all' ? 'All' : o)}
        optionDescription={(o) => (o === 'AA' ? 'Alpha Association' : undefined)}
        onChange={onChange}
        testID="f"
      />,
    );
    expect(screen.queryByText('Filter by test')).toBeNull();
    const trigger = screen.getByRole('button', { name: 'Filter by test' });
    expect(trigger).toHaveTextContent('AA');
    expect(trigger).toHaveAccessibilityValue({ text: 'AA' });
    await fireEvent.press(trigger);
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['All (3)', 'AA (2), Alpha Association']);
    expect(screen.getByTestId('f-option-AA')).toHaveTextContent('AA (2)Alpha Association');
    expect(screen.getByTestId('f-scroll')).toContainElement(screen.getByTestId('f-option-all'));
    await fireEvent.press(screen.getByTestId('f-option-all'));
    expect(onChange).toHaveBeenCalledWith('all');
  });

  it('arrow keys: Down/Up on the closed field open it; in the list they move focus without choosing (web keyboard)', async () => {
    const onChange = jest.fn();
    await render(<SelectField label="Sector" value="" options={['A', 'B', 'C']} onChange={onChange} testID="sector" />);
    const preventDefault = jest.fn();
    await fireEvent(screen.getByRole('button', { name: 'Sector' }), 'keyDown', { nativeEvent: { key: 'ArrowDown' }, preventDefault });
    expect(screen.getByTestId('sector-options')).toBeOnTheScreen();
    expect(preventDefault).toHaveBeenCalledTimes(1);
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      await fireEvent(screen.getByRole('radio', { name: 'B' }), 'keyDown', { nativeEvent: { key }, preventDefault });
    }
    expect(preventDefault).toHaveBeenCalledTimes(5);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('sector-options')).toBeOnTheScreen();
  });

  it('caps the option list height so long lists scroll inside the sheet', async () => {
    const options = Array.from({ length: 22 }, (_, i) => `O${i}`);
    await render(<SelectField label="Many" value="" options={options} onChange={jest.fn()} testID="many" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Many' }));
    const scroll = screen.getByTestId('many-scroll');
    expect(screen.getAllByRole('radio')).toHaveLength(22);
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ maxHeight: OPTION_LIST_MAX_HEIGHT, flexShrink: 1 });
    expect(OPTION_LIST_MAX_HEIGHT).toBeLessThan(22 * 48);
    expect(StyleSheet.flatten(screen.getByTestId('many-options').props.style)).toMatchObject({ maxHeight: '100%' });
  });
});

type HostNode = ReturnType<typeof screen.getByTestId>;

/** Icon hosts (SymbolView) under `node`, found by their tint color prop. */
function iconsIn(node: HostNode): HostNode[] {
  const found: HostNode[] = [];
  const walk = (n: HostNode) => {
    if (n.props.tintColor !== undefined) found.push(n);
    for (const child of n.children) if (typeof child !== 'string') walk(child);
  };
  walk(node);
  return found;
}

describe('Banner and Badge', () => {
  it('error banners use the alert role and can be dismissed', async () => {
    const onDismiss = jest.fn();
    await render(<Banner variant="error" message="Nope" onDismiss={onDismiss} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Nope');
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(onDismiss).toHaveBeenCalled();
  });

  it('success banners are not alerts', async () => {
    await render(<Banner variant="success" message="Done" />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Done')).toBeOnTheScreen();
  });

  it('solid success banners are filled, polite, icon-free and dismissible (toast)', async () => {
    const onDismiss = jest.fn();
    await render(<Banner variant="success" appearance="solid" message="Successfully Saved" onDismiss={onDismiss} testID="toast" />);
    const toast = screen.getByTestId('toast');
    expect(toast).toHaveTextContent('Successfully Saved');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(toast).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(toast).toHaveStyle({ backgroundColor: Colors.light.success, borderColor: Colors.light.success, alignItems: 'center' });
    expect(screen.getByText('Successfully Saved')).toHaveStyle({ color: Colors.light.onSuccess });
    // No leading icon: the only icon is the X inside the dismiss button.
    const dismiss = screen.getByRole('button', { name: 'Dismiss message' });
    expect(dismiss).toHaveStyle({ width: 44, height: 44 });
    expect(iconsIn(toast)).toHaveLength(1);
    expect(iconsIn(dismiss)).toHaveLength(1);
    await fireEvent.press(dismiss);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('the default appearance stays tonal with a leading icon', async () => {
    await render(<Banner variant="success" message="Done" testID="tonal" />);
    const banner = screen.getByTestId('tonal');
    expect(banner).toHaveStyle({ backgroundColor: Colors.light.successContainer, borderColor: Colors.light.success, alignItems: 'flex-start' });
    expect(screen.getByText('Done')).toHaveStyle({ color: Colors.light.onSuccessContainer });
    expect(iconsIn(banner)).toHaveLength(1);
  });

  it('badge exposes its label', async () => {
    await render(<Badge variant="numeric" label="4" accessibilityLabel="4 vendors" />);
    expect(screen.getByLabelText('4 vendors')).toBeOnTheScreen();
  });
});

describe('InitialsAvatar and QrCode', () => {
  it('derives initials', async () => {
    expect(initialsOf(' testa  de la vendora ')).toBe('TV');
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('')).toBe('');
    await render(<InitialsAvatar name="Echo Mike" />);
    expect(screen.getByText('EM')).toBeOnTheScreen();
  });

  it('renders black modules on a white background', async () => {
    await render(<QrCode payload="CITYPASS|v1|VENDOR|CEB-VND-2026-0418|2027-11-24" size={200} testID="qr" />);
    const qr = screen.getByTestId('qr');
    expect(qr).toHaveProp('width', 200);
    expect(screen.getByLabelText('Vendor verification QR code')).toBeOnTheScreen();
    expect(Colors.light.qrDark).toBe('#000000');
    expect(Colors.dark.qrLight).toBe('#FFFFFF');
  });
});
