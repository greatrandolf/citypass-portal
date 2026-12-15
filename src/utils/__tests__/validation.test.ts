import {
  EXPIRY_PAST_WARNING,
  expiryWarning,
  normalizePhone,
  toVendorDetails,
  validateLogin,
  validateVendorForm,
  VENDOR_FORM_MESSAGES as M,
  type VendorFormValues,
} from '@/utils/validation';

const today = new Date(2026, 10, 25);
const valid: VendorFormValues = {
  fullName: "Testa O'Vendor-Example",
  associationCode: 'TVA',
  businessType: 'Dry goods',
  businessAddress: 'Test Street 1',
  contactNumber: '0917 000 5003',
  sex: 'F',
  birthDate: '1990-02-03',
  civilStatus: 'Single',
  birthPlace: 'Test Town',
  residentialAddress: 'Test Road 2',
  registeredBarangay: 'Test Barangay',
  emergencyContactName: 'Testo Contacta',
  emergencyContactAddress: 'Test Lane 3',
  emergencyContactNumber: '0918 000 1111',
  expiryDate: '2027-11-24',
};
const blankOptional = {
  contactNumber: '',
  sex: '',
  birthDate: '',
  civilStatus: '',
  birthPlace: '',
  residentialAddress: '',
  registeredBarangay: '',
  emergencyContactName: '',
  emergencyContactAddress: '',
  emergencyContactNumber: '',
} as const;

describe("validateLogin (AC4′)", () => {
  it('requires both fields', () => {
    expect(validateLogin({ email: '  ', password: '' })).toEqual({
      email: 'Enter your email',
      password: 'Enter your password',
    });
  });
  it('requires a valid email address', () => {
    expect(validateLogin({ email: 'officer@', password: 'x' }).email).toBe('Enter a valid email address');
    expect(validateLogin({ email: 'officer', password: 'x' }).email).toBe('Enter a valid email address');
    expect(validateLogin({ email: ' a@b.ph ', password: 'x' })).toEqual({});
  });
});

describe('normalizePhone', () => {
  it('removes spaces and dashes', () => {
    expect(normalizePhone('0917-000 5003')).toBe('09170005003');
  });
});

describe('validateVendorForm (AC17, AI4)', () => {
  it('accepts valid input, with or without the optional fields', () => {
    expect(validateVendorForm(valid, today)).toEqual({});
    expect(validateVendorForm({ ...valid, ...blankOptional }, today)).toEqual({});
    expect(validateVendorForm({ ...valid, contactNumber: '+63 917-000-5003' }, today)).toEqual({});
    expect(validateVendorForm({ ...valid, fullName: 'José Niño' }, today)).toEqual({});
    expect(validateVendorForm({ ...valid, fullName: 'TESTER, ALPHA B.' }, today)).toEqual({});
  });

  it('flags every empty required field', () => {
    const empty: VendorFormValues = {
      ...valid,
      ...blankOptional,
      fullName: '',
      associationCode: '',
      businessType: '',
      businessAddress: '',
      expiryDate: '',
    };
    expect(validateVendorForm(empty, today)).toEqual({
      fullName: M.nameRequired,
      associationCode: M.associationRequired,
      businessType: M.businessTypeRequired,
      businessAddress: M.businessAddressRequired,
      expiryDate: M.expiryRequired,
    });
  });

  it.each([
    [{ fullName: 'A' }, 'fullName', M.nameLength],
    [{ fullName: 'A'.repeat(81) }, 'fullName', M.nameLength],
    [{ fullName: 'R2-D2 Vendor' }, 'fullName', M.nameChars],
    [{ businessType: 'X'.repeat(81) }, 'businessType', M.businessTypeLength],
    [{ businessAddress: 'X'.repeat(201) }, 'businessAddress', M.businessAddressLength],
    [{ contactNumber: '0817 000 5003' }, 'contactNumber', M.contactFormat],
    [{ contactNumber: '+63817 000 5003' }, 'contactNumber', M.contactFormat],
    [{ contactNumber: '0917000500' }, 'contactNumber', M.contactFormat],
    [{ birthDate: '02/03/1990' }, 'birthDate', M.birthDateFormat],
    [{ birthDate: '2026-11-26' }, 'birthDate', M.birthDatePast],
    [{ civilStatus: 'X'.repeat(41) }, 'civilStatus', M.civilStatusLength],
    [{ birthPlace: 'X'.repeat(121) }, 'birthPlace', M.birthPlaceLength],
    [{ residentialAddress: 'X'.repeat(201) }, 'residentialAddress', M.residentialAddressLength],
    [{ registeredBarangay: 'X'.repeat(81) }, 'registeredBarangay', M.registeredBarangayLength],
    [{ emergencyContactName: 'X'.repeat(81) }, 'emergencyContactName', M.emergencyContactNameLength],
    [{ emergencyContactAddress: 'X'.repeat(201) }, 'emergencyContactAddress', M.emergencyContactAddressLength],
    [{ emergencyContactNumber: '12345' }, 'emergencyContactNumber', M.emergencyContactNumberFormat],
    [{ emergencyContactNumber: '0817 000 5003' }, 'emergencyContactNumber', M.emergencyContactNumberFormat],
    [{ expiryDate: '2027-02-30' }, 'expiryDate', M.expiryFormat],
    [{ expiryDate: '24/11/2027' }, 'expiryDate', M.expiryFormat],
    [{ expiryDate: '2026-11-25' }, 'expiryDate', M.expiryFuture],
    [{ expiryDate: '2025-01-01' }, 'expiryDate', M.expiryFuture],
  ] as const)('%o -> %s error', (patch, field, message) => {
    expect(validateVendorForm({ ...valid, ...patch }, today)).toEqual({ [field]: message });
  });
});

