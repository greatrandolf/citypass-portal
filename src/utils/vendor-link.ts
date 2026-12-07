/**
 * What a vendor's QR encodes: a link to the public page (`<origin>/v#<qrToken>`), which any phone
 * camera opens, or the plain token. The token sits in the URL fragment, so browsers never send it to
 * the hosting server or in a Referer header. The Verifier reads both forms. Pure.
 */
export const PUBLIC_PASS_PATH = '/v';

/** `https://` plus a public domain name: no port, path, query or sign-in details. */
const HTTPS_HOST = /^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;

/**
 * The address printed on cards, or null for plain tokens. Only `EXPO_PUBLIC_VENDOR_LINK_ORIGIN`
 * turns links on, and anything but a public `https://host` is ignored: Verifier apps from before
 * link codes report them as tampered, and a wrong address would stay on cards until they expire.
 */
export function vendorLinkOrigin(): string | null {
  // Expo inlines this only when written out in full.
  const origin = (process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN ?? '').trim().replace(/\/$/, '');
  return HTTPS_HOST.test(origin) && !/\.localhost$/i.test(origin) ? origin : null;
}

/** The text to encode in a vendor's QR. */
export function vendorQrPayload(qrToken: string): string {
  const origin = vendorLinkOrigin();
  return origin ? `${origin}${PUBLIC_PASS_PATH}#${qrToken}` : qrToken;
}
