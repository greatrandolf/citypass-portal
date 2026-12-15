/**
 * VendorFormFields' Date of Birth and Civil Status controls (vendor-dialog-preview, VD17–VD24), for
 * both the Add dialog (`input-`) and row editor (`edit-`) prefixes. Jest resolves the native
 * `DateField` (a text fallback), so the web calendar version is swapped in here to check what the
 * browser gets.
 */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { EMPTY_VENDOR_FORM, useVendorForm } from '@/hooks/use-vendor-form';
import type { VendorFormField, VendorFormValues } from '@/utils/validation';

import { birthDateUnreadableWarning, VendorFormFields } from '../VendorFormFields';

jest.mock('@packages/ui/DateField', () => jest.requireActual('@packages/ui/DateField/DateField.web'));
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

afterEach(() => jest.restoreAllMocks());

type HarnessProps = {
  prefix: string;
  values?: Partial<VendorFormValues>;
  onFieldEdit?: (field: VendorFormField) => void;
  vendorId?: string;
};

let latest: VendorFormValues | null = null;

function Harness({ prefix, values, onFieldEdit, vendorId }: HarnessProps) {
  const form = useVendorForm(() => new Date(), { values: { ...EMPTY_VENDOR_FORM, expiryDate: '2027-11-25', ...values }, photoUri: null });
  // Exposes the form values to the test after each render (not during it).
  useEffect(() => {
    latest = form.values;
  });
  return (
    <VendorFormFields
      form={form}
      twoColumn
      associations={[]}
      associationsError={false}
      onRetryAssociations={() => undefined}
      testIDPrefix={prefix}
      onFieldEdit={onFieldEdit}
      vendorId={vendorId}
    />
  );
}

describe('Vendor ID field (vendor-deactivate AC5)', () => {
  it('the row editor shows the vendor ID first, read-only and monospace', async () => {
    await render(<Harness prefix="edit" vendorId="CEB-VND-2026-0136" />);
    const field = screen.getByLabelText('Vendor ID');
    expect(field).toHaveProp('value', 'CEB-VND-2026-0136');
    expect(field).toHaveProp('editable', false);
    const order = screen.getAllByLabelText(/^(Vendor ID|Vendor Full Name)$/).map((n) => n.props.accessibilityLabel);
    expect(order).toEqual(['Vendor ID', 'Vendor Full Name']);
  });

  it('the Add vendor dialog (no ID yet) has no Vendor ID field', async () => {
    await render(<Harness prefix="input" />);
    expect(screen.queryByLabelText('Vendor ID')).toBeNull();
  });
});

