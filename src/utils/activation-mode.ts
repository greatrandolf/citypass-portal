/**
 * How a new account activates, from its roles (feature-plan D1). Pure.
 *
 * - `verifier`: the CityPass Verifier only (scan the QR code, create a 6-digit PIN).
 * - `web`: the web portal only (open the link, create a password). No QR code: a Verifier scan
 *   would use up the single-use token on a PIN and leave the account without a password.
 * - `both`: a Verifier role and a portal role; the one link works for either, but only once.
 */
import type { AccountRole } from '@/services/auth';

export type ActivationMode = 'web' | 'verifier' | 'both';

/**
 * Roles that work in the CityPass Verifier with a phone PIN (the backend's `APP_ROLES`).
 * `streetSweeper` stays one even while hidden in the portal.
 */
export const VERIFIER_ROLES: readonly AccountRole[] = ['inspector', 'ciLocation', 'streetSweeper'];

/** True when `roles` may use the CityPass app (ci-location-role D4). An unexpanded `['superAdmin']` may not. */
export function hasAppRole(roles: readonly AccountRole[]): boolean {
  return roles.some((r) => VERIFIER_ROLES.includes(r));
}

/** Roles that use the web portal. */
const PORTAL_ROLES: readonly AccountRole[] = ['officer', 'admin'];

export function activationModeFor(roles: readonly AccountRole[]): ActivationMode {
  // A Super Admin holds every role (inspector too), but is a web portal user.
  if (roles.includes('superAdmin')) return 'web';
  const verifier = hasAppRole(roles);
  const portal = roles.some((r) => PORTAL_ROLES.includes(r));
  if (verifier && portal) return 'both';
  if (verifier) return 'verifier';
  return 'web';
}
