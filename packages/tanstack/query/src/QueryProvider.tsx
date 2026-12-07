import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { createQueryClient } from './query-client';

export type QueryProviderProps = {
  children: ReactNode;
  /** Inject a client (tests). Defaults to one client per provider instance. */
  client?: QueryClient;
};

export function QueryProvider({ children, client }: QueryProviderProps) {
  // One client per mounted provider, so server renders never share cache between requests.
  const [ownClient] = useState(createQueryClient);
  return <QueryClientProvider client={client ?? ownClient}>{children}</QueryClientProvider>;
}
