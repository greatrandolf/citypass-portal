/** Role helpers for routing, navigation and the User Accounts role checklist. Pure. */
import type { Href } from 'expo-router';

import { ACCOUNT_ROLES, type AccountRole, type ModuleRole } from '@/services/auth';

export const ROLE_LABELS: Record<AccountRole, string> = {
  officer: 'Officer',
  inspector: 'Inspector',
  streetSweeper: 'Street Sweepers',
  ccto: 'CCTO Personnel',
  admin: 'Admin',
  superAdmin: 'Super Admin',
};

/** Module roles in checklist order. */
export const CHECKLIST_MODULES: readonly ModuleRole[] = ['inspector', 'officer', 'streetSweeper', 'ccto'];

/** The two children of the "Vendor Management" parent checkbox. */
export const VENDOR_ROLES: readonly ModuleRole[] = ['inspector', 'officer'];

export function hasRole(roles: readonly AccountRole[] | null | undefined, role: AccountRole): boolean {
  return !!roles?.includes(role);
}

/**
 * Where a signed-in user lands: officers → Vendor Management, admins → User Accounts, street
 * sweeper staff → Street Sweepers, else the placeholder home.
 */
export function landingPath(roles: readonly AccountRole[] | null | undefined): Href {
  if (hasRole(roles, 'officer')) return '/vendors';
  if (hasRole(roles, 'admin')) return '/accounts';
  if (hasRole(roles, 'streetSweeper')) return '/street-sweepers';
  return '/home';
}

/** The roles to show as badges: a Super Admin (who holds every role) shows one "Super Admin". */
export function displayRoles(roles: readonly AccountRole[]): AccountRole[] {
  if (roles.includes('superAdmin')) return ['superAdmin'];
  return ACCOUNT_ROLES.filter((r) => roles.includes(r));
}

/** "Officer · Admin" style label, in a stable order (a Super Admin is just "Super Admin"). */
export function roleSummary(roles: readonly AccountRole[]): string {
  return displayRoles(roles)
    .map((r) => ROLE_LABELS[r])
    .join(' · ');
}

/**
 * The account's one-line role label (account menu): the desk for a Vendor Management officer with a
 * real desk (not a Super Admin), otherwise the role summary ("Super Admin" for a Super Admin).
 */
export function accountRoleLabel(roles: readonly AccountRole[] | null | undefined, desk: string | undefined): string {
  const hasDesk = hasRole(roles, 'officer') && !hasRole(roles, 'superAdmin') && !!desk && desk !== '—';
  return hasDesk ? (desk ?? '') : roleSummary(roles ?? []);
}

/** The role set to save: every role when Super Admin is ticked (the backend's `expandRoles`). */
export function expandRoles(roles: readonly AccountRole[]): AccountRole[] {
  if (roles.includes('superAdmin')) return [...ACCOUNT_ROLES];
  return sortRoles(roles);
}

/**
 * The parent "Vendor Management" box: checked with both children, mixed with one, else unchecked.
 * It always reflects both children, even when one of them is disabled.
 */
export function roleTreeState(roles: readonly AccountRole[]): boolean | 'mixed' {
  const count = VENDOR_ROLES.filter((r) => roles.includes(r)).length;
  if (count === VENDOR_ROLES.length) return true;
  return count > 0 ? 'mixed' : false;
}

/**
 * Checking the parent selects its ENABLED children; unchecking clears them. Disabled children and
 * other roles are kept as they are. `enabled` defaults to both children.
 */
export function toggleVendorParent(
  roles: readonly AccountRole[],
  checked: boolean,
  enabled: readonly ModuleRole[] = VENDOR_ROLES,
): AccountRole[] {
  const targets = VENDOR_ROLES.filter((r) => enabled.includes(r));
  const others = roles.filter((r) => !targets.includes(r as ModuleRole));
  return sortRoles(checked ? [...others, ...targets] : others);
}

export function toggleRole(roles: readonly AccountRole[], role: AccountRole, checked: boolean): AccountRole[] {
  const without = roles.filter((r) => r !== role);
  return sortRoles(checked ? [...without, role] : without);
}

/** Checklist order: the modules as listed, then the tiers. */
const CHECKLIST_ORDER: readonly AccountRole[] = [...CHECKLIST_MODULES, 'admin', 'superAdmin'];

/** Known roles in checklist order, deduplicated. */
export function sortRoles(roles: readonly AccountRole[]): AccountRole[] {
  return CHECKLIST_ORDER.filter((r) => roles.includes(r));
}

/** The module roles of a role set, in `ACCOUNT_ROLES` order (as the backend returns them). */
export function moduleRolesOf(roles: readonly AccountRole[]): ModuleRole[] {
  return ACCOUNT_ROLES.filter((r): r is ModuleRole => (CHECKLIST_MODULES as readonly AccountRole[]).includes(r) && roles.includes(r));
}