describe('toVendorDetails', () => {
  it('normalizes text and phone; blank optional fields become null', () => {
    expect(toVendorDetails({ ...valid, fullName: '  Testa   Vendor ', contactNumber: '0917-000 5003' })).toMatchObject({
      fullName: 'Testa Vendor',
      contactNumber: '09170005003',
      sex: 'F',
      birthDate: '1990-02-03',
    });
    expect(toVendorDetails({ ...valid, ...blankOptional })).toEqual({
      fullName: valid.fullName,
      associationCode: 'TVA',
      businessType: 'Dry goods',
      businessAddress: 'Test Street 1',
      contactNumber: null,
      sex: null,
      birthDate: null,
      civilStatus: null,
      birthPlace: null,
      residentialAddress: null,
      registeredBarangay: null,
      emergencyContactName: null,
      emergencyContactAddress: null,
      emergencyContactNumber: null,
      expiryDate: '2027-11-24',
    });
  });

  it('normalizes the emergency contact like the vendor contact', () => {
    expect(
      toVendorDetails({
        ...valid,
        emergencyContactName: '  Testo   Contacta ',
        emergencyContactAddress: ' Test  Lane 3 ',
        emergencyContactNumber: '+63 918-000-1111',
      }),
    ).toMatchObject({
      emergencyContactName: 'Testo Contacta',
      emergencyContactAddress: 'Test Lane 3',
      emergencyContactNumber: '+639180001111',
    });
  });
});

describe('past expiry (emulator-only testing aid)', () => {
  it.each(['2026-11-25', '2026-11-24', '2020-01-01'])('live mode (default) blocks %s', (expiryDate) => {
    expect(validateVendorForm({ ...valid, expiryDate }, today)).toEqual({ expiryDate: M.expiryFuture });
    expect(validateVendorForm({ ...valid, expiryDate }, today, { allowPastExpiry: false })).toEqual({
      expiryDate: M.expiryFuture,
    });
    expect(expiryWarning({ expiryDate }, today)).toBeUndefined();
  });

  it.each(['2026-11-25', '2026-11-24', '2020-01-01'])('allowPastExpiry accepts %s with a warning', (expiryDate) => {
    expect(validateVendorForm({ ...valid, expiryDate }, today, { allowPastExpiry: true })).toEqual({});
    expect(expiryWarning({ expiryDate }, today, { allowPastExpiry: true })).toBe(EXPIRY_PAST_WARNING);
  });

  it('allowPastExpiry keeps the required and format rules; no warning for future or invalid dates', () => {
    const opts = { allowPastExpiry: true };
    expect(validateVendorForm({ ...valid, expiryDate: '' }, today, opts)).toEqual({ expiryDate: M.expiryRequired });
    expect(validateVendorForm({ ...valid, expiryDate: '2026-02-30' }, today, opts)).toEqual({ expiryDate: M.expiryFormat });
    expect(expiryWarning({ expiryDate: '2026-11-26' }, today, opts)).toBeUndefined();
    expect(expiryWarning({ expiryDate: '2026-02-30' }, today, opts)).toBeUndefined();
    expect(expiryWarning({ expiryDate: '' }, today, opts)).toBeUndefined();
  });
});

/** ci-location-live-view AC16: no pin in the form; the row editor's address rules are waived. */
describe('locked address and no pin (AC16)', () => {
  it('toVendorDetails returns no businessLocation', () => {
    expect(toVendorDetails(valid)).not.toHaveProperty('businessLocation');
  });

  it('lockedAddress: an empty or too-long address is not an error', () => {
    expect(validateVendorForm({ ...valid, businessAddress: '' }, today, { lockedAddress: true })).toEqual({});
    expect(validateVendorForm({ ...valid, businessAddress: 'x'.repeat(201) }, today, { lockedAddress: true })).toEqual({});
  });

  it('without the option the address rules are unchanged', () => {
    expect(validateVendorForm({ ...valid, businessAddress: '' }, today)).toEqual({ businessAddress: M.businessAddressRequired });
    expect(validateVendorForm({ ...valid, businessAddress: 'x'.repeat(201) }, today, { lockedAddress: false })).toEqual({
      businessAddress: M.businessAddressLength,
    });
  });
});
