/**
 * ci-location-live-view AC25–AC31, AC33: the live, view-only location dialog. The Leaflet map is
 * replaced by a text stub that shows the pin it was given, and `expo-image` by a text that shows the
 * photo URI, so a live update is visible in both panes. Fake vendor service only; synthetic data.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';

import { authService, vendorService, type Vendor, type VendorLocationLive, type VendorLocationMeta } from '@/services';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { ClearedAppProviders as AppProviders, clearQueryClients } from '../../../../../jest/cleared-providers';
import { LOCATION_DIALOG_MAX_WIDTH, locationPaneHeight, VENDOR_LOCATION_TEXT, VendorLocationDialog } from '../VendorLocationDialog';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 1280, height: 900, scale: 1, fontScale: 1 })),
}));
jest.mock('../LocationPicker/LocationMap', () => {
  const { Text: T } = jest.requireActual('react-native');
  return {
    LocationMap: ({ value, label }: { value: { lat: number; lng: number } | null; label: string }) => (
      <T testID="fake-map" accessibilityLabel={label}>
        {value ? `marker at ${value.lat.toFixed(6)},${value.lng.toFixed(6)}` : 'no marker'}
      </T>
    ),
  };
});
jest.mock('expo-image', () => {
  const { Text: T } = jest.requireActual('react-native');
  return { Image: ({ source }: { source: { uri: string } }) => <T testID="fake-image">{source.uri}</T> };
});

const windowSize = useWindowDimensions as jest.Mock;
const fakeVendors = vendorService as FakeVendorService;
const ALPHA = TEST_VENDORS[0];
const PIN = '10.293400,123.901200';
const MOVED = '10.296100,123.901200';
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const RE_VERIFIED = { byName: 'Ben Reyes', at: '2026-12-15T03:30:00.000Z', accuracyM: 6.2, hasPhoto: true };
const onSite: Vendor = { ...ALPHA, businessLocation: PIN, locationVerification: VERIFIED };
const OLD_PHOTO = 'data:image/jpeg;base64,T0xEUEhPVE8';
const NEW_PHOTO = 'data:image/jpeg;base64,TkVXUEhPVE8';
const ID = 'loc';

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
beforeEach(() => {
  windowSize.mockReturnValue({ width: 1280, height: 900, scale: 1, fontScale: 1 });
  fakeVendors.__seed(onSite);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => clearQueryClients());

/** Opens and closes the dialog like the row editor does (mounted only while open). */
function Harness({ vendorId = ALPHA.id, startOpen = true }: { vendorId?: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Open location" onPress={() => setOpen(true)}>
        <Text>open</Text>
      </Pressable>
      {open ? <VendorLocationDialog vendorId={vendorId} vendorName="Alpha Testvendor" onClose={() => setOpen(false)} testID={ID} /> : null}
    </>
  );
}

function renderDialog(props: { vendorId?: string; startOpen?: boolean } = {}) {
  return render(
    <AppProviders>
      <Harness {...props} />
    </AppProviders>,
  );
}

const dialog = () => within(screen.getByTestId(ID));
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

/** The Modal host of the dialog (its `onRequestClose` is Escape on web and the backdrop). */
function modalHost() {
  let node: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId(ID);
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('Modal host not found');
  return node;
}

async function ready() {
  expect(await screen.findByTestId(`${ID}-details`)).toBeOnTheScreen();
}

