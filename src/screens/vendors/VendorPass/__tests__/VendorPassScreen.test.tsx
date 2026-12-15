/** Full Pass View shows both card sides (AC5). Synthetic fake data only. */
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { Colors } from '@/constants/theme';
import { authService, vendorService } from '@/services';
import { createQrMatrix, qrPathData } from '@packages/ui/QrCode';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';

let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

beforeEach(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});

async function openPass(id: string) {
  await renderRouter(appRoutes(), { initialUrl: `/vendors/${id}` });
  return screen.findByTestId('pass-card-sides');
}

describe('VendorPassScreen card sides (AC5)', () => {
  it.each([1440, 375])('shows the front and the back at %i px', async (width) => {
    mockWidth = width;
    const sides = await openPass('CEB-VND-2026-0001');
    const front = within(sides).getByTestId('pass-card-front');
    const back = within(sides).getByTestId('pass-card-back');
    expect(front).toBeOnTheScreen();
    expect(back).toBeOnTheScreen();
    // A wrapping row: side by side when two cards fit, otherwise the back below the front.
    expect(sides).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(within(front).getByTestId('id-card-name')).toHaveTextContent('ALPHA TESTVENDOR');
    expect(within(back).getByTestId('id-card-back-contact-name')).toHaveTextContent('ECHO TESTCONTACT');
    expect(within(back).getByTestId('id-card-back-contact-number')).toHaveTextContent('0918-000-0009');
    expect(within(back).getByTestId('id-card-back-term-1')).toHaveTextContent(/Test Vendors Association \(TVA\)\.$/);
  });

  it('prints write-in lines on the back of a vendor without an emergency contact', async () => {
    mockWidth = 1440;
    const sides = await openPass('CEB-VND-2026-0002');
    const back = within(sides).getByTestId('pass-card-back');
    expect(within(back).getByTestId('id-card-back-write-in-name')).toBeOnTheScreen();
    expect(within(back).getByTestId('id-card-back-write-in-address')).toBeOnTheScreen();
    expect(within(back).getByTestId('id-card-back-write-in-number')).toBeOnTheScreen();
  });

  // Regression: the back was shorter than the front (458 vs 545 px at 395 px wide).
  it.each([1440, 375])('gives the back the front\'s measured height at %i px', async (width) => {
    mockWidth = width;
    const sides = await openPass('CEB-VND-2026-0001');
    const front = within(sides).getByTestId('pass-card-front');
    await fireEvent(front, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 395, height: 545 } } });
    expect(within(sides).getByTestId('pass-card-back')).toHaveStyle({ minHeight: 545 });
    await fireEvent(front, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 480 } } });
    expect(within(sides).getByTestId('pass-card-back')).toHaveStyle({ minHeight: 480 });
  });
});

describe('VendorPassScreen QR (qr-public-page AC4/AC5)', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN;
  });

  it.each([
    ['the plain token while the setting is off', undefined, ''],
    ['the public page link while it is on', 'https://citypass-portal.expo.app', 'https://citypass-portal.expo.app/v#'],
  ])('encodes %s, with the standard 4-module border', async (_label, origin, prefix) => {
    if (origin) process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN = origin;
    await openPass('CEB-VND-2026-0001');
    const { qrToken } = (await vendorService.get('CEB-VND-2026-0001')) ?? {};
    const { d } = qrPathData(createQrMatrix(`${prefix}${qrToken}`));
    expect(JSON.stringify(screen.toJSON())).toContain(JSON.stringify(d));
  });
});

describe('VendorPassScreen status badge (ci-pending-status AC26)', () => {
  const fakeVendors = vendorService as FakeVendorService;
  const VERIFIED = { byName: 'Test Inspector', at: '2026-11-20T02:00:00.000Z', accuracyM: 12, hasPhoto: true };
  const PIN = '10.293400,123.901200';
  const status = () => within(screen.getByTestId('pass-status'));

  beforeEach(() => {
    mockWidth = 1440;
  });

  it('Pending CI (warning) for an active vendor not verified on site', async () => {
    const [, bravo] = TEST_VENDORS;
    fakeVendors.__seed({ ...bravo, status: 'active', businessLocation: null, locationVerification: null });
    await openPass(bravo.id);
    expect(status().getByText('Pending CI')).toBeOnTheScreen();
    expect(status().queryByText('Active')).toBeNull();
    expect(screen.getByTestId('pass-status')).toHaveStyle({ backgroundColor: Colors.light.warningContainer });
  });

  it('Active for a verified vendor', async () => {
    const [alpha] = TEST_VENDORS;
    fakeVendors.__seed({ ...alpha, status: 'active', businessLocation: PIN, locationVerification: VERIFIED });
    await openPass(alpha.id);
    expect(status().getByText('Active')).toBeOnTheScreen();
    expect(status().queryByText('Pending CI')).toBeNull();
    expect(screen.getByTestId('pass-status')).toHaveStyle({ backgroundColor: Colors.light.successContainer });
  });

  it('Expiring Soon and Expired are unchanged for unverified vendors', async () => {
    const [, , charlie] = TEST_VENDORS;
    fakeVendors.__seed({ ...charlie, status: 'active', businessLocation: null, locationVerification: null });
    await openPass(charlie.id);
    expect(status().getByText('Expiring Soon')).toBeOnTheScreen();
    await screen.unmount();
    fakeVendors.__seed({ ...charlie, id: 'CEB-VND-2026-0019', expiryDate: '2026-01-15', businessLocation: null, locationVerification: null });
    await openPass('CEB-VND-2026-0019');
    expect(status().getByText('Expired')).toBeOnTheScreen();
  });
});
