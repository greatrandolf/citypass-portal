/** Which workflows group the sidebar / nav sheet shows (feature-plan Amendment A3). Pure. */
import type { AccountRole } from '@/services/auth';
import { hasRole } from '@/utils/roles';

export type WorkflowGroup = 'vendors' | 'sweepers';

export const isVendorPath = (pathname: string) => pathname === '/vendors' || pathname.startsWith('/vendors/');
export const isSweeperPath = (pathname: string) => pathname.startsWith('/street-sweepers');

/**
 * One workflows group at a time, to save space: the current module's group; outside a module, the
 * group of the user's landing module (officer → Vendor, else streetSweeper → Sweeper, else none).
 * A group only appears for users who hold that module's role.
 */
export function workflowGroupFor(pathname: string, roles: readonly AccountRole[] | null | undefined): WorkflowGroup | null {
  const officer = hasRole(roles, 'officer');
  const sweeper = hasRole(roles, 'streetSweeper');
  if (isVendorPath(pathname) && officer) return 'vendors';
  if (isSweeperPath(pathname) && sweeper) return 'sweepers';
  if (officer) return 'vendors';
  if (sweeper) return 'sweepers';
  return null;
}
