import { useEffect, useState } from 'react';

/**
 * The current time, refreshed every `intervalMs` while mounted (route statuses recompute on screen,
 * so a route turns gray when its shift ends without a refetch, plan D12).
 */
export function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
