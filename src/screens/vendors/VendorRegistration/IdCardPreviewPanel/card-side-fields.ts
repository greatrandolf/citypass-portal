import type { VendorFormField } from '@/utils/validation';

import type { CardSide } from './IdCardPreviewPanel';

/**
 * The card side each editable form field is printed on, so the preview can turn to the side being
 * edited. `null`: printed on neither side (editing it leaves the card as it is).
 *
 * Source of truth: `src/components/IdCard/IdCard.tsx` (front) and
 * `src/components/IdCardBack/IdCardBack.tsx` (back). The association is also in the back's terms
 * of use, but its primary place is the front line. A `Record` over the field union makes `tsc`
 * reject a new form field until it is mapped here.
 */
export const CARD_SIDE_BY_FIELD: Readonly<Record<VendorFormField, CardSide | null>> = {
  fullName: 'front',
  associationCode: 'front',
  businessType: 'front',
  expiryDate: 'front',
  businessAddress: null,
  contactNumber: null,
  sex: null,
  birthDate: null,
  civilStatus: null,
  birthPlace: null,
  residentialAddress: null,
  registeredBarangay: null,
  emergencyContactName: 'back',
  emergencyContactNumber: 'back',
  emergencyContactAddress: 'back',
};

/** The photo is printed on the front. */
export const PHOTO_CARD_SIDE: CardSide = 'front';

/** The side `field` is printed on, or `null` when it is on neither side. */
export function cardSideForField(field: VendorFormField): CardSide | null {
  return CARD_SIDE_BY_FIELD[field];
}
