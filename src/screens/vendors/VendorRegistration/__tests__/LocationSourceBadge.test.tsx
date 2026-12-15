/**
 * Where a vendor's pin came from, in the row editor: ci-location-verification AC37/AC39 (badge texts),
 * and ci-location-live-view AC22 (no replace warning; saving another field keeps the verification),
 * AC23 (badge and "View store photo" on one centred row) and AC35 ("View store photo" opens the live
 * location dialog). The map is replaced by a text stub. Synthetic data only.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { useVendorForm, vendorToFormValues } from '@/hooks/use-vendor-form';
import { useVendorsQuery } from '@/hooks/use-vendors';
import { authService, vendorService, type Vendor } from '@/services';

import { TEST_ASSOCIATIONS, TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { ClearedAppProviders as AppProviders, clearQueryClients } from '../../../../../jest/cleared-providers';
import { LOCATION_BADGE_TEXT, LocationSourceBadge } from '../LocationSourceBadge';
import * as badgeModule from '../LocationSourceBadge';
import { VendorEditPanel } from '../VendorEditPanel';
import { VendorFormFields } from '../VendorFormFields';

jest.mock('../LocationPicker/LocationMap', () => {
  const { Text: T } = jest.requireActual('react-native');
  return {
    LocationMap: ({ value }: { value: { lat: number; lng: number } | null }) => (
      <T testID="fake-map">{value ? `map at ${value.lat},${value.lng}` : 'map'}</T>
    ),
  };
});

const fakeVendors = vendorService as FakeVendorService;
const PIN = '10.293400,123.901200';
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const ALPHA = TEST_VENDORS[0];
const onSite: Vendor = { ...ALPHA, businessLocation: PIN, locationVerification: VERIFIED };

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => clearQueryClients());

function renderBadge(
  vendor: Pick<Vendor, 'businessLocation' | 'locationVerification'> & Partial<Pick<Vendor, 'status'>>,
  onViewPhoto: () => void = () => undefined,
) {
  return render(
    <AppProviders>
      <LocationSourceBadge vendor={{ status: 'active', ...vendor }} onViewPhoto={onViewPhoto} />
    </AppProviders>,
  );
}

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

describe('the badge (AC37, AC39)', () => {
  it('on-site: "Verified on site", who / when / accuracy, and "View store photo"', async () => {
    const onViewPhoto = jest.fn();
    await renderBadge(onSite, onViewPhoto);
    expect(screen.getByTestId('location-source-badge')).toHaveTextContent(LOCATION_BADGE_TEXT.onSite);
    expect(screen.getByTestId('location-source-text')).toHaveTextContent('Verified on site by Ana Cruz · 14 Dec 2026 · ±12 m');
    await fireEvent.press(screen.getByRole('button', { name: 'View store photo' }));
    expect(onViewPhoto).toHaveBeenCalledTimes(1);
  });

  it('a portal pin reads "Set in portal"; a deactivated vendor without a pin renders nothing (AC39, ci-pending-status AC25)', async () => {
    const r = await renderBadge({ businessLocation: PIN, locationVerification: null });
    expect(screen.getByTestId('location-source-badge')).toHaveTextContent(LOCATION_BADGE_TEXT.portal);
    expect(screen.queryByTestId('location-source-text')).toBeNull();
    await r.unmount();
    // ci-pending-status: an active vendor without a pin now shows "Pending CI" (see AC25 below).
    await renderBadge({ status: 'revoked', businessLocation: null, locationVerification: VERIFIED });
    expect(screen.queryByTestId('location-source')).toBeNull();
  });

  it('the Add Vendor form fields (no slot) never show a badge (AC39)', async () => {
    function AddForm() {
      const form = useVendorForm(() => new Date(), { values: { ...vendorToFormValues(onSite) }, photoUri: null });
      return <VendorFormFields form={form} twoColumn associations={TEST_ASSOCIATIONS} associationsError={false} onRetryAssociations={() => undefined} testIDPrefix="input" />;
    }
    await render(
      <AppProviders>
        <AddForm />
      </AppProviders>,
    );
    expect(screen.getByLabelText('Business Address')).toBeOnTheScreen();
    expect(screen.queryByTestId(/location-source/)).toBeNull();
    expect(screen.queryByText(LOCATION_BADGE_TEXT.onSite)).toBeNull();
  });
});

describe('badge alignment (AC23, D9)', () => {
  it('badge and "View store photo" are direct children of one centred, wrapping row; the text is outside it', async () => {
    await renderBadge(onSite);
    const row = screen.getByTestId('location-source-row');
    const childIDs = (row.children as { props: { testID?: string } }[]).map((c) => c.props.testID);
    expect(childIDs).toEqual(['location-source-badge', 'location-source-photo']);
    expect(flat('location-source-row')).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' });
    expect(flat('location-source-badge')).toMatchObject({ alignSelf: 'center' });
    expect(flat('location-source-photo')).toMatchObject({ alignSelf: 'center' });
    expect(within(row).queryByTestId('location-source-text')).toBeNull();
    expect(screen.getByTestId('location-source-text')).toBeOnTheScreen();
  });

  it('without a photo the row holds only the badge', async () => {
    await renderBadge({ ...onSite, locationVerification: { ...VERIFIED, hasPhoto: false } });
    const row = screen.getByTestId('location-source-row');
    expect((row.children as { props: { testID?: string } }[]).map((c) => c.props.testID)).toEqual(['location-source-badge']);
    expect(screen.queryByRole('button', { name: 'View store photo' })).toBeNull();
  });
});

describe('Pending CI (ci-pending-status AC25)', () => {
  const childIDs = () => (screen.getByTestId('location-source-row').children as { props: { testID?: string } }[]).map((c) => c.props.testID);

  it('no pin, not deactivated: the row holds only the warning "Pending CI" badge, centred', async () => {
    await renderBadge({ businessLocation: null, locationVerification: null });
    expect(childIDs()).toEqual(['location-source-pending']);
    expect(screen.getByTestId('location-source-pending')).toHaveTextContent('Pending CI');
    expect(screen.getByTestId('location-source-pending')).toHaveStyle({ backgroundColor: Colors.light.warningContainer });
    expect(flat('location-source-pending')).toMatchObject({ alignSelf: 'center' });
    expect(flat('location-source-row')).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' });
    expect(screen.queryByTestId('location-source-badge')).toBeNull();
    expect(screen.queryByTestId('location-source-text')).toBeNull();
  });

  it('a portal pin: "Set in portal" and "Pending CI" in the same row', async () => {
    await renderBadge({ businessLocation: PIN, locationVerification: null });
    expect(childIDs()).toEqual(['location-source-badge', 'location-source-pending']);
    expect(screen.getByTestId('location-source-badge')).toHaveTextContent(LOCATION_BADGE_TEXT.portal);
    expect(screen.getByTestId('location-source-pending')).toHaveTextContent(LOCATION_BADGE_TEXT.pendingCi);
  });

  it('on-site: "Verified on site" and "View store photo", no Pending CI', async () => {
    await renderBadge(onSite);
    expect(childIDs()).toEqual(['location-source-badge', 'location-source-photo']);
    expect(screen.queryByTestId('location-source-pending')).toBeNull();
    expect(screen.queryByText('Pending CI')).toBeNull();
  });

  it('a deactivated vendor with a portal pin is never Pending CI', async () => {
    await renderBadge({ status: 'revoked', businessLocation: PIN, locationVerification: null });
    expect(childIDs()).toEqual(['location-source-badge']);
  });
});

describe('the row editor (AC22, AC35)', () => {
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

  /** The editor of the saved vendor, as the screen shows it (from the vendor list). */
  function Harness({ id }: { id: string }) {
    const vendor = useVendorsQuery().data?.find((v) => v.id === id);
    return vendor ? <Editor vendor={vendor} /> : null;
  }

  async function openEditor() {
    await render(
      <AppProviders>
        <Harness id={ALPHA.id} />
      </AppProviders>,
    );
    expect(await screen.findByTestId('edit-location-source-badge')).toHaveTextContent(LOCATION_BADGE_TEXT.onSite);
  }

  beforeEach(() => fakeVendors.__seed(onSite));

  it('AC22: no replace warning; saving another field sends no address or pin and keeps "Verified on site"', async () => {
    expect(LOCATION_BADGE_TEXT).not.toHaveProperty('replaceWarning');
    const update = jest.spyOn(vendorService, 'update');
    await openEditor();
    await fireEvent.changeText(screen.getByLabelText('Type of Business'), 'RICE');
    expect(screen.queryByText('Saving will replace the location verified on site.')).toBeNull();
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(async () => expect((await vendorService.get(ALPHA.id))?.businessType).toBe('RICE'));
    expect(update).toHaveBeenCalledTimes(1);
    const input = update.mock.calls[0][1];
    expect(input).not.toHaveProperty('businessAddress');
    expect(input).not.toHaveProperty('businessLocation');
    expect(screen.getByTestId('edit-location-source-badge')).toHaveTextContent(LOCATION_BADGE_TEXT.onSite);
    expect((await vendorService.get(ALPHA.id))?.locationVerification).toEqual(VERIFIED);
    expect(screen.queryByText('Saving will replace the location verified on site.')).toBeNull();
  });

  it('AC35: "View store photo" opens the live location dialog; closing it ends the listener', async () => {
    expect(badgeModule).not.toHaveProperty('StorePhotoDialog');
    await openEditor();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: 'View store photo' }));
    const dialog = within(screen.getByTestId('edit-location-dialog'));
    expect(dialog.getByText('Business location')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    expect(await dialog.findByTestId('edit-location-dialog-store-photo-photo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(screen.queryByTestId('edit-location-dialog')).toBeNull();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);
  });
});
