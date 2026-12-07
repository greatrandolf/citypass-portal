/** Test wrapper with the app's real providers (fresh query cache per render). */
import type { ReactNode } from 'react';

import { createQueryClient, QueryProvider } from '@packages/tanstack/query';

import { AuthProvider } from '@/hooks/use-auth';
import { VendorWorkspaceProvider } from '@/hooks/use-vendor-workspace';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryProvider client={createQueryClient()}>
      <AuthProvider>
        <VendorWorkspaceProvider>{children}</VendorWorkspaceProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
