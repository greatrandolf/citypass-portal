/**
 * ci-location-live-view AC19–AC22 (and the AC29 cache patch seen from the editor): in the row editor
 * the business address and pin are read-only, the pin icon opens the live location dialog, saving
 * never sends them, and a live CI save shows in the badge and helper after the dialog closes.
 * Synthetic data only.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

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
const MOVED = '10.296100,123.901200';
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const ALPHA = TEST_VENDORS[0];
const BRAVO = TEST_VENDORS[1];

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => clearQueryClients());

function Editor({ vendor }: { vendor: Vendor }) {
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
      onCancel={noop}
      onToast={noop}
    />
  );
}

/** The editor of the saved vendor, as the screen shows it (from the cached vendor list). */
function Harness({ id }: { id: string }) {
  const vendor = useVendorsQuery().data?.find((v) => v.id === id);
  return vendor ? <Editor vendor={vendor} /> : null;
}

async function openEditor(id: string) {
  await render(
    <ClearedAppProviders>
      <Harness id={id} />
    </ClearedAppProviders>,
  );
  expect(await screen.findByTestId(`edit-panel-${id}`)).toBeOnTheScreen();
}

describe('row editor location lock', () => {
  it('AC19/AC20: read-only address; the pin icon opens the view-only dialog (no pick, move or remove)', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: PIN, locationVerification: VERIFIED });
    await openEditor(ALPHA.id);
    expect(screen.getByLabelText('Business Address')).toHaveProp('editable', false);
    expect(screen.getByLabelText('Business Address')).toHaveProp('value', ALPHA.businessAddress);
    expect(screen.getByText('Pinned · 10.293400, 123.901200')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    const dialog = within(screen.getByTestId('edit-location-dialog'));
    expect(dialog.getByText('Business location')).toBeOnTheScreen();
    expect(await dialog.findByText('marker at 10.293400,123.901200')).toBeOnTheScreen();
    for (const text of ['Use this location', 'Remove pin', 'Pick location on map']) expect(screen.queryByText(text)).toBeNull();
  });

  it('AC20: without a pin the helper reads "No location yet · set with CI Location" and the dialog says so', async () => {
    fakeVendors.__seed({ ...BRAVO, businessLocation: null, locationVerification: null });
    await openEditor(BRAVO.id);
    expect(screen.getByText('No location yet · set with CI Location')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(await screen.findByText('No location yet. An inspector sets it with CI Location in the app.')).toBeOnTheScreen();
  });

  it('AC21: an imported vendor with an empty address saves another field; the payload has no address', async () => {
    fakeVendors.__seed({ ...BRAVO, businessAddress: '', source: 'import', businessLocation: null, locationVerification: null });
    const update = jest.spyOn(vendorService, 'update');
    await openEditor(BRAVO.id);
    await fireEvent.changeText(screen.getByLabelText('Type of Business'), 'FRUIT');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessAddress');
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessLocation');
    await waitFor(async () => expect((await vendorService.get(BRAVO.id))?.businessType).toBe('FRUIT'));
    expect((await vendorService.get(BRAVO.id))?.businessAddress).toBe('');
    expect(screen.queryByText('Enter the business address')).toBeNull();
  });

  it('AC22: an on-site vendor saves another field without the location and stays "Verified on site"', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: PIN, locationVerification: VERIFIED });
    const update = jest.spyOn(vendorService, 'update');
    await openEditor(ALPHA.id);
    expect(screen.queryByText('Saving will replace the location verified on site.')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Type of Business'), 'RICE');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessAddress');
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessLocation');
    await waitFor(async () => expect((await vendorService.get(ALPHA.id))?.businessType).toBe('RICE'));
    expect(screen.getByTestId('edit-location-source-badge')).toHaveTextContent('Verified on site');
    expect(screen.queryByText('Saving will replace the location verified on site.')).toBeNull();
  });

  it('AC29: a CI save while the dialog is open shows in the badge and pin helper after it closes', async () => {
    fakeVendors.__seed({ ...BRAVO, businessLocation: null, locationVerification: null });
    await openEditor(BRAVO.id);
    // ci-pending-status AC25: without a pin, the badge row holds only "Pending CI".
    expect(screen.queryByTestId('edit-location-source-badge')).toBeNull();
    expect(screen.getByTestId('edit-location-source-pending')).toHaveTextContent('Pending CI');
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(await screen.findByText('No location yet. An inspector sets it with CI Location in the app.')).toBeOnTheScreen();
    await act(async () =>
      fakeVendors.__setLocation(BRAVO.id, { businessLocation: MOVED, locationVerification: { ...VERIFIED, byName: 'Ben Reyes' } }),
    );
    expect(await screen.findByText('marker at 10.296100,123.901200')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(0);
    expect(screen.getByText('Pinned · 10.296100, 123.901200')).toBeOnTheScreen();
    expect(screen.getByTestId('edit-location-source-badge')).toHaveTextContent('Verified on site');
    expect(screen.queryByTestId('edit-location-source-pending')).toBeNull();
    expect(screen.getByTestId('edit-location-source-text')).toHaveTextContent(/^Verified on site by Ben Reyes · /);
  });
});
