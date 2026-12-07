import { EMPTY_VENDOR_FORM } from '@/hooks/use-vendor-form';
import type { VendorFormField } from '@/utils/validation';

import { CARD_SIDE_BY_FIELD, cardSideForField, PHOTO_CARD_SIDE } from '../IdCardPreviewPanel';

describe('card-side-fields (card-auto-flip AC13)', () => {
  it('maps every form field, and nothing else', () => {
    // Every key the form holds (VendorFormValues).
    const formKeys = Object.keys(EMPTY_VENDOR_FORM).sort();
    expect(Object.keys(CARD_SIDE_BY_FIELD).sort()).toEqual(formKeys);
  });

  it.each<[VendorFormField, 'front' | 'back' | null]>([
    ['fullName', 'front'],
    ['associationCode', 'front'],
    ['businessType', 'front'],
    ['expiryDate', 'front'],
    ['emergencyContactName', 'back'],
    ['emergencyContactNumber', 'back'],
    ['emergencyContactAddress', 'back'],
    ['businessAddress', null],
    ['contactNumber', null],
    ['sex', null],
    ['birthDate', null],
    ['civilStatus', null],
    ['birthPlace', null],
    ['residentialAddress', null],
    ['registeredBarangay', null],
  ])('%s is printed on %s', (field, side) => {
    expect(CARD_SIDE_BY_FIELD[field]).toBe(side);
    expect(cardSideForField(field)).toBe(side);
  });

  it('the photo is on the front', () => {
    expect(PHOTO_CARD_SIDE).toBe('front');
  });
});
