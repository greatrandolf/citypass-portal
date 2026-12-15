/**
 * ci-location-live-view AC34: the storefront photo pane (replaces StorePhotoDialog). Loading, then
 * the image; a failure or a null photo shows the message with Retry, and Retry refetches. Synthetic data.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { authService, vendorService } from '@/services';

import { ClearedAppProviders, clearQueryClients } from '../../../../../jest/cleared-providers';
import { fakeLocationPhotoUri, TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { STORE_PHOTO_TEXT, StorePhotoView } from '../VendorLocationDialog';

const fakeVendors = vendorService as FakeVendorService;
const ALPHA = TEST_VENDORS[0];
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
beforeEach(() => fakeVendors.__seed({ ...ALPHA, businessLocation: '10.293400,123.901200', locationVerification: VERIFIED }));
afterEach(() => jest.restoreAllMocks());
afterAll(() => clearQueryClients());

function renderView(verifiedAt = VERIFIED.at) {
  return render(
    <ClearedAppProviders>
      <StorePhotoView vendorId={ALPHA.id} vendorName="Alpha Testvendor" verifiedAt={verifiedAt} height={400} />
    </ClearedAppProviders>,
  );
}

describe('StorePhotoView (AC34)', () => {
  it('shows a loading state, then the full photo', async () => {
    let resolve: (uri: string | null) => void = () => undefined;
    const photo = jest.spyOn(vendorService, 'locationPhoto').mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    await renderView();
    expect(screen.getByTestId('store-photo-loading')).toBeOnTheScreen();
    expect(screen.getByLabelText(STORE_PHOTO_TEXT.loading)).toBeOnTheScreen();
    expect(photo).toHaveBeenCalledWith(ALPHA.id, 'full');
    resolve(fakeLocationPhotoUri(ALPHA.id, 'full'));
    expect(await screen.findByLabelText('Storefront of Alpha Testvendor')).toBeOnTheScreen();
  });

  it('a failure shows "The photo could not be loaded." with Retry, and Retry refetches', async () => {
    const photo = jest.spyOn(vendorService, 'locationPhoto').mockRejectedValueOnce(new Error('offline'));
    await renderView('2026-12-14T02:00:00.001Z');
    expect(await screen.findByText('The photo could not be loaded.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('store-photo-photo')).toBeOnTheScreen();
    expect(photo).toHaveBeenCalledTimes(2);
  });

  it('a null photo is the same error, with Retry', async () => {
    const photo = jest.spyOn(vendorService, 'locationPhoto').mockResolvedValueOnce(null);
    await renderView('2026-12-14T02:00:00.002Z');
    expect(await screen.findByText(STORE_PHOTO_TEXT.failed)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('store-photo-retry'));
    expect(await screen.findByTestId('store-photo-photo')).toBeOnTheScreen();
    expect(photo).toHaveBeenCalledTimes(2);
  });
});