describe.each(['input', 'edit'])('VendorFormFields (%s-)', (prefix) => {
  it('Date of Birth is a calendar date input: optional, max today, min 1900-01-01 (VD17, VD18)', async () => {
    await render(<Harness prefix={prefix} />);
    // The web input carries the test ID as `data-testid` (a DOM attribute).
    const input = screen.getByLabelText('Date of Birth');
    expect(input.type).toBe('input');
    expect(input.props).toMatchObject({
      type: 'date',
      'data-testid': `${prefix}-birth-date`,
      value: '',
      max: '2026-11-25',
      min: '1900-01-01',
    });
    expect(screen.getByText('Optional')).toBeOnTheScreen();
    // Same kind of control as the expiry date.
    expect(screen.getByLabelText('Accreditation Expiry Date').props.type).toBe('date');
    // Empty: no Clear button.
    expect(screen.queryByTestId(`${prefix}-birth-date-clear`)).toBeNull();
  });

  it('a picked date is stored as YYYY-MM-DD; Clear empties it (VD19, VD20)', async () => {
    const onFieldEdit = jest.fn();
    await render(<Harness prefix={prefix} onFieldEdit={onFieldEdit} />);
    await fireEvent(screen.getByLabelText('Date of Birth'), 'focus');
    expect(onFieldEdit).toHaveBeenLastCalledWith('birthDate');
    await fireEvent(screen.getByLabelText('Date of Birth'), 'change', { currentTarget: { value: '1990-02-03' } });
    expect(latest?.birthDate).toBe('1990-02-03');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear Date of Birth' }));
    expect(latest?.birthDate).toBe('');
    expect(screen.getByLabelText('Date of Birth')).toHaveProp('value', '');
  });

  it('web: a stored birth date that is not a valid date is named in a warning and left as is (D6)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<Harness prefix={prefix} values={{ birthDate: '03/04/1980' }} />);
    expect(screen.getByTestId(`${prefix}-birth-date-warning`)).toHaveTextContent(birthDateUnreadableWarning('03/04/1980'));
    expect(latest?.birthDate).toBe('03/04/1980');
    // Clearing it (or picking a date) removes the warning.
    await fireEvent.press(screen.getByRole('button', { name: 'Clear Date of Birth' }));
    expect(screen.queryByTestId(`${prefix}-birth-date-warning`)).toBeNull();
  });

  it('native: no warning while a date is half typed', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Harness prefix={prefix} values={{ birthDate: '1990-0' }} />);
    expect(screen.queryByTestId(`${prefix}-birth-date-warning`)).toBeNull();
  });

  it('Civil Status: picking a status stores its label; "Not set" stores an empty value (VD21, VD22)', async () => {
    const onFieldEdit = jest.fn();
    await render(<Harness prefix={prefix} onFieldEdit={onFieldEdit} />);
    const trigger = screen.getByTestId(`${prefix}-civil-status`);
    expect(trigger).toHaveTextContent('Not set');
    await fireEvent.press(trigger);
    const list = within(screen.getByTestId(`${prefix}-civil-status-options`));
    expect(list.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([
      'Not set',
      'Single',
      'Married',
      'Widowed',
      'Separated',
      'Annulled',
    ]);
    await fireEvent.press(list.getByRole('radio', { name: 'Married' }));
    expect(latest?.civilStatus).toBe('Married');
    expect(onFieldEdit).toHaveBeenLastCalledWith('civilStatus');
    await fireEvent.press(screen.getByTestId(`${prefix}-civil-status`));
    await fireEvent.press(within(screen.getByTestId(`${prefix}-civil-status-options`)).getByRole('radio', { name: 'Not set' }));
    expect(latest?.civilStatus).toBe('');
  });

  it('Civil Status: a legacy "SINGLE" checks Single and re-picking it keeps the stored text (VD23)', async () => {
    const onFieldEdit = jest.fn();
    await render(<Harness prefix={prefix} values={{ civilStatus: 'SINGLE' }} onFieldEdit={onFieldEdit} />);
    expect(screen.getByTestId(`${prefix}-civil-status`)).toHaveTextContent('Single');
    await fireEvent.press(screen.getByTestId(`${prefix}-civil-status`));
    const single = within(screen.getByTestId(`${prefix}-civil-status-options`)).getByRole('radio', { name: 'Single' });
    expect(single).toBeChecked();
    await fireEvent.press(single);
    expect(latest?.civilStatus).toBe('SINGLE');
    expect(onFieldEdit).not.toHaveBeenCalled();
  });

  it('Civil Status: an unknown value is listed last as "(current value)", checked, and kept until replaced (VD24)', async () => {
    await render(<Harness prefix={prefix} values={{ civilStatus: 'LIVE-IN' }} />);
    expect(screen.getByTestId(`${prefix}-civil-status`)).toHaveTextContent('LIVE-IN (current value)');
    await fireEvent.press(screen.getByTestId(`${prefix}-civil-status`));
    const radios = within(screen.getByTestId(`${prefix}-civil-status-options`)).getAllByRole('radio');
    expect(radios).toHaveLength(7);
    expect(radios[6]).toHaveProp('accessibilityLabel', 'LIVE-IN (current value)');
    expect(radios[6]).toBeChecked();
    await fireEvent.press(radios[6]);
    expect(latest?.civilStatus).toBe('LIVE-IN');
    await fireEvent.press(screen.getByTestId(`${prefix}-civil-status`));
    await fireEvent.press(within(screen.getByTestId(`${prefix}-civil-status-options`)).getByRole('radio', { name: 'Separated' }));
    expect(latest?.civilStatus).toBe('Separated');
  });
});
