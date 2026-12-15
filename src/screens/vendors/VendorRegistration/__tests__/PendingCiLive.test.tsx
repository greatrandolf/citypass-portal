/**
 * ci-pending-status AC21–AC23, AC28–AC30 [C]: "Pending CI" in the card preview, the Add Vendor
 * preview and the queue; it flips to "Active" live through the location dialog (AC28) and the row
 * editor (AC29, Addendum B's listener) without a refetch; display only (AC30). Synthetic data only.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Print from 'expo-print';

import { Colors } from '@/constants/theme';
import { TopBar } from '@/navigations/PortalNavigator/TopBar';
import { authService, vendorService, type Vendor } from '@/services';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { AppProviders } from '../../../../../jest/providers';
import { VendorRegistrationScreen } from '..';

jest.mock('../LocationPicker/LocationMap', () => {
  const { Text: T } = jest.requireActual('react-native');
  return {
    LocationMap: ({ value }: { value: { lat: number; lng: number } | null }) => (
      <T testID="fake-map">{value ? `marker at ${value.lat.toFixed(6)},${value.lng.toFixed(6)}` : 'no marker'}</T>
    ),
  };
});

// The fake vendor service is a module singleton: each test re-seeds the vendors it uses.
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

const fakeVendors = vendorService as FakeVendorService;
const PIN = '10.293400,123.901200';
const VERIFIED = { byName: 'Test Inspector', at: '2026-11-20T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
const [ALPHA, BRAVO, CHARLIE, DELTA] = TEST_VENDORS;
/** An extra synthetic vendor whose ID has lapsed (still not verified on site). */
const ECHO: Vendor = { ...TEST_VENDORS[1], id: 'CEB-VND-2026-0009', fullName: 'Echo Expiredvendor', expiryDate: '2026-01-15' };

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});

beforeEach(() => {
  // Alpha verified on site; Bravo unverified (no pin); Charlie expiring soon and unverified;
  // Delta deactivated; Echo expired and unverified.
  fakeVendors.__seed({ ...ALPHA, status: 'active', businessLocation: PIN, locationVerification: VERIFIED });
  fakeVendors.__seed({ ...BRAVO, status: 'active', businessLocation: null, locationVerification: null });
  fakeVendors.__seed({ ...CHARLIE, status: 'active', businessLocation: null, locationVerification: null });
  fakeVendors.__seed({ ...DELTA, status: 'revoked', businessLocation: null, locationVerification: null });
  fakeVendors.__seed({ ...ECHO, status: 'active', businessLocation: null, locationVerification: null });
});

afterEach(() => {
  jest.restoreAllMocks();
  (Print.printAsync as jest.Mock).mockClear();
});

async function renderScreen() {
  await render(
    <AppProviders>
      <TopBar showActions />
      <VendorRegistrationScreen />
    </AppProviders>,
  );
  await waitFor(() => expect(screen.getAllByText(ALPHA.fullName).length).toBeGreaterThan(0));
}

const cardStatus = () => screen.getByTestId('card-status');
const marker = (id: string) => screen.queryByTestId(`pending-ci-label-${id}`);

async function preview(id: string) {
  await fireEvent.press(screen.getByTestId(`queue-row-${id}`));
  await waitFor(() => expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent(id));
}

/** A CI Location save as the server writes it (pin plus on-site verification), seen by the listeners. */
const ciSave = (id: string) =>
  act(async () => fakeVendors.__setLocation(id, { businessLocation: '10.296100,123.901200', locationVerification: VERIFIED }));

describe('card preview chip (AC21)', () => {
  it('Pending CI (warning) for an unverified active vendor; Active for a verified one; expiry and deactivated win', async () => {
    await renderScreen();
    await preview(BRAVO.id);
    expect(cardStatus()).toHaveTextContent('Pending CI', { exact: true });
    expect(cardStatus()).toHaveStyle({ backgroundColor: Colors.light.warningContainer });
    await preview(ALPHA.id);
    expect(cardStatus()).toHaveTextContent('Active', { exact: true });
    expect(cardStatus()).toHaveStyle({ backgroundColor: Colors.light.successContainer });
    await preview(CHARLIE.id);
    expect(cardStatus()).toHaveTextContent('Expiring Soon', { exact: true });
    await preview(ECHO.id);
    expect(cardStatus()).toHaveTextContent('Expired', { exact: true });
    await preview(DELTA.id);
    expect(cardStatus()).toHaveTextContent('Deactivated', { exact: true });
  });
});

