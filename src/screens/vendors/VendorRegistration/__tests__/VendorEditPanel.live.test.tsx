/**
 * ci-location-live-view Addendum B1–B3: the row editor listens to an unverified vendor in real time
 * (a CI save updates the locked address, pin helper and badge in place, keeping other unsaved edits),
 * stops once verified and on close, unmount and vendor switch, and never runs a second listener next
 * to the location dialog's. Synthetic data only.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import { useVendorForm, vendorToFormValues } from '@/hooks/use-vendor-form';
import { useVendorsQuery } from '@/hooks/use-vendors';
import { authService, vendorService, type Vendor } from '@/services';

import { ClearedAppProviders, clearQueryClients } from '../../../../../jest/cleared-providers';
import { TEST_ASSOCIATIONS, TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { VendorEditPanel } from '../VendorEditPanel';
import { VIEW_BUSINESS_LOCATION_LABEL } from '../VendorFormFields';

jest.mock('../LocationPicker/LocationMap', () => {
  const { Text: T } = jest.requireActual('react-native');
  return {
    LocationMap: ({ value }: { value: { lat: number; lng: number } | null }) => (
      <T testID="fake-map">{value ? `marker at ${value.lat.toFixed(6)},${value.lng.toFixed(6)}` : 'no marker'}</T>
    ),
  };
});

const fakeVendors = vendorService as FakeVendorService;
const PIN = '10.293400,123.901200';
const SAVED_PIN = '10.296100,123.901200';
const LOOKED_UP = '1 Test Road, Test Barangay, Cebu City';
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const ALPHA = TEST_VENDORS[0];
const BRAVO = TEST_VENDORS[1];

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => clearQueryClients());

function Editor({ vendor, onCancel }: { vendor: Vendor; onCancel: () => void }) {
  const form = useVendorForm(() => new Date(), { values: vendorToFormValues(vendor), photoUri: vendor.photoUri }, { lockedAddress: true });
  const noop = () => undefined;
  return (
    <VendorEditPanel
      vendor={vendor}
      form={form}
      twoColumn
      associations={TEST_ASSOCIATIONS}
      associationsError={false}
      onRetryAssociations={noop}
      onSaved={noop}
      onCancel={onCancel}
      onToast={noop}
    />
  );
}

/** The editor of a cached vendor, closed by its Cancel button (as the screen does). */
function Harness({ id }: { id: string }) {
  const [open, setOpen] = useState(true);
  const vendor = useVendorsQuery().data?.find((v) => v.id === id);
  return vendor && open ? <Editor key={id} vendor={vendor} onCancel={() => setOpen(false)} /> : null;
}

async function openEditor(id: string) {
  const view = await render(
    <ClearedAppProviders>
      <Harness id={id} />
    </ClearedAppProviders>,
  );
  expect(await screen.findByTestId(`edit-panel-${id}`)).toBeOnTheScreen();
  return view;
}

/** A CI Location save as the server writes it (address looked up, pin and verification). */
const ciSave = (id: string, patch: Partial<Vendor> = {}) =>
  act(async () =>
    fakeVendors.__setLocation(id, { businessAddress: LOOKED_UP, businessLocation: SAVED_PIN, locationVerification: VERIFIED, ...patch }),
  );

