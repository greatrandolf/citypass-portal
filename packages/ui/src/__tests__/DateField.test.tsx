/** DateField: web calendar input (`DateField.web.tsx`) and native text fallback (`DateField.tsx`). */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Colors } from '@/constants/theme';

import { DateField as NativeDateField } from '../DateField/DateField';
import { DateField as WebDateField } from '../DateField/DateField.web';

const light = Colors.light;

describe('DateField (web)', () => {
  it('renders an <input type="date"> named by the label, with the YYYY-MM-DD value and helper', async () => {
    await render(
      <WebDateField label="Expiry" value="2027-11-25" onChange={jest.fn()} helperText="Defaults to 1 year" min="2026-01-01" testID="exp" />,
    );
    const input = screen.getByLabelText('Expiry');
    expect(input.type).toBe('input');
    expect(input.props).toMatchObject({ type: 'date', value: '2027-11-25', min: '2026-01-01', 'data-testid': 'exp' });
    expect(input.props['aria-invalid']).toBeUndefined();
    expect(screen.getByText('Defaults to 1 year')).toBeOnTheScreen();
    // The helper describes the input.
    expect(input.props['aria-describedby']).toBe(screen.getByText('Defaults to 1 year').props.id);
    expect(input.props.style).toMatchObject({ borderColor: light.outlineVariant, width: '100%', boxSizing: 'border-box', colorScheme: 'light' });
  });

  it('reports the picked date as YYYY-MM-DD', async () => {
    const onChange = jest.fn();
    await render(<WebDateField label="Expiry" value="2027-11-25" onChange={onChange} />);
    await fireEvent(screen.getByLabelText('Expiry'), 'change', { currentTarget: { value: '2028-02-29' } });
    expect(onChange).toHaveBeenCalledWith('2028-02-29');
  });

  it('shows an error as an alert, marks the input invalid, and uses the error border', async () => {
    await render(<WebDateField label="Expiry" value="2020-01-01" onChange={jest.fn()} error="Expiry date must be after today" helperText="hint" />);
    const input = screen.getByLabelText('Expiry');
    expect(input.props['aria-invalid']).toBe(true);
    expect(input.props.style).toMatchObject({ borderColor: light.error });
    const alert = screen.getByText('Expiry date must be after today');
    expect(alert.props.role).toBe('alert');
    expect(input.props['aria-describedby']).toBe(alert.props.id);
    expect(screen.queryByText('hint')).toBeNull();
  });

  it('shows a warning (not an error) instead of the helper', async () => {
    await render(<WebDateField label="Expiry" value="2020-01-01" onChange={jest.fn()} warning="Past date" helperText="hint" testID="exp" />);
    const input = screen.getByLabelText('Expiry');
    expect(input.props['aria-invalid']).toBeUndefined();
    const warning = screen.getByTestId('exp-warning');
    expect(warning).toHaveTextContent('Past date');
    expect(warning.props.role).toBeUndefined();
    expect(warning).toHaveStyle({ color: light.warning });
    expect(screen.queryByText('hint')).toBeNull();
  });

  it('shows a focus ring', async () => {
    await render(<WebDateField label="Expiry" value="" onChange={jest.fn()} />);
    await fireEvent(screen.getByLabelText('Expiry'), 'focus');
    expect(screen.getByLabelText('Expiry').props.style).toMatchObject({ borderColor: light.primary, boxShadow: `0 0 0 1px ${light.primary}` });
    await fireEvent(screen.getByLabelText('Expiry'), 'blur');
    expect(screen.getByLabelText('Expiry').props.style).toMatchObject({ boxShadow: 'none' });
  });

  it('calls onFocus when the input gains focus, and still shows the focus ring', async () => {
    const onFocus = jest.fn();
    await render(<WebDateField label="Expiry" value="" onChange={jest.fn()} onFocus={onFocus} />);
    await fireEvent(screen.getByLabelText('Expiry'), 'focus');
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Expiry').props.style).toMatchObject({ borderColor: light.primary });
  });

  it('focuses without an onFocus prop', async () => {
    await render(<WebDateField label="Expiry" value="" onChange={jest.fn()} />);
    await fireEvent(screen.getByLabelText('Expiry'), 'focus');
    expect(screen.getByLabelText('Expiry').props.style).toMatchObject({ borderColor: light.primary });
  });
});

