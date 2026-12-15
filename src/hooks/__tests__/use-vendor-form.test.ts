import { act, renderHook } from '@testing-library/react-native';

import { useVendorForm, vendorToFormValues } from '@/hooks/use-vendor-form';

import { TEST_VENDORS } from '../../../jest/fakes';

const now = () => new Date(2026, 10, 25);

describe('useVendorForm', () => {
  it('hides errors until submit, then validates live, and resets', async () => {
    const { result } = await renderHook(() => useVendorForm(now));
    expect(result.current.errors).toEqual({});
    expect(result.current.values.expiryDate).toBe('2027-11-25');
    let out: ReturnType<typeof result.current.submit> = null;
    await act(async () => {
      out = result.current.submit();
    });
    expect(out).toBeNull();
    expect(result.current.errors.fullName).toBe("Enter the vendor's full name");

    await act(async () => {
      result.current.setField('fullName', 'Testa Vendor');
      result.current.setField('associationCode', 'TVA');
      result.current.setField('businessType', 'Dry goods');
      result.current.setField('businessAddress', 'Test Street 1');
      result.current.setField('contactNumber', '0917 000 5004');
      result.current.setField('sex', 'M');
      result.current.setField('expiryDate', '2027-01-30');
      result.current.setPhoto('data:image/png;base64,AA');
    });
    expect(result.current.errors).toEqual({});
    expect(result.current.isDirty).toBe(true);
    await act(async () => {
      out = result.current.submit();
    });
    expect(out).toEqual({
      fullName: 'Testa Vendor',
      associationCode: 'TVA',
      businessType: 'Dry goods',
      businessAddress: 'Test Street 1',
      contactNumber: '09170005004',
      sex: 'M',
      birthDate: null,
      civilStatus: null,
      birthPlace: null,
      residentialAddress: null,
      registeredBarangay: null,
      emergencyContactName: null,
      emergencyContactAddress: null,
      emergencyContactNumber: null,
      expiryDate: '2027-01-30',
      photoUri: 'data:image/png;base64,AA',
    });

    await act(async () => result.current.reset());
    expect(result.current.values.fullName).toBe('');
    // A fresh form defaults the expiry to today + 1 year.
    expect(result.current.values.expiryDate).toBe('2027-11-25');
    expect(result.current.photoUri).toBeNull();
    expect(result.current.errors).toEqual({});
    expect(result.current.isDirty).toBe(false);
  });

  it('edit mode: starts prefilled, tracks field/photo changes, reset restores, reset(next) rebases (VE2, VE3)', async () => {
    const alpha = TEST_VENDORS[0];
    const initial = { values: vendorToFormValues(alpha), photoUri: 'https://example.test/a.jpg' };
    expect(initial.values).toMatchObject({ fullName: 'Alpha Testvendor', sex: 'F', contactNumber: '09170000001', birthPlace: 'TEST TOWN' });
    expect(vendorToFormValues(TEST_VENDORS[1])).toMatchObject({ sex: '', contactNumber: '', birthDate: '' });

    const { result } = await renderHook(() => useVendorForm(now, initial));
    expect(result.current.values).toEqual(initial.values);
    expect(result.current.hasFieldChanges).toBe(false);
    expect(result.current.hasPhotoChange).toBe(false);

    await act(async () => {
      result.current.setField('fullName', 'Alpha Renamed');
      result.current.setPhoto(null);
    });
    expect(result.current.hasFieldChanges).toBe(true);
    expect(result.current.hasPhotoChange).toBe(true);
    // Typing the original value back is not a change.
    await act(async () => result.current.setField('fullName', 'Alpha Testvendor'));
    expect(result.current.hasFieldChanges).toBe(false);

    await act(async () => result.current.reset());
    expect(result.current.photoUri).toBe('https://example.test/a.jpg');

    const next = { values: { ...initial.values, fullName: 'Saved Name' }, photoUri: null };
    await act(async () => result.current.reset(next));
    expect(result.current.values.fullName).toBe('Saved Name');
    await act(async () => result.current.setField('fullName', 'Other'));
    await act(async () => result.current.reset());
    expect(result.current.values.fullName).toBe('Saved Name');
    expect(result.current.photoUri).toBeNull();
  });

  it('server field errors show until that field is edited', async () => {
    const { result } = await renderHook(() => useVendorForm(now));
    await act(async () => result.current.setServerErrors({ associationCode: 'Select an association', bogus: 'ignored' }));
    expect(result.current.errors).toEqual({ associationCode: 'Select an association' });
    await act(async () => result.current.setField('associationCode', 'SVA'));
    expect(result.current.errors).toEqual({});
  });
});

