import type { Association } from '@/services';
import type { IdCardData } from '@/utils/id-card-html';
import type { VendorFormValues } from '@/utils/validation';

/** Shown in place of the vendor ID while the next ID loads or when no IDs are left. */
export const DRAFT_VENDOR_ID_PLACEHOLDER = '—';

/**
 * The Add vendor dialog's live card: the values as typed, the ID the vendor will get, and no QR
 * (`qrToken: null`, so the card shows `QR_PLACEHOLDER_TEXT` until the ID is issued). Pure.
 */
export function draftCardData(
  values: VendorFormValues,
  photoUri: string | null,
  nextId: string | null | undefined,
  associations: readonly Association[] | undefined,
): IdCardData {
  const association = associations?.find((a) => a.code === values.associationCode);
  return {
    vendorId: nextId ?? DRAFT_VENDOR_ID_PLACEHOLDER,
    fullName: values.fullName,
    associationName: association?.name ?? '',
    associationCode: values.associationCode,
    businessType: values.businessType,
    expiryDate: values.expiryDate,
    photoUri,
    qrToken: null,
    // The back shows the emergency contact as typed (the card trims and formats it).
    emergencyContactName: values.emergencyContactName,
    emergencyContactAddress: values.emergencyContactAddress,
    emergencyContactNumber: values.emergencyContactNumber,
  };
}
