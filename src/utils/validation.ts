import type { Sex, VendorDetails } from '@/services/vendors';
import { daysFromToday, parseIsoDate } from '@/utils/dates';

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export type LoginValues = { email: string; password: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LOGIN_MESSAGES = {
  emailRequired: 'Enter your email',
  emailFormat: 'Enter a valid email address',
  passwordRequired: 'Enter your password',
} as const;

export function validateLogin({ email, password }: LoginValues): FieldErrors<keyof LoginValues> {
  const errors: FieldErrors<keyof LoginValues> = {};
  const value = email.trim();
  if (!value) errors.email = LOGIN_MESSAGES.emailRequired;
  else if (!EMAIL.test(value)) errors.email = LOGIN_MESSAGES.emailFormat;
  if (!password) errors.password = LOGIN_MESSAGES.passwordRequired;
  return errors;
}

/** Removes spaces and dashes from a phone number. */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s-]/g, '');
}

const PH_MOBILE = /^(09\d{9}|\+639\d{9})$/;

export function isValidPhMobile(raw: string): boolean {
  return PH_MOBILE.test(normalizePhone(raw));
}

/** Registration form values as typed. Optional fields are '' when empty. */
export type VendorFormValues = {
  fullName: string;
  associationCode: string;
  businessType: string;
  businessAddress: string;
  contactNumber: string;
  sex: Sex | '';
  birthDate: string;
  civilStatus: string;
  birthPlace: string;
  residentialAddress: string;
  registeredBarangay: string;
  emergencyContactName: string;
  emergencyContactAddress: string;
  emergencyContactNumber: string;
  expiryDate: string;
};

export type VendorFormField = keyof VendorFormValues;

/** Max lengths of the free-text fields (same as the backend). */
export const TEXT_LIMITS = {
  businessType: 80,
  businessAddress: 200,
  civilStatus: 40,
  birthPlace: 120,
  residentialAddress: 200,
  registeredBarangay: 80,
  emergencyContactName: 80,
  emergencyContactAddress: 200,
} as const;

