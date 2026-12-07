/**
 * TEST-ONLY minimal types for `react-dom/client` (react-dom ships no types and `@types/react-dom` is
 * not a dependency). Only what the web router test (`*.router.test.tsx`) uses.
 */
declare module 'react-dom/client' {
  import type { ReactNode } from 'react';

  export type Root = { render(children: ReactNode): void; unmount(): void };
  export function createRoot(container: Element | DocumentFragment): Root;
}
