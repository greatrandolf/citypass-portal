import { QueryClient } from '@tanstack/react-query';

/**
 * Shared QueryClient factory. Data comes from in-memory services today, so a short stale time is
 * enough; retries are off under Jest so failing queries settle immediately.
 */
export function createQueryClient(): QueryClient {
  const isTest = process.env.NODE_ENV === 'test';
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: isTest ? false : 1,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}
