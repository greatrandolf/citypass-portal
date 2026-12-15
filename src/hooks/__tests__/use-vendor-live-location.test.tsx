/**
 * ci-location-live-view AC32 (and the AC29 cache patch): `useVendorLiveLocation` listens to one
 * vendor while mounted, follows id changes without leaks, and is officer-only. Synthetic data only.
 */
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { createQueryClient, QueryClient, QueryProvider } from '@packages/tanstack/query';

import { AuthProvider } from '@/hooks/use-auth';
import { useVendorLiveLocation, vendorKeys } from '@/hooks/use-vendors';
import { authService, vendorService, type Vendor } from '@/services';

import { TEST_STAFF, TEST_VENDORS, type FakeAuthService, type FakeVendorService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeVendors = vendorService as FakeVendorService;
const A = TEST_VENDORS[0];
const B = TEST_VENDORS[1];
const PIN = '10.293400,123.901200';
const MOVED = '10.296200,123.903100';
const VERIFIED = { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12, hasPhoto: true };

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryProvider client={client}>
    <AuthProvider>{children}</AuthProvider>
  </QueryProvider>
);

beforeEach(() => {
  client = createQueryClient();
  fakeAuth.__reset();
  fakeVendors.__seed({ ...A, businessLocation: PIN, locationVerification: VERIFIED });
  fakeVendors.__seed({ ...B, businessLocation: null, locationVerification: null });
});
afterEach(() => client.clear());

describe('useVendorLiveLocation (AC32)', () => {
  it('null subscribes to nothing', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const { result } = await renderHook(() => useVendorLiveLocation(null), { wrapper });
    expect(fakeVendors.__activeWatches()).toBe(0);
    expect(result.current).toMatchObject({ status: 'loading', live: null });
  });

  it('a session without the officer role subscribes to nothing', async () => {
    for (const who of ['inspector', 'admin', 'streetSweeper'] as const) {
      fakeAuth.__signInAs(TEST_STAFF[who]);
      const r = await renderHook(() => useVendorLiveLocation(A.id), { wrapper });
      expect(fakeVendors.__activeWatches()).toBe(0);
      await r.unmount();
    }
  });

  it('subscribes on mount, reports the snapshot, and unsubscribes on unmount', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const { result, unmount } = await renderHook(() => useVendorLiveLocation(A.id), { wrapper });
    expect(fakeVendors.__activeWatches(A.id)).toBe(1);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({
      live: { businessAddress: A.businessAddress, businessLocation: PIN, locationVerification: VERIFIED },
      fromCache: false,
    });
    await unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });

  it('id A → B: A is unsubscribed before B emits, and a late emit from A is ignored', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const seen: { id: string; location: string | null | undefined; status: string }[] = [];
    const { result, rerender } = await renderHook(
      ({ id }: { id: string }) => {
        const state = useVendorLiveLocation(id);
        seen.push({ id, location: state.live?.businessLocation, status: state.status });
        return state;
      },
      { wrapper, initialProps: { id: A.id } },
    );
    await waitFor(() => expect(result.current.live?.businessLocation).toBe(PIN));
    await rerender({ id: B.id });
    expect(fakeVendors.__activeWatches(A.id)).toBe(0);
    expect(fakeVendors.__activeWatches(B.id)).toBe(1);
    await act(async () => fakeVendors.__setLocation(A.id, { businessLocation: MOVED }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.live).toEqual({ businessAddress: B.businessAddress, businessLocation: null, locationVerification: null });
    // No render for B ever showed A's pin (the first B render is "loading"), and A's late emit changed nothing.
    const forB = seen.filter((r) => r.id === B.id);
    expect(forB[0]).toMatchObject({ status: 'loading', location: undefined });
    expect(forB.every((r) => r.location !== PIN && r.location !== MOVED)).toBe(true);
    expect(fakeVendors.__activeWatches()).toBe(1);
  });

  it('a missing vendor is "missing"; an error is "error" and retry subscribes again', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    const missing = await renderHook(() => useVendorLiveLocation('CEB-VND-2026-9999'), { wrapper });
    await waitFor(() => expect(missing.result.current.status).toBe('missing'));
    await missing.unmount();

    const { result } = await renderHook(() => useVendorLiveLocation(A.id), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => fakeVendors.__failWatch(A.id));
    expect(result.current.status).toBe('error');
    expect(fakeVendors.__activeWatches(A.id)).toBe(0);
    await act(async () => result.current.retry());
    expect(fakeVendors.__activeWatches(A.id)).toBe(1);
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('every snapshot patches the cached vendor (list and detail), location fields only (AC29)', async () => {
    fakeAuth.__signInAs(TEST_STAFF.officer);
    client.setQueryData<Vendor[]>(vendorKeys.list(), [{ ...A, businessLocation: PIN, locationVerification: VERIFIED }, B]);
    client.setQueryData<Vendor>(vendorKeys.detail(A.id), { ...A, businessLocation: PIN, locationVerification: VERIFIED });
    const { result } = await renderHook(() => useVendorLiveLocation(A.id), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const next = { ...VERIFIED, byName: 'Ben Reyes', at: '2026-12-15T03:00:00.000Z', accuracyM: 8 };
    await act(async () => fakeVendors.__setLocation(A.id, { businessLocation: MOVED, locationVerification: next, fullName: 'Server Side Rename' }));
    await waitFor(() => expect(result.current.live?.businessLocation).toBe(MOVED));
    const listed = client.getQueryData<Vendor[]>(vendorKeys.list())?.find((v) => v.id === A.id);
    expect(listed).toMatchObject({ businessLocation: MOVED, locationVerification: next, fullName: A.fullName });
    expect(client.getQueryData<Vendor>(vendorKeys.detail(A.id))).toMatchObject({ businessLocation: MOVED, locationVerification: next });
    // Other vendors are untouched.
    expect(client.getQueryData<Vendor[]>(vendorKeys.list())?.find((v) => v.id === B.id)).toBe(B);
  });
});
