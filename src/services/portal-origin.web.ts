/** Web: activation links use the portal's own origin (EAS Hosting, or localhost in development). */
export function portalOrigin(): string | null {
  return typeof window === 'undefined' ? null : window.location.origin;
}