describe('Add Vendor (AC22)', () => {
  it('the draft previews Pending CI, and so does the issued vendor', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('add-vendor'));
    const dialog = within(await screen.findByTestId('add-vendor-dialog'));
    expect(screen.getByTestId('add-preview-status')).toHaveTextContent('Pending CI', { exact: true });
    await fireEvent.changeText(dialog.getByLabelText('Vendor Full Name'), 'Foxtrot Pendingtest');
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Association' })).toBeEnabled());
    await fireEvent.press(dialog.getByRole('button', { name: 'Association' }));
    await fireEvent.press(await screen.findByRole('radio', { name: '(TVA) TEST VENDORS ASSOCIATION' }));
    await fireEvent.changeText(dialog.getByLabelText('Type of Business'), 'Snacks');
    await fireEvent.changeText(dialog.getByLabelText('Business Address'), 'Stall 41');
    const create = jest.spyOn(vendorService, 'create');
    await fireEvent.press(dialog.getByRole('button', { name: 'Generate QR & Issue ID' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    const issued = (await create.mock.results[0].value) as Vendor;
    // Display only: nothing about the display status is sent.
    expect(create.mock.calls[0][0]).not.toHaveProperty('locationVerified');
    await waitFor(() => expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent(issued.id));
    expect(cardStatus()).toHaveTextContent('Pending CI', { exact: true });
    expect(marker(issued.id)).toHaveTextContent('Pending CI');
  });
});

describe('queue marker (AC23)', () => {
  it('on every unverified, non-deactivated row (expiring and expired too); never on verified or deactivated rows', async () => {
    await renderScreen();
    for (const id of [BRAVO.id, CHARLIE.id, ECHO.id]) {
      expect(marker(id)).toHaveTextContent('Pending CI');
      expect(marker(id)).toHaveStyle({ color: Colors.light.warning });
      expect(within(screen.getByTestId(`queue-row-${id}`)).getByTestId(`pending-ci-label-${id}`)).toBeOnTheScreen();
    }
    expect(marker(ALPHA.id)).toBeNull();
    expect(marker(DELTA.id)).toBeNull();
    // The Deactivated marker is unchanged.
    expect(screen.getByTestId(`deactivated-label-${DELTA.id}`)).toHaveTextContent('Deactivated');
  });
});

describe('live flip (AC28, AC29)', () => {
  it('AC28: through the location dialog, the chip and the queue marker flip without a refetch', async () => {
    await renderScreen();
    await preview(BRAVO.id);
    expect(cardStatus()).toHaveTextContent('Pending CI', { exact: true });
    expect(marker(BRAVO.id)).toBeOnTheScreen();
    const list = jest.spyOn(vendorService, 'list');
    await fireEvent.press(screen.getByTestId('id-card-location'));
    expect(await screen.findByTestId('preview-location-dialog')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await ciSave(BRAVO.id);
    await waitFor(() => expect(cardStatus()).toHaveTextContent('Active', { exact: true }));
    expect(marker(BRAVO.id)).toBeNull();
    // The dialog is still open, and nothing was refetched.
    expect(screen.getByTestId('preview-location-dialog')).toBeOnTheScreen();
    expect(list).not.toHaveBeenCalled();
  });

  it('AC29: through the row editor (Addendum B), the badge, chip and marker flip and the unsaved edit is kept', async () => {
    await renderScreen();
    await preview(BRAVO.id);
    await fireEvent.press(screen.getByRole('button', { name: `Edit ${BRAVO.fullName}` }));
    const editor = within(await screen.findByTestId(`edit-panel-${BRAVO.id}`));
    expect(editor.getByTestId('edit-location-source-pending')).toHaveTextContent('Pending CI');
    expect(cardStatus()).toHaveTextContent('Pending CI', { exact: true });
    await fireEvent.changeText(editor.getByLabelText('Contact Number'), '09170009999');
    // Addendum B: the editor listens to an unverified vendor; no location dialog is open.
    expect(screen.queryByTestId('preview-location-dialog')).toBeNull();
    expect(screen.queryByTestId('edit-location-dialog')).toBeNull();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    const list = jest.spyOn(vendorService, 'list');

    await ciSave(BRAVO.id);

    await waitFor(() => expect(editor.queryByTestId('edit-location-source-pending')).toBeNull());
    expect(editor.getByTestId('edit-location-source-badge')).toHaveTextContent('Verified on site');
    expect(cardStatus()).toHaveTextContent('Active', { exact: true });
    expect(marker(BRAVO.id)).toBeNull();
    expect(editor.getByLabelText('Contact Number')).toHaveProp('value', '09170009999');
    expect(list).not.toHaveBeenCalled();
  });
});

describe('display only (AC30)', () => {
  it('a pending vendor prints from the preview as before, and Deactivate / Restore are offered', async () => {
    await renderScreen();
    await preview(BRAVO.id);
    expect(cardStatus()).toHaveTextContent('Pending CI', { exact: true });
    await fireEvent.press(within(screen.getByTestId('id-card-preview-actions')).getByRole('button', { name: 'Print ID Card' }));
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const html = (Print.printAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(html).toContain('BRAVO TESTVENDOR');
    expect(html).not.toContain('Pending');

    await fireEvent.press(screen.getByRole('checkbox', { name: `Select ${BRAVO.fullName}` }));
    expect(screen.getByRole('button', { name: `Deactivate ${BRAVO.fullName}` })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: `Select ${DELTA.fullName}` }));
    expect(screen.getByTestId(`restore-${DELTA.id}`)).toBeOnTheScreen();
  });

  it('saving an edit of a pending vendor sends no display status', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    await preview(BRAVO.id);
    await fireEvent.press(screen.getByRole('button', { name: `Edit ${BRAVO.fullName}` }));
    const editor = within(await screen.findByTestId(`edit-panel-${BRAVO.id}`));
    await fireEvent.changeText(editor.getByLabelText('Type of Business'), 'RICE');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const sent = JSON.stringify(update.mock.calls[0]);
    for (const needle of ['locationVerified', 'pending-ci', 'Pending CI']) expect(sent).not.toContain(needle);
  });
});