describe('DateField (web) min / max and Clear (VD17–VD19)', () => {
  it('passes min and max to the calendar input', async () => {
    await render(<WebDateField label="Date of Birth" value="" onChange={jest.fn()} min="1900-01-01" max="2026-11-25" />);
    expect(screen.getByLabelText('Date of Birth').props).toMatchObject({ min: '1900-01-01', max: '2026-11-25' });
  });

  it('shows "Clear" only while clearable and non-empty, and clears to an empty value', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<WebDateField label="Date of Birth" value="" onChange={onChange} clearable testID="dob" />);
    expect(screen.queryByRole('button', { name: 'Clear Date of Birth' })).toBeNull();
    await rerender(<WebDateField label="Date of Birth" value="1990-02-03" onChange={onChange} clearable testID="dob" />);
    const clear = screen.getByRole('button', { name: 'Clear Date of Birth' });
    expect(clear).toHaveTextContent('Clear');
    expect(clear).toHaveProp('testID', 'dob-clear');
    // A 44 px touch target, in the input's row.
    expect(clear).toHaveStyle({ minHeight: 44, minWidth: 44 });
    await fireEvent.press(clear);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('hides "Clear" when not editable or not clearable', async () => {
    const { rerender } = await render(<WebDateField label="Date of Birth" value="1990-02-03" onChange={jest.fn()} clearable editable={false} />);
    expect(screen.queryByRole('button', { name: 'Clear Date of Birth' })).toBeNull();
    await rerender(<WebDateField label="Date of Birth" value="1990-02-03" onChange={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Clear Date of Birth' })).toBeNull();
  });
});

describe('DateField (native fallback)', () => {
  it('shows "Clear" only while clearable, editable and non-empty, and clears (VD19)', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<NativeDateField label="Date of Birth" value="1990-02-03" onChange={onChange} clearable testID="dob" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear Date of Birth' }));
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.getByTestId('dob-clear')).toBeOnTheScreen();
    await rerender(<NativeDateField label="Date of Birth" value="" onChange={onChange} clearable testID="dob" />);
    expect(screen.queryByTestId('dob-clear')).toBeNull();
    await rerender(<NativeDateField label="Date of Birth" value="1990-02-03" onChange={onChange} clearable editable={false} testID="dob" />);
    expect(screen.queryByTestId('dob-clear')).toBeNull();
  });

  it('is a YYYY-MM-DD text field with label, helper and change handler', async () => {
    const onChange = jest.fn();
    await render(<NativeDateField label="Expiry" value="2027-11-25" onChange={onChange} helperText="Defaults to 1 year" testID="exp" />);
    const input = screen.getByLabelText('Expiry');
    expect(input).toHaveProp('value', '2027-11-25');
    expect(input).toHaveProp('placeholder', 'YYYY-MM-DD');
    expect(input).toHaveProp('inputMode', 'numeric');
    expect(input).toHaveProp('maxLength', 10);
    expect(screen.getByText('Defaults to 1 year')).toBeOnTheScreen();
    await fireEvent.changeText(input, '2028-01-31');
    expect(onChange).toHaveBeenCalledWith('2028-01-31');
  });

  it('shows the error, or a warning in place of the helper', async () => {
    const { rerender } = await render(
      <NativeDateField label="Expiry" value="2020-01-01" onChange={jest.fn()} error="Bad date" warning="Past date" testID="exp" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Bad date');
    expect(screen.queryByTestId('exp-warning')).toBeNull();
    await rerender(<NativeDateField label="Expiry" value="2020-01-01" onChange={jest.fn()} warning="Past date" helperText="hint" testID="exp" />);
    expect(screen.getByTestId('exp-warning')).toHaveTextContent('Past date');
    expect(screen.getByTestId('exp-warning')).toHaveStyle({ color: light.warning });
    expect(screen.queryByText('hint')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('calls onFocus when the text field gains focus', async () => {
    const onFocus = jest.fn();
    await render(<NativeDateField label="Expiry" value="" onChange={jest.fn()} onFocus={onFocus} />);
    await fireEvent(screen.getByLabelText('Expiry'), 'focus');
    expect(onFocus).toHaveBeenCalledTimes(1);
  });
});
