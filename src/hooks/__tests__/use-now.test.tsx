/** `useNow` ticks on its interval (AC-25: statuses recompute without a refetch). */
import { act, renderHook } from '@testing-library/react-native';

import { useNow } from '@/hooks/use-now';

beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-06T23:59:00Z') }));
afterEach(() => jest.useRealTimers());

it('returns the current time and updates every interval', async () => {
  const { result, unmount } = await renderHook(() => useNow(30_000));
  expect(result.current.toISOString()).toBe('2026-12-06T23:59:00.000Z');
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  expect(result.current.toISOString()).toBe('2026-12-06T23:59:30.000Z');
  await act(async () => {
    jest.advanceTimersByTime(90_000);
  });
  expect(result.current.toISOString()).toBe('2026-12-07T00:01:00.000Z');
  await unmount();
  // No tick after unmount.
  await act(async () => {
    jest.advanceTimersByTime(60_000);
  });
  expect(result.current.toISOString()).toBe('2026-12-07T00:01:00.000Z');
});
