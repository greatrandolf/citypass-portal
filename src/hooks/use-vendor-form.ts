import { useCallback, useMemo, useState } from 'react';

import { allowPastExpiryForTesting, type NewVendorInput, type Vendor } from '@/services';
import { oneYearFrom } from '@/utils/dates';
import {
  expiryWarning as getExpiryWarning,
  hasErrors,
  toVendorDetails,
  validateVendorForm,
  type FieldErrors,
  type VendorFormField,
  type VendorFormOptions,
  type VendorFormValues,
} from '@/utils/validation';

export const EMPTY_VENDOR_FORM: VendorFormValues = {
  fullName: '',
  associationCode: '',
  businessType: '',
  businessAddress: '',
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
  expiryDate: '',
};

const FORM_FIELDS = Object.keys(EMPTY_VENDOR_FORM) as VendorFormField[];

/** A fresh form: empty, with the expiry defaulting to today + 1 year. */
export function initialVendorForm(today: Date): VendorFormValues {
  return { ...EMPTY_VENDOR_FORM, expiryDate: oneYearFrom(today) };
}

/** An issued vendor as form values (null → ""), for the row editor. */
export function vendorToFormValues(v: Vendor): VendorFormValues {
  return {
    fullName: v.fullName,
    associationCode: v.associationCode,
    businessType: v.businessType,
    businessAddress: v.businessAddress,
    contactNumber: v.contactNumber ?? '',
    sex: v.sex ?? '',
    birthDate: v.birthDate ?? '',
    civilStatus: v.civilStatus ?? '',
    birthPlace: v.birthPlace ?? '',
    residentialAddress: v.residentialAddress ?? '',
    registeredBarangay: v.registeredBarangay ?? '',
    emergencyContactName: v.emergencyContactName ?? '',
    emergencyContactAddress: v.emergencyContactAddress ?? '',
    emergencyContactNumber: v.emergencyContactNumber ?? '',
    expiryDate: v.expiryDate,
  };
}

/** The values (and photo) a form starts from and returns to on `reset()`. */
export type VendorFormBaseline = { values: VendorFormValues; photoUri: string | null };

export type VendorFormState = {
  values: VendorFormValues;
  photoUri: string | null;
  /**
   * Errors are shown after the first submit attempt and then update on every change. Server
   * field errors (`setServerErrors`) show until that field is edited.
   */
  errors: FieldErrors<VendorFormField>;
  /**
   * Non-blocking notice for a past/today expiry, only when past expiries are allowed (emulators).
   * Shown as soon as the date is picked; never blocks `submit()`.
   */
  expiryWarning: string | undefined;
  /** True once the user has typed anything or picked a photo since the last reset. */
  isDirty: boolean;
  /** True when any field differs from the baseline. */
  hasFieldChanges: boolean;
  /** True when the photo differs from the baseline. */
  hasPhotoChange: boolean;
  setField: <K extends VendorFormField>(field: K, value: VendorFormValues[K]) => void;
  setPhoto: (uri: string | null) => void;
  setServerErrors: (errors: Readonly<Record<string, string>> | undefined) => void;
  /** Validates; returns the service input when valid, otherwise null (and reveals errors). */
  submit: () => NewVendorInput | null;
  /** Back to the baseline, or to `next` (which becomes the new baseline). */
  reset: (next?: VendorFormBaseline) => void;
  /**
   * Sets a read-only field to a value saved elsewhere (e.g. the Business Address written by a CI
   * Location save, Addendum B1) in both the values and the baseline, so it counts as no change. Other
   * fields, their unsaved edits and the photo are kept (without a baseline only the value changes).
   */
  syncSavedField: <K extends VendorFormField>(field: K, value: VendorFormValues[K]) => void;
};

function pickFieldErrors(raw: Readonly<Record<string, string>> | undefined): FieldErrors<VendorFormField> {
  const out: FieldErrors<VendorFormField> = {};
  for (const field of FORM_FIELDS) if (raw?.[field]) out[field] = raw[field];
  return out;
}

/**
 * Registration / edit form state. Without `initial` the form starts empty (expiry = today + 1
 * year); with it (the row editor) it starts prefilled and `reset()` restores those values.
 * `options.allowPastExpiry` defaults to `allowPastExpiryForTesting()` (true only on the emulators).
 * `options.lockedAddress` skips the business address rules (the row editor, where it is read-only).
 */
export function useVendorForm(
  now: () => Date = () => new Date(),
  initial?: VendorFormBaseline,
  options?: VendorFormOptions,
): VendorFormState {
  const allowPastExpiry = options?.allowPastExpiry ?? allowPastExpiryForTesting();
  const lockedAddress = options?.lockedAddress ?? false;
  const [baseline, setBaseline] = useState<VendorFormBaseline | null>(initial ?? null);
  const [values, setValues] = useState<VendorFormValues>(() => initial?.values ?? initialVendorForm(now()));
  const [photoUri, setPhotoUri] = useState<string | null>(initial?.photoUri ?? null);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrorsState] = useState<FieldErrors<VendorFormField>>({});
  const [isDirty, setDirty] = useState(false);

  const liveErrors = useMemo(
    () => validateVendorForm(values, now(), { allowPastExpiry, lockedAddress }),
    [values, now, allowPastExpiry, lockedAddress],
  );
  const expiryWarning = useMemo(
    () => getExpiryWarning(values, now(), { allowPastExpiry }),
    [values, now, allowPastExpiry],
  );
  const errors = useMemo(
    () => ({ ...serverErrors, ...(showErrors ? liveErrors : {}) }),
    [serverErrors, showErrors, liveErrors],
  );

  const hasFieldChanges = useMemo(() => {
    const base = baseline?.values ?? null;
    return base ? FORM_FIELDS.some((f) => values[f] !== base[f]) : isDirty;
  }, [baseline, values, isDirty]);
  const hasPhotoChange = photoUri !== (baseline?.photoUri ?? null);

  const setField = useCallback(<K extends VendorFormField>(field: K, value: VendorFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setServerErrorsState((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setDirty(true);
  }, []);

  const setPhoto = useCallback((uri: string | null) => {
    setPhotoUri(uri);
    setDirty(true);
  }, []);

  const setServerErrors = useCallback((raw: Readonly<Record<string, string>> | undefined) => {
    setServerErrorsState(pickFieldErrors(raw));
  }, []);

  const submit = useCallback((): NewVendorInput | null => {
    setShowErrors(true);
    if (hasErrors(validateVendorForm(values, now(), { allowPastExpiry, lockedAddress }))) return null;
    return { ...toVendorDetails(values), photoUri };
  }, [values, photoUri, now, allowPastExpiry, lockedAddress]);

  const reset = useCallback(
    (next?: VendorFormBaseline) => {
      const target = next ?? baseline;
      if (next) setBaseline(next);
      setValues(target ? target.values : initialVendorForm(now()));
      setPhotoUri(target ? target.photoUri : null);
      setShowErrors(false);
      setServerErrorsState({});
      setDirty(false);
    },
    [baseline, now],
  );

  const syncSavedField = useCallback(<K extends VendorFormField>(field: K, value: VendorFormValues[K]) => {
    setBaseline((prev) => (!prev || prev.values[field] === value ? prev : { ...prev, values: { ...prev.values, [field]: value } }));
    setValues((prev) => (prev[field] === value ? prev : { ...prev, [field]: value }));
  }, []);

  return {
    values,
    photoUri,
    errors,
    expiryWarning,
    isDirty,
    hasFieldChanges,
    hasPhotoChange,
    setField,
    setPhoto,
    setServerErrors,
    submit,
    reset,
    syncSavedField,
  };
}