describe('useVendorForm past expiry', () => {
  const fill = (form: ReturnType<typeof useVendorForm>, expiryDate: string) => {
    form.setField('fullName', 'Testa Vendor');
    form.setField('associationCode', 'TVA');
    form.setField('businessType', 'Dry goods');
    form.setField('businessAddress', 'Test Street 1');
    form.setField('expiryDate', expiryDate);
  };

  it('live (default): a past expiry is an error and blocks submit, with no warning', async () => {
    const { result } = await renderHook(() => useVendorForm(now));
    await act(async () => fill(result.current, '2026-11-24'));
    expect(result.current.expiryWarning).toBeUndefined();
    let out: ReturnType<typeof result.current.submit> = null;
    await act(async () => {
      out = result.current.submit();
    });
    expect(out).toBeNull();
    expect(result.current.errors.expiryDate).toBe('Expiry date must be after today');
  });

  it('emulators: a past expiry shows a warning, not an error, and submits', async () => {
    const { result } = await renderHook(() => useVendorForm(now, undefined, { allowPastExpiry: true }));
    await act(async () => fill(result.current, '2026-11-24'));
    expect(result.current.expiryWarning).toBe('This date has passed — the QR will scan as expired (testing only)');
    let out: ReturnType<typeof result.current.submit> = null;
    await act(async () => {
      out = result.current.submit();
    });
    expect(out).toMatchObject({ expiryDate: '2026-11-24' });
    expect(result.current.errors).toEqual({});
    await act(async () => result.current.setField('expiryDate', '2027-01-30'));
    expect(result.current.expiryWarning).toBeUndefined();
  });
});

/** ci-location-live-view AC16 / AC21: the row editor's read-only address (`lockedAddress`). */
describe('useVendorForm lockedAddress', () => {
  it('an imported vendor with a blank address can be submitted; without the option it cannot', async () => {
    const blank = { values: { ...vendorToFormValues(TEST_VENDORS[0]), businessAddress: '', expiryDate: '2027-11-24' }, photoUri: null };
    expect(blank.values).not.toHaveProperty('businessLocation');
    const locked = await renderHook(() => useVendorForm(now, blank, { lockedAddress: true }));
    await act(async () => locked.result.current.setField('businessType', 'Fruit'));
    let out: ReturnType<typeof locked.result.current.submit> = null;
    await act(async () => {
      out = locked.result.current.submit();
    });
    expect(out).toMatchObject({ businessType: 'Fruit', businessAddress: '' });
    expect(out).not.toHaveProperty('businessLocation');

    const open = await renderHook(() => useVendorForm(now, blank));
    await act(async () => {
      out = open.result.current.submit();
    });
    expect(out).toBeNull();
    expect(open.result.current.errors.businessAddress).toBe('Enter the business address');
  });
});

describe('useVendorForm syncSavedField (ci-location-live-view Addendum B1)', () => {
  it('moves a saved address into values and baseline, keeping other unsaved edits', async () => {
    const initial = { values: { ...vendorToFormValues(TEST_VENDORS[0]), expiryDate: '2027-11-24' }, photoUri: null };
    const { result } = await renderHook(() => useVendorForm(now, initial, { lockedAddress: true }));
    await act(async () => result.current.syncSavedField('businessAddress', '1 Test Road, Cebu City'));
    expect(result.current.values.businessAddress).toBe('1 Test Road, Cebu City');
    expect(result.current.hasFieldChanges).toBe(false);

    await act(async () => result.current.setField('contactNumber', '09170009999'));
    await act(async () => result.current.syncSavedField('businessAddress', '2 Test Road, Cebu City'));
    expect(result.current.values).toMatchObject({ businessAddress: '2 Test Road, Cebu City', contactNumber: '09170009999' });
    expect(result.current.hasFieldChanges).toBe(true);
    // Reverting the other edit leaves no change: the synced address is part of the baseline.
    await act(async () => result.current.setField('contactNumber', initial.values.contactNumber));
    expect(result.current.hasFieldChanges).toBe(false);
    await act(async () => result.current.reset());
    expect(result.current.values.businessAddress).toBe('2 Test Road, Cebu City');
  });
});
