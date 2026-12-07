/**
 * Web: the activation token from `location.hash` (`#token=…`). Reading it removes the fragment
 * from the address bar and history with `history.replaceState`, so the token is not left in the
 * URL; the value is kept in memory for this page. A pasted link on the same page (`hashchange`)
 * is read the same way. Used through `useSyncExternalStore`, whose server snapshot is `undefined`.
 */
import { parseActivationFragment } from '@/utils/activation-link';

export const ACTIVATION_LINKS_SUPPORTED = true;

/** undefined = the location has not been read yet. */
let cached: string | null | undefined;

function readLocation(): void {
  const { hash, pathname, search } = window.location;
  if (hash) {
    cached = parseActivationFragment(hash);
    window.history.replaceState(window.history.state, '', `${pathname}${search}`);
  } else if (cached === undefined) {
    cached = null;
  }
}

/** Reads (and strips) the fragment if present; returns the token of this page, or null. */
export function takeActivationToken(): string | null {
  if (typeof window === 'undefined') return null;
  readLocation();
  return cached ?? null;
}

/** `useSyncExternalStore` snapshot: reads the location once, then the kept value. */
export function activationTokenSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  if (cached === undefined) readLocation();
  return cached ?? null;
}

export function subscribeActivationToken(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onHash = () => {
    if (!window.location.hash) return;
    readLocation();
    onChange();
  };
  window.addEventListener('hashchange', onHash);
  return () => window.removeEventListener('hashchange', onHash);
}
