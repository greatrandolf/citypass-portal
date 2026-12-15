/**
 * The Business Address field after ci-location-live-view (replaces business-location-map AC1–AC7):
 * - AC17: Add Vendor's address is a plain, editable text field with no map action on any platform,
 *   and no picker text anywhere;
 * - AC19/AC20: the row editor's address is read-only, its pin icon only views ("View business
 *   location", with or without a pin), and the helper shows the saved pin or "No location yet".
 * Synthetic data only.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { EMPTY_VENDOR_FORM, useVendorForm } from '@/hooks/use-vendor-form';
import type { VendorFormValues } from '@/utils/validation';

import * as formFieldsModule from '../VendorFormFields';
import { NO_LOCATION_HELPER, VendorFormFields, VIEW_BUSINESS_LOCATION_LABEL, type LockedLocation } from '../VendorFormFields';

let latest: VendorFormValues | null = null;

function Harness({ locked }: { locked?: LockedLocation }) {
  const form = useVendorForm(() => new Date(), { values: { ...EMPTY_VENDOR_FORM, expiryDate: '2099-12-31', businessAddress: 'P. Burgos' }, photoUri: null });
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
      testIDPrefix={locked ? 'edit' : 'input'}
      lockedLocation={locked}
    />
  );
}

const PICKER_TEXTS = ['Pick location on map', 'View location on map', 'Use this location', 'Remove pin', 'Pick business location'];

beforeEach(() => {
  latest = null;
});
afterEach(() => jest.restoreAllMocks());

describe('Add Vendor Business Address (AC17)', () => {
  it.each(['web', 'ios', 'android'] as const)('%s: editable, typed text is kept, no map action', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(<Harness />);
    const field = screen.getByLabelText('Business Address');
    expect(field).not.toHaveProp('editable', false);
    await fireEvent.changeText(field, 'Stall 12, Carbon Market');
    expect(latest?.businessAddress).toBe('Stall 12, Carbon Market');
    expect(screen.queryByLabelText(VIEW_BUSINESS_LOCATION_LABEL)).toBeNull();
    for (const text of PICKER_TEXTS) {
      expect(screen.queryByText(text)).toBeNull();
      expect(screen.queryByLabelText(text)).toBeNull();
    }
    expect(screen.queryByText(NO_LOCATION_HELPER)).toBeNull();
  });

  it('exports no picker labels any more (only the view-only location texts)', () => {
    const labels = Object.keys(formFieldsModule).filter((name) => /LOCATION|LOOKUP/.test(name));
    expect(labels.sort()).toEqual(['NO_LOCATION_HELPER', 'VIEW_BUSINESS_LOCATION_LABEL']);
  });
});

describe('row editor Business Address (AC19, AC20)', () => {
  it('read-only with the saved address; the pin helper and "View business location" open the viewer', async () => {
    const onView = jest.fn();
    await render(<Harness locked={{ businessLocation: '10.2934,123.9012', onView }} />);
    const field = screen.getByLabelText('Business Address');
    expect(field).toHaveProp('editable', false);
    expect(field).toHaveProp('value', 'P. Burgos');
    expect(screen.getByText('Pinned · 10.293400, 123.901200')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(onView).toHaveBeenCalledTimes(1);
    expect(latest?.businessAddress).toBe('P. Burgos');
    for (const text of PICKER_TEXTS) expect(screen.queryByText(text)).toBeNull();
  });

  it('without a pin: "No location yet · set with CI Location" and the same view action', async () => {
    const onView = jest.fn();
    await render(<Harness locked={{ businessLocation: null, onView }} />);
    expect(screen.getByText(NO_LOCATION_HELPER)).toBeOnTheScreen();
    expect(NO_LOCATION_HELPER).toBe('No location yet · set with CI Location');
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it('shows on native too (the dialog uses the map fallback there)', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Harness locked={{ businessLocation: undefined, onView: () => undefined }} />);
    expect(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL)).toBeOnTheScreen();
  });
});