describe('row editor live until verified (Addendum B)', () => {
  it('B1: a CI save updates address, pin helper and badge in place and keeps an unsaved Contact Number', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: null, locationVerification: null });
    await openEditor(ALPHA.id);
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    expect(screen.getByText('No location yet · set with CI Location')).toBeOnTheScreen();
    // ci-pending-status AC25: without a pin, the badge row holds only "Pending CI".
    expect(screen.queryByTestId('edit-location-source-badge')).toBeNull();
    expect(screen.getByTestId('edit-location-source-pending')).toHaveTextContent('Pending CI');

    await fireEvent.changeText(screen.getByLabelText('Contact Number'), '09170009999');
    expect(screen.getByTestId('edit-save')).not.toBeDisabled();

    await ciSave(ALPHA.id);

    expect(await screen.findByText('Pinned · 10.296100, 123.901200')).toBeOnTheScreen();
    expect(screen.getByLabelText('Business Address')).toHaveProp('value', LOOKED_UP);
    expect(screen.getByLabelText('Business Address')).toHaveProp('editable', false);
    expect(screen.getByTestId('edit-location-source-badge')).toHaveTextContent('Verified on site');
    expect(screen.queryByTestId('edit-location-source-pending')).toBeNull();
    expect(screen.getByText('View store photo')).toBeOnTheScreen();
    // The officer's unsaved edit is kept, and the synced address is not an edit of its own.
    expect(screen.getByLabelText('Contact Number')).toHaveProp('value', '09170009999');
    expect(screen.getByTestId('edit-save')).not.toBeDisabled();

    const update = jest.spyOn(vendorService, 'update');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ contactNumber: '09170009999' });
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessAddress');
  });

  it('B1: an address-only CI change (pin re-saved, still unverified) is not counted as an edit', async () => {
    fakeVendors.__seed({ ...BRAVO, businessLocation: PIN, locationVerification: null });
    await openEditor(BRAVO.id);
    await act(async () => fakeVendors.__setLocation(BRAVO.id, { businessAddress: LOOKED_UP }));
    await waitFor(() => expect(screen.getByLabelText('Business Address')).toHaveProp('value', LOOKED_UP));
    expect(screen.getByTestId('edit-save')).toBeDisabled();
  });

  it('B2: only unverified vendors are watched; the watch stops once verified', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: PIN, locationVerification: VERIFIED });
    await openEditor(ALPHA.id);
    expect(fakeVendors.__activeWatches()).toBe(0);
    await screen.unmount();

    fakeVendors.__seed({ ...BRAVO, businessLocation: PIN, locationVerification: null });
    await openEditor(BRAVO.id);
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await ciSave(BRAVO.id);
    await waitFor(() => expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(0));
    expect(screen.getByTestId('edit-location-source-badge')).toHaveTextContent('Verified on site');
  });

  it('B2: the watch stops on close (Cancel) and on unmount', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: null, locationVerification: null });
    await openEditor(ALPHA.id);
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await fireEvent.press(screen.getByTestId('edit-cancel'));
    expect(screen.queryByTestId(`edit-panel-${ALPHA.id}`)).toBeNull();
    expect(fakeVendors.__activeWatches()).toBe(0);
    await screen.unmount();

    await openEditor(ALPHA.id);
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await screen.unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });

  it('B2: switching to another vendor moves the watch', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: null, locationVerification: null });
    fakeVendors.__seed({ ...BRAVO, businessLocation: null, locationVerification: null });
    const view = await openEditor(ALPHA.id);
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await view.rerender(
      <ClearedAppProviders>
        <Harness id={BRAVO.id} />
      </ClearedAppProviders>,
    );
    expect(await screen.findByTestId(`edit-panel-${BRAVO.id}`)).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    // A late CI save of the previous vendor does not reach this editor.
    await ciSave(ALPHA.id);
    expect(screen.getByLabelText('Business Address')).toHaveProp('value', BRAVO.businessAddress);
  });

  it('B3: with the dialog open there is one listener (the dialog\'s); the editor resumes after it closes', async () => {
    fakeVendors.__seed({ ...BRAVO, businessLocation: PIN, locationVerification: null });
    await openEditor(BRAVO.id);
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(await screen.findByText('marker at 10.293400,123.901200')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);

    // An address-only change while the dialog is open still reaches the editor's field.
    await act(async () => fakeVendors.__setLocation(BRAVO.id, { businessAddress: LOOKED_UP }));
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1); // the editor's, still unverified
    expect(screen.getByLabelText('Business Address')).toHaveProp('value', LOOKED_UP);

    // A save verified while the dialog is open: after closing, no listener is left.
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await ciSave(BRAVO.id, { businessAddress: 'Another Test Road, Cebu City' });
    expect(await screen.findByText('marker at 10.296100,123.901200')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(0);
    expect(screen.getByLabelText('Business Address')).toHaveProp('value', 'Another Test Road, Cebu City');
  });
});
