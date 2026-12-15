import type { ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { DateField } from '@packages/ui/DateField';
import { SegmentedControl, type SegmentedOption } from '@packages/ui/SegmentedControl';
import { SelectField } from '@packages/ui/SelectField';
import { TextField } from '@packages/ui/TextField';

import { Typography } from '@/constants/theme';
import type { VendorFormState } from '@/hooks/use-vendor-form';
import { useTheme } from '@/hooks/use-theme';
import type { Association, Sex } from '@/services';
import { displayBusinessLocation, parseBusinessLocation, type LatLngPoint } from '@/utils/business-location';
import { civilStatusChoices } from '@/utils/civil-status';
import { isValidIsoDate, toIsoDate } from '@/utils/dates';
import type { VendorFormField, VendorFormValues } from '@/utils/validation';

import { styles } from './styles';

export type VendorFormFieldsProps = {
  form: VendorFormState;
  twoColumn: boolean;
  /** Associations from imports; undefined while loading. */
  associations: readonly Association[] | undefined;
  associationsError: boolean;
  onRetryAssociations: () => void;
  /** Prefix for test IDs, so the add dialog and a row editor can be on screen together. */
  testIDPrefix?: string;
  /**
   * Called with the field the officer is editing: on focus (text and date fields) and on every
   * change (every control). Used by the row editor to turn the card preview to that field's side.
   */
  onFieldEdit?: (field: VendorFormField) => void;
  /**
   * The row editor's issued vendor ID: shown first, read-only (vendor-deactivate AC5). The "Add
   * vendor" dialog has no ID yet and leaves it out.
   */
  vendorId?: string;
  /**
   * Shown under Business Address (ci-location-verification): the row editor passes where the saved
   * pin came from. The "Add vendor" dialog leaves it out.
   */
  locationBadge?: ReactNode;
  /**
   * The row editor (ci-location-live-view D1, D2): Business Address is read-only, its helper shows the
   * saved pin, and the trailing pin icon opens the view-only location dialog (`onView`). The pin is
   * set only with CI Location in the inspector app. Left out (the "Add vendor" dialog): a plain,
   * editable Business Address with no map action.
   */
  lockedLocation?: LockedLocation;
};

export type LockedLocation = {
  /** The saved pin "lat,lng" (null or absent = none). */
  businessLocation: string | null | undefined;
  onView: () => void;
};

const SEX_CHOICES: readonly SegmentedOption<Sex | ''>[] = [
  { value: '', label: 'Not set' },
  { value: 'F', label: 'F' },
  { value: 'M', label: 'M' },
];

/** The locked Business Address field's pin action (row editor). */
export const VIEW_BUSINESS_LOCATION_LABEL = 'View business location';
/** Helper under the locked Business Address when the vendor has no pin yet. */
export const NO_LOCATION_HELPER = 'No location yet · set with CI Location';

/** Helper line under Business Address while a pin is saved. */
export function pinnedText(point: LatLngPoint): string {
  return `Pinned · ${displayBusinessLocation(point)}`;
}

export const NO_ASSOCIATIONS_TEXT = 'Import an association list first';

export function associationLabel(a: Association): string {
  return `(${a.code}) ${a.name}`;
}

/** Earliest day the Date of Birth calendar offers (a calendar bound only; validation is unchanged). */
export const BIRTH_DATE_MIN = '1900-01-01';

/** Web: a stored birth date the date input cannot show (it would look blank). */
export function birthDateUnreadableWarning(raw: string): string {
  return `Saved value “${raw}” is not a valid date — pick a date or clear it`;
}

/** Every editable vendor field: used by the "Add vendor" dialog and the queue's row editor. */
export function VendorFormFields({
  form,
  twoColumn,
  associations,
  associationsError,
  onRetryAssociations,
  testIDPrefix = 'input',
  onFieldEdit,
  vendorId,
  locationBadge,
  lockedLocation,
}: VendorFormFieldsProps) {
  const theme = useTheme();
  const { values, errors } = form;
  const id = (name: string) => `${testIDPrefix}-${name}`;

  const set = <K extends VendorFormField>(field: K) => (value: VendorFormValues[K]) => {
    onFieldEdit?.(field);
    form.setField(field, value);
  };
  const focus = (field: VendorFormField) => () => onFieldEdit?.(field);

  // ci-location-live-view: no map picker anywhere. The row editor's address is read-only and its pin
  // icon only views the location.
  const savedPin = lockedLocation ? parseBusinessLocation(lockedLocation.businessLocation) : null;
  const addressHelper = lockedLocation ? (savedPin ? pinnedText(savedPin) : NO_LOCATION_HELPER) : undefined;

  const field = twoColumn ? styles.half : styles.full;
  const options = (associations ?? []).map((a) => a.code);
  const labels = new Map((associations ?? []).map((a) => [a.code, associationLabel(a)]));
  const associationPlaceholder = associationsError
    ? 'Associations could not be loaded'
    : associations === undefined
      ? 'Loading associations…'
      : options.length === 0
        ? NO_ASSOCIATIONS_TEXT
        : 'Choose an association';

  // Civil status: a legacy value (e.g. "SINGLE" or "LIVE-IN" from an import) stays as stored until
  // the officer picks a different status.
  const civilStatus = civilStatusChoices(values.civilStatus);
  const civilStatusLabels = new Map(civilStatus.options.map((o) => [o.value, o.label]));
  const onCivilStatusChange = (picked: string) => {
    if (picked === civilStatus.selected) return;
    set('civilStatus')(picked);
  };

  // The web date input shows a value it cannot parse as blank, so say what is stored. (On native the
  // field is a text input, where a half-typed date is normal and shown as typed.)
  const birthDateWarning =
    Platform.OS === 'web' && values.birthDate !== '' && !isValidIsoDate(values.birthDate)
      ? birthDateUnreadableWarning(values.birthDate)
      : undefined;

  return (
    <View style={styles.root}>
      <View style={styles.grid}>
        {vendorId ? (
          <TextField
            label="Vendor ID"
            value={vendorId}
            editable={false}
            mono
            helperText="Assigned when issued; cannot be changed"
            style={styles.full}
            testID={id('vendor-id')}
          />
        ) : null}
        <TextField
          label="Vendor Full Name"
          value={values.fullName}
          onChangeText={set('fullName')}
          onFocus={focus('fullName')}
          error={errors.fullName}
          placeholder="e.g., Juan Dela Cruz"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          style={styles.full}
          testID={id('name')}
        />
        <View style={[field, styles.fieldGroup]}>
          <SelectField
            label="Association"
            value={values.associationCode}
            options={options}
            optionLabel={(code) => labels.get(code) ?? code}
            onChange={set('associationCode')}
            placeholder={associationPlaceholder}
            disabled={options.length === 0}
            error={errors.associationCode}
            testID={id('association')}
          />
          {associationsError ? (
            <Button label="Retry" icon="refresh" variant="outline" size="sm" onPress={onRetryAssociations} style={styles.retry} />
          ) : null}
        </View>
        <TextField
          label="Type of Business"
          value={values.businessType}
          onChangeText={set('businessType')}
          onFocus={focus('businessType')}
          error={errors.businessType}
          placeholder="e.g., Dry goods"
          maxLength={80}
          style={field}
          testID={id('business-type')}
        />
        {lockedLocation ? (
          <TextField
            label="Business Address"
            value={values.businessAddress}
            editable={false}
            error={errors.businessAddress}
            helperText={addressHelper}
            trailingAction={{ icon: 'location-on', label: VIEW_BUSINESS_LOCATION_LABEL, onPress: lockedLocation.onView }}
            style={styles.full}
            testID={id('business-address')}
          />
        ) : (
          <TextField
            label="Business Address"
            value={values.businessAddress}
            onChangeText={set('businessAddress')}
            onFocus={focus('businessAddress')}
            error={errors.businessAddress}
            placeholder="Stall, street or market location"
            maxLength={200}
            style={styles.full}
            testID={id('business-address')}
          />
        )}
        {locationBadge ? <View style={styles.full}>{locationBadge}</View> : null}
        <TextField
          label="Contact Number"
          value={values.contactNumber}
          onChangeText={set('contactNumber')}
          onFocus={focus('contactNumber')}
          error={errors.contactNumber}
          helperText="Optional · PH mobile"
          placeholder="e.g., 0917 000 0000"
          inputMode="tel"
          autoComplete="tel"
          style={field}
          testID={id('phone')}
        />
        <DateField
          label="Accreditation Expiry Date"
          value={values.expiryDate}
          onChange={set('expiryDate')}
          onFocus={focus('expiryDate')}
          error={errors.expiryDate}
          warning={form.expiryWarning}
          helperText="Defaults to 1 year from today"
          style={field}
          testID={id('expiry')}
        />
      </View>

      <View style={[styles.section, { borderTopColor: theme.outlineVariant }]}>
        <Text accessibilityRole="header" style={[Typography.titleMd, { color: theme.onSurface }]}>
          Personal details (optional)
        </Text>
        <View style={styles.grid}>
          <View style={[field, styles.fieldGroup]}>
            <Text style={[Typography.labelMd, { color: theme.onSurface }]}>Sex</Text>
            <SegmentedControl label="Sex" options={SEX_CHOICES} value={values.sex} onChange={set('sex')} testID={id('sex')} />
            {errors.sex ? (
              <Text accessibilityRole="alert" style={[Typography.labelMd, { color: theme.error }]}>
                {errors.sex}
              </Text>
            ) : null}
          </View>
          <DateField
            label="Date of Birth"
            value={values.birthDate}
            onChange={set('birthDate')}
            onFocus={focus('birthDate')}
            error={errors.birthDate}
            warning={birthDateWarning}
            helperText="Optional"
            min={BIRTH_DATE_MIN}
            max={toIsoDate(new Date())}
            clearable
            style={field}
            testID={id('birth-date')}
          />
          <SelectField
            label="Civil Status"
            value={civilStatus.selected}
            options={civilStatus.options.map((o) => o.value)}
            optionLabel={(option) => civilStatusLabels.get(option) ?? option}
            onChange={onCivilStatusChange}
            placeholder="Not set"
            error={errors.civilStatus}
            style={field}
            testID={id('civil-status')}
          />
          <TextField
            label="Place of Birth"
            value={values.birthPlace}
            onChangeText={set('birthPlace')}
            onFocus={focus('birthPlace')}
            error={errors.birthPlace}
            maxLength={120}
            style={field}
            testID={id('birth-place')}
          />
          <TextField
            label="Residential Address"
            value={values.residentialAddress}
            onChangeText={set('residentialAddress')}
            onFocus={focus('residentialAddress')}
            error={errors.residentialAddress}
            maxLength={200}
            style={styles.full}
            testID={id('residential-address')}
          />
          <TextField
            label="Registered Barangay"
            value={values.registeredBarangay}
            onChangeText={set('registeredBarangay')}
            onFocus={focus('registeredBarangay')}
            error={errors.registeredBarangay}
            maxLength={80}
            style={field}
            testID={id('barangay')}
          />
        </View>
      </View>

      <View style={[styles.section, { borderTopColor: theme.outlineVariant }]} testID={id('emergency-section')}>
        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" style={[Typography.titleMd, { color: theme.onSurface }]}>
            Emergency contact (optional)
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            Printed on the back of the ID card. Left blank, the card prints lines to write it in.
          </Text>
        </View>
        <View style={styles.grid}>
          <TextField
            label="Contact Person"
            value={values.emergencyContactName}
            onChangeText={set('emergencyContactName')}
            onFocus={focus('emergencyContactName')}
            error={errors.emergencyContactName}
            placeholder="Full name"
            autoCapitalize="words"
            maxLength={80}
            style={field}
            testID={id('emergency-name')}
          />
          <TextField
            label="Contact Person's Number"
            value={values.emergencyContactNumber}
            onChangeText={set('emergencyContactNumber')}
            onFocus={focus('emergencyContactNumber')}
            error={errors.emergencyContactNumber}
            helperText="PH mobile"
            placeholder="e.g., 0917 000 0000"
            inputMode="tel"
            style={field}
            testID={id('emergency-number')}
          />
          <TextField
            label="Contact Person's Address"
            value={values.emergencyContactAddress}
            onChangeText={set('emergencyContactAddress')}
            onFocus={focus('emergencyContactAddress')}
            error={errors.emergencyContactAddress}
            maxLength={200}
            style={styles.full}
            testID={id('emergency-address')}
          />
        </View>
      </View>
    </View>
  );
}