describe('layout and details (AC25)', () => {
  it('1280 px: map and store photo side by side in one row; who, when, accuracy and coordinates', async () => {
    await renderDialog();
    await ready();
    expect(flat(ID)).toMatchObject({ maxWidth: LOCATION_DIALOG_MAX_WIDTH });
    expect(LOCATION_DIALOG_MAX_WIDTH).toBe(1100);
    const panes = screen.getByTestId(`${ID}-panes`);
    expect(flat(`${ID}-panes`)).toMatchObject({ flexDirection: 'row' });
    expect(within(panes).getByTestId(`${ID}-map`)).toBeOnTheScreen();
    expect(within(panes).getByTestId(`${ID}-photo-pane`)).toBeOnTheScreen();
    expect(dialog().getByText('marker at 10.293400,123.901200')).toBeOnTheScreen();
    expect(await dialog().findByLabelText('Storefront of Alpha Testvendor')).toBeOnTheScreen();
    const details = within(screen.getByTestId(`${ID}-details`));
    expect(details.getByText('Verified on site by Ana Cruz')).toBeOnTheScreen();
    expect(details.getByText('14 Dec 2026, 10:00 AM')).toBeOnTheScreen();
    expect(details.getByText('Accuracy ±12 m')).toBeOnTheScreen();
    expect(details.getByText('10.293400, 123.901200')).toBeOnTheScreen();
    expect(details.getByText(ALPHA.id)).toBeOnTheScreen();
    expect(details.getByText(ALPHA.businessAddress)).toBeOnTheScreen();
    expect(details.getByTestId(`${ID}-details-badge`)).toHaveTextContent('Verified on site');
  });

  it('"Open in Google Maps" links to the pin (web anchor in a new tab)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await renderDialog();
    await ready();
    const link = screen.getByTestId(`${ID}-details-maps`);
    expect(link).toHaveTextContent('Open in Google Maps');
    expect(link.props.href).toBe('https://www.google.com/maps/search/?api=1&query=10.29340,123.90120');
    expect(link.props.hrefAttrs).toEqual({ target: '_blank', rel: 'noopener noreferrer' });
  });

  it('pane height is clamped between 280 and 520', () => {
    expect(locationPaneHeight(500)).toBe(280);
    expect(locationPaneHeight(800)).toBe(440);
    expect(locationPaneHeight(1400)).toBe(520);
  });
});

describe('narrow widths and empty states (AC26)', () => {
  it('600 px: the panes stack', async () => {
    windowSize.mockReturnValue({ width: 600, height: 800, scale: 1, fontScale: 1 });
    await renderDialog();
    await ready();
    expect(flat(`${ID}-panes`)).toMatchObject({ flexDirection: 'column' });
  });

  it('a pin without a photo shows the map and "No store photo yet"', async () => {
    fakeVendors.__seed({ ...onSite, locationVerification: { ...VERIFIED, hasPhoto: false } });
    const photo = jest.spyOn(vendorService, 'locationPhoto');
    await renderDialog();
    await ready();
    expect(dialog().getByTestId('fake-map')).toBeOnTheScreen();
    expect(dialog().getByText(VENDOR_LOCATION_TEXT.noPhoto)).toBeOnTheScreen();
    expect(photo).not.toHaveBeenCalled();
  });

  it('no pin: the no-location text and neither pane', async () => {
    fakeVendors.__seed({ ...ALPHA, businessLocation: null, locationVerification: null });
    await renderDialog();
    await ready();
    expect(dialog().getByText('No location yet. An inspector sets it with CI Location in the app.')).toBeOnTheScreen();
    expect(screen.queryByTestId(`${ID}-panes`)).toBeNull();
    expect(screen.queryByTestId('fake-map')).toBeNull();
    expect(screen.queryByTestId(`${ID}-photo-pane`)).toBeNull();
  });
});

describe('loading, error and missing (AC28)', () => {
  it('"Loading location…" shows first', async () => {
    let emit: ((live: VendorLocationLive | null, meta: VendorLocationMeta) => void) | null = null;
    jest.spyOn(vendorService, 'watchLocation').mockImplementationOnce((_id, onChange) => {
      emit = onChange;
      return () => undefined;
    });
    await renderDialog();
    expect(dialog().getByText(VENDOR_LOCATION_TEXT.loading)).toBeOnTheScreen();
    await act(async () => emit?.({ businessAddress: ALPHA.businessAddress, businessLocation: PIN, locationVerification: VERIFIED }, { fromCache: false }));
    expect(screen.queryByText(VENDOR_LOCATION_TEXT.loading)).toBeNull();
    expect(screen.getByTestId(`${ID}-details`)).toBeOnTheScreen();
  });

  it('a watch error shows the message with Retry; Retry subscribes again and shows the data', async () => {
    await renderDialog();
    await ready();
    await act(async () => fakeVendors.__failWatch(ALPHA.id));
    expect(dialog().getByText('The location could not be loaded.')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);
    await fireEvent.press(screen.getByTestId(`${ID}-retry`));
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await ready();
  });

  it('a missing vendor shows "Vendor not found."', async () => {
    await renderDialog({ vendorId: 'CEB-VND-2026-9999' });
    expect(await dialog().findByText('Vendor not found.')).toBeOnTheScreen();
  });
});

