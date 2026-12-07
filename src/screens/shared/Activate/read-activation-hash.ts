/**
 * iOS/Android portal builds: activation links are opened in a browser (web-first), so there is no
 * fragment to read. The web version is `read-activation-hash.web.ts`.
 */
export const ACTIVATION_LINKS_SUPPORTED = false;

export function takeActivationToken(): string | null {
  return null;
}

export function activationTokenSnapshot(): string | null {
  return null;
}

export function subscribeActivationToken(_onChange: () => void): () => void {
  return () => undefined;
}
