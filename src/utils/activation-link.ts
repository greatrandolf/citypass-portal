/**
 * Activation links: `<portal origin>/activate#token=<token>`. The token sits in the URL fragment,
 * so browsers never send it to the hosting server or in a Referer header. Pure.
 */

/** 32 random bytes, base64url without padding (the backend's format). */
export const ACTIVATION_TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

export const ACTIVATION_PATH = '/activate';

export function buildActivationUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}${ACTIVATION_PATH}#token=${token}`;
}

/** The token from a location hash such as `#token=…` (or `token=…`), or null. */
export function parseActivationFragment(hash: string | null | undefined): string | null {
  if (!hash) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get('token');
  return token && ACTIVATION_TOKEN_FORMAT.test(token) ? token : null;
}
