/**
 * TEST-ONLY: the app's providers (like `providers.tsx`) with a query client per render that the test
 * file clears in `afterAll` (`clearQueryClients`). A cleared client cancels TanStack Query's 5-minute
 * garbage-collection timers, so a single test file exits as soon as it finishes.
 */
import { useState, type ReactNode } from 'react';

import { createQueryClient, QueryProvider, type QueryClient } from '@packages/tanstack/query';

import { AuthProvider } from '@/hooks/use-auth';
import { VendorWorkspaceProvider } from '@/hooks/use-vendor-workspace';

const clients: QueryClient[] = [];

export function ClearedAppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const created = createQueryClient();
    clients.push(created);
    return created;
  });
  return (
    <QueryProvider client={client}>
      <AuthProvider>
        <VendorWorkspaceProvider>{children}</VendorWorkspaceProvider>
      </AuthProvider>
    </QueryProvider>
  );
}

/** Clears every client created so far (call in `afterAll`, after the renders are unmounted). */
export function clearQueryClients(): void {
  for (const client of clients.splice(0)) client.clear();
}
