import { initialVendorForm } from '@/hooks/use-vendor-form';

import { DRAFT_VENDOR_ID_PLACEHOLDER, draftCardData } from '../AddVendorDialog/draft-card-data';

const ASSOCIATIONS = [
  { code: 'TVA', name: 'TEST VENDORS ASSOCIATION' },
  { code: 'SVA', name: 'SAMPLE VENDORS ASSOCIATION' },
];

const values = (patch: Partial<ReturnType<typeof initialVendorForm>> = {}) => ({
  ...initialVendorForm(new Date(2026, 10, 25)),
  ...patch,
});

describe('draftCardData', () => {
  it('builds the card from the values as typed, with the next ID and no QR', () => {
    const card = draftCardData(
      values({ fullName: 'Echo Testvendor', associationCode: 'SVA', businessType: 'Dry goods' }),
      'file:///photo.jpg',
      'CEB-VND-2026-0005',
      ASSOCIATIONS,
    );
    expect(card).toEqual({
      vendorId: 'CEB-VND-2026-0005',
      fullName: 'Echo Testvendor',
      associationName: 'SAMPLE VENDORS ASSOCIATION',
      associationCode: 'SVA',
      businessType: 'Dry goods',
      expiryDate: '2027-11-25',
      photoUri: 'file:///photo.jpg',
      qrToken: null,
      emergencyContactName: '',
      emergencyContactAddress: '',
      emergencyContactNumber: '',
    });
    expect(card.qrPlaceholder).toBeUndefined();
  });

  it('looks the association name up by code; unknown or missing gives an empty name', () => {
    expect(draftCardData(values({ associationCode: 'TVA' }), null, 'X', ASSOCIATIONS).associationName).toBe('TEST VENDORS ASSOCIATION');
    expect(draftCardData(values({ associationCode: 'ZZZ' }), null, 'X', ASSOCIATIONS)).toMatchObject({
      associationName: '',
      associationCode: 'ZZZ',
    });
    expect(draftCardData(values({ associationCode: 'TVA' }), null, 'X', undefined).associationName).toBe('');
  });

  it('shows a dash while the next ID loads (undefined) or when none are left (null)', () => {
    expect(DRAFT_VENDOR_ID_PLACEHOLDER).toBe('—');
    expect(draftCardData(values(), null, undefined, ASSOCIATIONS).vendorId).toBe('—');
    expect(draftCardData(values(), null, null, ASSOCIATIONS).vendorId).toBe('—');
  });

  it('passes the emergency contact through as typed (the card formats it)', () => {
    const card = draftCardData(
      values({ emergencyContactName: '  Echo Contact ', emergencyContactNumber: '0918 000 5006', emergencyContactAddress: 'Lane 1' }),
      null,
      'X',
      ASSOCIATIONS,
    );
    expect(card).toMatchObject({
      emergencyContactName: '  Echo Contact ',
      emergencyContactNumber: '0918 000 5006',
      emergencyContactAddress: 'Lane 1',
      photoUri: null,
      qrToken: null,
    });
  });
});
