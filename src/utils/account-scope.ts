/**
 * Display-only mirror of the backend's `lib/account-scope.ts` (Amendment A), computed from the
 * session's roles. It decides what User Accounts shows or disables; the server stays authoritative
 * and rejects anything out of scope with "You can't manage this account.". Pure.
 */
import { ACCOUNT_ROLES, type AccountRole, type ModuleRole } from '@/services/auth';

import { isRoleVisible, moduleRolesOf } from './roles';

export type AccountScope = { tier: 'super' } | { tier: 'admin'; modules: ModuleRole[] };

/**
 * The viewer's scope, or null when it cannot manage accounts. As on the server, a Super Admin is
 * "expanded or nothing": `superAdmin` counts only together with `admin`.
 */
export function scopeOf(roles: readonly AccountRole[] | null | undefined): AccountScope | null {
  if (!roles?.includes('admin')) return null;
  if (roles.includes('superAdmin')) return { tier: 'super' };
  return { tier: 'admin', modules: moduleRolesOf(roles) };
}

const hasTier = (roles: readonly AccountRole[]) => roles.includes('admin') || roles.includes('superAdmin');

/** Whether `scope` may see and change an account with `targetRoles`. */
export function canManage(scope: AccountScope, targetRoles: readonly AccountRole[]): boolean {
  if (scope.tier === 'super') return true;
  if (hasTier(targetRoles)) return false;
  const modules = moduleRolesOf(targetRoles);
  return modules.length > 0 && modules.every((r) => scope.modules.includes(r));
}

/** Whether `scope` may give an account exactly `roles` (same rules as `canManage`). */
export function canGrant(scope: AccountScope, roles: readonly AccountRole[]): boolean {
  return canManage(scope, roles);
}

/** The roles the viewer can tick at all (Super Admin only for Super Admins). */
export function grantableRoles(scope: AccountScope | null): AccountRole[] {
  if (!scope) return [];
  if (scope.tier === 'super') return [...ACCOUNT_ROLES];
  return [...scope.modules];
}

/**
 * The grantable roles the portal shows (hidden modules left out). New account needs at least one:
 * an Admin whose modules are all hidden has nothing it can tick.
 */
export function visibleGrantableRoles(scope: AccountScope | null): AccountRole[] {
  return grantableRoles(scope).filter(isRoleVisible);
}
