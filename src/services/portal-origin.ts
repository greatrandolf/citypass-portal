/**
 * iOS/Android portal builds have no web origin: activation links need `EXPO_PUBLIC_PORTAL_ORIGIN`
 * (the hosted portal URL). Without it the activation panel asks the admin to use the web portal.
 */
export function portalOrigin(): string | null {
  return process.env.EXPO_PUBLIC_PORTAL_ORIGIN?.trim() || null;
}