describe('real-time updates (AC29, AC30)', () => {
  it('a CI save while open moves the marker, updates the coordinates and details, and loads the new photo', async () => {
    const photo = jest
      .spyOn(vendorService, 'locationPhoto')
      .mockResolvedValueOnce(OLD_PHOTO)
      .mockResolvedValueOnce(NEW_PHOTO);
    await renderDialog();
    await ready();
    expect(await dialog().findByText(OLD_PHOTO)).toBeOnTheScreen();
    expect(photo).toHaveBeenCalledTimes(1);
    expect(photo).toHaveBeenLastCalledWith(ALPHA.id, 'full');

    // The inspector saves CI Location (photo + GPS); the snapshot arrives through the listener.
    await act(async () => fakeVendors.__setLocation(ALPHA.id, { businessLocation: MOVED, locationVerification: RE_VERIFIED }));

    // Coordinates: the map marker and the details text, without reopening.
    await waitFor(() => expect(dialog().getByText('marker at 10.296100,123.901200')).toBeOnTheScreen());
    expect(dialog().getByText('10.296100, 123.901200')).toBeOnTheScreen();
    expect(screen.queryByText('10.293400, 123.901200')).toBeNull();
    expect(dialog().getByText('Verified on site by Ben Reyes')).toBeOnTheScreen();
    expect(dialog().getByText('Accuracy ±7 m')).toBeOnTheScreen();
    // Photo: one more full-size fetch, and the new image replaces the old one.
    expect(await dialog().findByText(NEW_PHOTO)).toBeOnTheScreen();
    expect(screen.queryByText(OLD_PHOTO)).toBeNull();
    expect(photo).toHaveBeenCalledTimes(2);
    expect(photo).toHaveBeenLastCalledWith(ALPHA.id, 'full');
    // Announced politely, and the dialog is still listening.
    expect(screen.getByTestId(`${ID}-announcer`)).toHaveTextContent(VENDOR_LOCATION_TEXT.updated);
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
  });

  it('an unrelated change, or an emit with the same verification time, makes no new photo call (AC30)', async () => {
    const photo = jest.spyOn(vendorService, 'locationPhoto');
    await renderDialog();
    await ready();
    await waitFor(() => expect(photo).toHaveBeenCalledTimes(1));
    await act(async () => fakeVendors.__setLocation(ALPHA.id, { businessType: 'Fruit stand' }));
    await act(async () => fakeVendors.__setLocation(ALPHA.id, { locationVerification: { ...VERIFIED } }));
    expect(photo).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(`${ID}-announcer`)).toHaveTextContent('');
  });
});

describe('subscribe and unsubscribe (AC31)', () => {
  it('opening sets one listener; the close button, Escape/backdrop and three cycles leave none', async () => {
    await renderDialog({ startOpen: false });
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Open location' }));
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(screen.queryByTestId(ID)).toBeNull();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Open location' }));
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await act(async () => modalHost().props.onRequestClose());
    expect(screen.queryByTestId(ID)).toBeNull();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(0);

    for (let i = 0; i < 3; i += 1) {
      await fireEvent.press(screen.getByRole('button', { name: 'Open location' }));
      expect(fakeVendors.__activeWatches()).toBeLessThanOrEqual(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
      expect(fakeVendors.__activeWatches()).toBe(0);
    }
  });

  it('unmounting while open ends the listener', async () => {
    const r = await renderDialog();
    expect(fakeVendors.__activeWatches(ALPHA.id)).toBe(1);
    await r.unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });
});

describe('status line (AC33)', () => {
  it('"Connecting…" while from cache, "Live" after a server snapshot', async () => {
    await renderDialog();
    await ready();
    await act(async () => fakeVendors.__setLocation(ALPHA.id, {}, { fromCache: true }));
    expect(screen.getByTestId(`${ID}-details-status`)).toHaveTextContent('Connecting…');
    await act(async () => fakeVendors.__setLocation(ALPHA.id, {}, { fromCache: false }));
    expect(screen.getByTestId(`${ID}-details-status`)).toHaveTextContent('Live');
  });
});
