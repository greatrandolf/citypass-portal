/**
 * ci-location-live-view fix cycle 1. B3 across the screen: the row editor's listener pauses while the
 * preview's "Store photo" dialog shows the same vendor, so one vendor never has two listeners.
 * BUG-1: resizing across the two-column breakpoint keeps the queue and editor mounted (the open
 * location dialog and the queue search survive). Synthetic data only.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { authService, vendorService } from '@/services';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD, TEST_VENDORS, type FakeVendorService } from '../../../../../jest/fakes';
import { AppProviders } from '../../../../../jest/providers';
import { VendorRegistrationScreen } from '..';
import { VIEW_BUSINESS_LOCATION_LABEL } from '../VendorFormFields';

// The window width, changeable while rendered (the breakpoint hook re-renders on a resize).
const mockWidth = {
  value: 1440,
  listeners: new Set<() => void>(),
  set(width: number) {
    this.value = width;
    for (const listener of this.listeners) listener();
  },
};
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  const { useSyncExternalStore } = jest.requireActual('react');
  const subscribe = (listener: () => void) => {
    mockWidth.listeners.add(listener);
    return () => mockWidth.listeners.delete(listener);
  };
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(useSyncExternalStore(subscribe, () => mockWidth.value)) };
});
jest.mock('../LocationPicker/LocationMap', () => {
  const { Text: T } = jest.requireActual('react-native');
  return { LocationMap: () => <T testID="fake-map">map</T> };
});
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

const fakeVendors = vendorService as FakeVendorService;
const BRAVO = TEST_VENDORS[1];

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
afterEach(() => jest.restoreAllMocks());

async function renderScreen(width: number) {
  mockWidth.value = width;
  await render(
    <AppProviders>
      <VendorRegistrationScreen />
    </AppProviders>,
  );
  await waitFor(() => expect(screen.getAllByText(BRAVO.fullName).length).toBeGreaterThan(0));
}

async function openEditor(id: string, name: string) {
  await fireEvent.press(screen.getByRole('button', { name: `Edit ${name}` }));
  expect(await screen.findByTestId(`edit-panel-${id}`)).toBeOnTheScreen();
}

describe('one listener per vendor across the screen (B3)', () => {
  it('the preview "Store photo" dialog pauses the open editor of the same vendor; the editor resumes on close', async () => {
    await renderScreen(1440);
    await openEditor(BRAVO.id, BRAVO.fullName); // also previews Bravo
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);

    await fireEvent.press(screen.getByTestId('id-card-location'));
    expect(await screen.findByTestId('preview-location-dialog')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(screen.queryByTestId('preview-location-dialog')).toBeNull();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1); // the editor's, Bravo is still unverified
    await screen.unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });
});

describe('resizing across the two-column breakpoint (BUG-1)', () => {
  it.each([
    [1440, 1000],
    [1000, 1440],
  ])('%i px to %i px keeps the editor dialog open and the queue search text', async (from, to) => {
    await renderScreen(from);
    await openEditor(BRAVO.id, BRAVO.fullName);
    await fireEvent.changeText(screen.getByLabelText('Search vendors'), BRAVO.fullName);
    await fireEvent.press(screen.getByLabelText(VIEW_BUSINESS_LOCATION_LABEL));
    expect(await screen.findByTestId('edit-location-dialog')).toBeOnTheScreen();

    await act(async () => mockWidth.set(to));

    expect(screen.getByTestId('edit-location-dialog')).toBeOnTheScreen();
    expect(screen.getByLabelText('Search vendors')).toHaveProp('value', BRAVO.fullName);
    expect(screen.getByTestId(`edit-panel-${BRAVO.id}`)).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches(BRAVO.id)).toBe(1);
    await screen.unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });
});