// Letters (including accented Latin letters such as ñ), spaces, and . , ' -
// (commas: association lists write names as "LAST, FIRST MIDDLE").
const NAME_CHARS = /^[A-Za-zÀ-ÖØ-öø-ÿ .,'-]+$/;

export const VENDOR_FORM_MESSAGES = {
  nameRequired: "Enter the vendor's full name",
  nameLength: 'Name must be 2 to 80 characters',
  nameChars: "Use letters, spaces, and . , ' - only",
  associationRequired: 'Select an association',
  businessTypeRequired: 'Enter the type of business',
  businessTypeLength: `Type of business must be ${TEXT_LIMITS.businessType} characters or fewer`,
  businessAddressRequired: 'Enter the business address',
  businessAddressLength: `Business address must be ${TEXT_LIMITS.businessAddress} characters or fewer`,
  contactFormat: 'Enter a PH mobile number (09XXXXXXXXX or +639XXXXXXXXX)',
  sexFormat: 'Choose F or M',
  birthDateFormat: 'Enter a real date as YYYY-MM-DD',
  birthDatePast: 'Date of birth must be in the past',
  civilStatusLength: `Civil status must be ${TEXT_LIMITS.civilStatus} characters or fewer`,
  birthPlaceLength: `Place of birth must be ${TEXT_LIMITS.birthPlace} characters or fewer`,
  residentialAddressLength: `Residential address must be ${TEXT_LIMITS.residentialAddress} characters or fewer`,
  registeredBarangayLength: `Registered barangay must be ${TEXT_LIMITS.registeredBarangay} characters or fewer`,
  emergencyContactNameLength: `Emergency contact name must be ${TEXT_LIMITS.emergencyContactName} characters or fewer`,
  emergencyContactAddressLength: `Emergency contact address must be ${TEXT_LIMITS.emergencyContactAddress} characters or fewer`,
  emergencyContactNumberFormat: 'Enter a PH mobile number (09XXXXXXXXX or +639XXXXXXXXX)',
  expiryRequired: 'Enter the accreditation expiry date',
  expiryFormat: 'Enter a real date as YYYY-MM-DD',
  expiryFuture: 'Expiry date must be after today',
} as const;

/** Shown (not as an error) under a past/today expiry when `allowPastExpiry` is on. */
export const EXPIRY_PAST_WARNING = 'This date has passed — the QR will scan as expired (testing only)';

export type VendorFormOptions = {
  /**
   * Accept an expiry today or in the past (format and required rules still apply). Only true when
   * the portal runs against the Firebase emulators (`allowPastExpiryForTesting`).
   */
  allowPastExpiry?: boolean;
  /**
   * The business address is read-only (the row editor, ci-location-live-view Q3): its required and
   * length rules are skipped, so an imported vendor with a blank address can still be saved.
   */
  lockedAddress?: boolean;
};

/** True when `expiry` is a valid date that is today or earlier. */
function isPastOrToday(expiry: string, today: Date): boolean {
  return !!parseIsoDate(expiry) && (daysFromToday(expiry, today) ?? 0) <= 0;
}

/** The past-expiry warning, when past expiries are allowed and the date is today or earlier. */
export function expiryWarning(values: Pick<VendorFormValues, 'expiryDate'>, today: Date, options: VendorFormOptions = {}): string | undefined {
  return options.allowPastExpiry && isPastOrToday(values.expiryDate.trim(), today) ? EXPIRY_PAST_WARNING : undefined;
}

/** Trims and collapses runs of whitespace. */
export function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

type LimitedField = keyof typeof TEXT_LIMITS;

function tooLong(values: VendorFormValues, field: LimitedField): boolean {
  return cleanText(values[field]).length > TEXT_LIMITS[field];
}

export function validateVendorForm(
  values: VendorFormValues,
  today: Date,
  options: VendorFormOptions = {},
): FieldErrors<VendorFormField> {
  const m = VENDOR_FORM_MESSAGES;
  const errors: FieldErrors<VendorFormField> = {};

  const name = cleanText(values.fullName);
  if (!name) errors.fullName = m.nameRequired;
  else if (name.length < 2 || name.length > 80) errors.fullName = m.nameLength;
  else if (!NAME_CHARS.test(name)) errors.fullName = m.nameChars;

  if (!values.associationCode.trim()) errors.associationCode = m.associationRequired;

  if (!cleanText(values.businessType)) errors.businessType = m.businessTypeRequired;
  else if (tooLong(values, 'businessType')) errors.businessType = m.businessTypeLength;

  if (!options.lockedAddress) {
    if (!cleanText(values.businessAddress)) errors.businessAddress = m.businessAddressRequired;
    else if (tooLong(values, 'businessAddress')) errors.businessAddress = m.businessAddressLength;
  }

  const phone = values.contactNumber.trim();
  if (phone && !isValidPhMobile(phone)) errors.contactNumber = m.contactFormat;

  if (values.sex && values.sex !== 'F' && values.sex !== 'M') errors.sex = m.sexFormat;

  const birth = values.birthDate.trim();
  if (birth) {
    if (!parseIsoDate(birth)) errors.birthDate = m.birthDateFormat;
    else if ((daysFromToday(birth, today) ?? 1) > 0) errors.birthDate = m.birthDatePast;
  }

  if (tooLong(values, 'civilStatus')) errors.civilStatus = m.civilStatusLength;
  if (tooLong(values, 'birthPlace')) errors.birthPlace = m.birthPlaceLength;
  if (tooLong(values, 'residentialAddress')) errors.residentialAddress = m.residentialAddressLength;
  if (tooLong(values, 'registeredBarangay')) errors.registeredBarangay = m.registeredBarangayLength;
  if (tooLong(values, 'emergencyContactName')) errors.emergencyContactName = m.emergencyContactNameLength;
  if (tooLong(values, 'emergencyContactAddress')) errors.emergencyContactAddress = m.emergencyContactAddressLength;
  const emergencyPhone = values.emergencyContactNumber.trim();
  if (emergencyPhone && !isValidPhMobile(emergencyPhone)) errors.emergencyContactNumber = m.emergencyContactNumberFormat;

  const expiry = values.expiryDate.trim();
  if (!expiry) errors.expiryDate = m.expiryRequired;
  else if (!parseIsoDate(expiry)) errors.expiryDate = m.expiryFormat;
  else if (!options.allowPastExpiry && isPastOrToday(expiry, today)) errors.expiryDate = m.expiryFuture;

  return errors;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

function orNull(value: string): string | null {
  const text = cleanText(value);
  return text ? text : null;
}

/** Normalized service values from a valid form (blank optional fields become null). */
export function toVendorDetails(
  values: VendorFormValues,
): VendorDetails & { expiryDate: string } {
  const phone = normalizePhone(values.contactNumber.trim());
  const emergencyPhone = normalizePhone(values.emergencyContactNumber.trim());
  return {
    fullName: cleanText(values.fullName),
    associationCode: values.associationCode.trim(),
    businessType: cleanText(values.businessType),
    businessAddress: cleanText(values.businessAddress),
    contactNumber: phone ? phone : null,
    sex: values.sex === '' ? null : values.sex,
    birthDate: orNull(values.birthDate),
    civilStatus: orNull(values.civilStatus),
    birthPlace: orNull(values.birthPlace),
    residentialAddress: orNull(values.residentialAddress),
    registeredBarangay: orNull(values.registeredBarangay),
    emergencyContactName: orNull(values.emergencyContactName),
    emergencyContactAddress: orNull(values.emergencyContactAddress),
    emergencyContactNumber: emergencyPhone ? emergencyPhone : null,
    expiryDate: values.expiryDate.trim(),
  };
}
