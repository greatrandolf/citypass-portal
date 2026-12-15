import { MODULE_ENABLED } from '@/constants/modules';
import { ACCOUNT_ROLES, type AccountRole } from '@/services/auth';
import {
  accountRoleLabel,
  CHECKLIST_MODULES,
  displayRoles,
  expandRoles,
  hasRole,
  isRoleVisible,
  moduleRolesOf,
  ROLE_LABELS,
  landingPath,
  roleSummary,
  roleTreeState,
  sortRoles,
  toggleRole,
  toggleVendorParent,
  VENDOR_ROLES,
  visibleChecklistModules,
} from '@/utils/roles';

import { withAllModulesOn } from '../../../jest/module-switch';

/** Every subset of the seven roles (128 sets). */
const ALL_ROLE_SETS: AccountRole[][] = Array.from({ length: 1 << ACCOUNT_ROLES.length }, (_, mask) =>
  ACCOUNT_ROLES.filter((_r, i) => mask & (1 << i)),
);

describe('hidden modules (switch off: the default)', () => {
  it('the switch hides Street Sweepers and CCTO Personnel only (AC-14)', () => {
    expect(MODULE_ENABLED).toEqual({ officer: true, inspector: true, streetSweeper: false, ccto: false, ciLocation: true });
    expect(ACCOUNT_ROLES.filter(isRoleVisible)).toEqual(['officer', 'inspector', 'ciLocation', 'admin', 'superAdmin']);
    expect(visibleChecklistModules()).toEqual(['inspector', 'ciLocation', 'officer']);
  });

  it('landingPath never returns /street-sweepers for any of the 128 role sets (AC-17)', () => {
    expect(ALL_ROLE_SETS).toHaveLength(128);
    for (const roles of ALL_ROLE_SETS) expect(landingPath(roles)).not.toBe('/street-sweepers');
    expect(landingPath(['streetSweeper'])).toBe('/home');
    expect(landingPath(['ccto'])).toBe('/home');
    expect(landingPath(['streetSweeper', 'admin'])).toBe('/accounts');
    expect(landingPath([...ACCOUNT_ROLES])).toBe('/vendors');
  });

  it('badges and labels leave hidden roles out (AC-21, AC-22)', () => {
    expect(displayRoles(['admin', 'ccto', 'officer'])).toEqual(['officer', 'admin']);
    expect(displayRoles(['inspector', 'streetSweeper'])).toEqual(['inspector']);
    expect(displayRoles(['streetSweeper'])).toEqual([]);
    expect(displayRoles(['ccto'])).toEqual([]);
    expect(displayRoles([...ACCOUNT_ROLES])).toEqual(['superAdmin']);
    expect(roleSummary(['streetSweeper'])).toBe('');
    expect(roleSummary(['streetSweeper', 'admin'])).toBe('Admin');
    expect(accountRoleLabel(['streetSweeper'], 'Market Admin Desk')).toBe('');
    expect(accountRoleLabel(['ccto'], undefined)).toBe('');
  });

  it('role semantics are unchanged: hidden roles are kept, sorted and expanded (D5)', () => {
    expect(CHECKLIST_MODULES).toEqual(['inspector', 'ciLocation', 'officer', 'streetSweeper', 'ccto']);
    expect(sortRoles(['officer', 'streetSweeper'])).toEqual(['officer', 'streetSweeper']);
    expect(toggleRole(['streetSweeper'], 'officer', true)).toEqual(['officer', 'streetSweeper']);
    expect(toggleRole(['inspector', 'streetSweeper'], 'inspector', false)).toEqual(['streetSweeper']);
    expect(toggleVendorParent(['ccto'], true)).toEqual(['inspector', 'ciLocation', 'officer', 'ccto']);
    expect(expandRoles(['superAdmin'])).toEqual([...ACCOUNT_ROLES]);
    expect(moduleRolesOf(['streetSweeper', 'admin'])).toEqual(['streetSweeper']);
  });
});

describe('landingPath (UA15, modules on)', () => {
  withAllModulesOn();

  it('officers go to /vendors, admins to /accounts, street sweeper staff to /street-sweepers, everyone else to /home', () => {
    expect(landingPath(['officer'])).toBe('/vendors');
    expect(landingPath(['officer', 'admin'])).toBe('/vendors');
    expect(landingPath(['admin'])).toBe('/accounts');
    expect(landingPath(['streetSweeper'])).toBe('/street-sweepers');
    expect(landingPath(['streetSweeper', 'officer'])).toBe('/vendors');
    expect(landingPath(['streetSweeper', 'admin'])).toBe('/accounts');
    expect(landingPath([])).toBe('/home');
    expect(landingPath(['ccto'])).toBe('/home');
    expect(landingPath(['inspector'])).toBe('/home');
    expect(landingPath(null)).toBe('/home');
  });
});

describe('role tree', () => {
  it('the Vendor Management parent is checked, mixed or unchecked', () => {
    expect(roleTreeState([])).toBe(false);
    expect(roleTreeState(['streetSweeper'])).toBe(false);
    expect(roleTreeState(['inspector'])).toBe('mixed');
    expect(roleTreeState(['officer', 'ccto'])).toBe('mixed');
    expect(roleTreeState(['officer', 'inspector'])).toBe('mixed');
    expect(roleTreeState(['officer', 'ciLocation', 'inspector'])).toBe(true);
  });

  it('toggling the parent sets or clears both children and keeps other roles', () => {
    expect(toggleVendorParent(['ccto'], true)).toEqual(['inspector', 'ciLocation', 'officer', 'ccto']);
    expect(toggleVendorParent(['inspector', 'officer', 'ccto'], false)).toEqual(['ccto']);
    expect(toggleVendorParent(['inspector'], true)).toEqual(['inspector', 'ciLocation', 'officer']);
  });

  it('toggleRole adds and removes one role in checklist order', () => {
    expect(toggleRole(['ccto'], 'inspector', true)).toEqual(['inspector', 'ccto']);
    expect(toggleRole(['inspector', 'ccto'], 'ccto', false)).toEqual(['inspector']);
  });
});

describe('labels', () => {
  it('hasRole and roleSummary', () => {
    expect(hasRole(['admin'], 'admin')).toBe(true);
    expect(hasRole(undefined, 'admin')).toBe(false);
    expect(roleSummary(['admin', 'officer'])).toBe('Officer · Admin');
  });
});

describe('Super Admin and Admin tiers (Amendment A, modules on)', () => {
  withAllModulesOn();

  it('labels Super Admin and collapses a Super Admin to one badge', () => {
    expect(ROLE_LABELS.superAdmin).toBe('Super Admin');
    expect(displayRoles([...ACCOUNT_ROLES])).toEqual(['superAdmin']);
    expect(displayRoles(['admin', 'ccto', 'officer'])).toEqual(['officer', 'ccto', 'admin']);
    expect(roleSummary([...ACCOUNT_ROLES])).toBe('Super Admin');
  });

  it('expandRoles: Super Admin → every role; otherwise the set in checklist order', () => {
    expect(expandRoles(['superAdmin'])).toEqual([...ACCOUNT_ROLES]);
    expect(expandRoles(['ccto', 'superAdmin'])).toEqual([...ACCOUNT_ROLES]);
    expect(expandRoles(['admin', 'streetSweeper'])).toEqual(['streetSweeper', 'admin']);
  });

  it('a Super Admin lands on /vendors; an Admin of street sweepers on /accounts', () => {
    expect(landingPath([...ACCOUNT_ROLES])).toBe('/vendors');
    expect(landingPath(['streetSweeper', 'admin'])).toBe('/accounts');
    expect(landingPath(['superAdmin'])).toBe('/home');
  });

  it('toggleVendorParent changes only the enabled children', () => {
    expect(toggleVendorParent([], true, ['inspector'])).toEqual(['inspector']);
    expect(toggleVendorParent(['inspector', 'officer'], false, ['inspector'])).toEqual(['officer']);
    expect(toggleVendorParent(['ccto'], true, [])).toEqual(['ccto']);
  });

  it('moduleRolesOf keeps only modules', () => {
    expect(moduleRolesOf([...ACCOUNT_ROLES])).toEqual(['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation']);
    expect(moduleRolesOf(['admin'])).toEqual([]);
  });
});

describe('accountRoleLabel (AM6, modules on)', () => {
  withAllModulesOn();

  it('shows the desk for an officer with a real desk', () => {
    expect(accountRoleLabel(['officer'], 'Test Desk')).toBe('Test Desk');
  });

  it('falls back to the roles when the officer has no desk', () => {
    expect(accountRoleLabel(['officer'], '—')).toBe('Officer');
    expect(accountRoleLabel(['officer'], '')).toBe('Officer');
    expect(accountRoleLabel(['officer'], undefined)).toBe('Officer');
  });

  it('labels a Super Admin "Super Admin" even with a desk', () => {
    expect(accountRoleLabel([...ACCOUNT_ROLES], 'Market Admin Desk')).toBe('Super Admin');
  });

  it('shows the roles for non-officers', () => {
    expect(accountRoleLabel(['streetSweeper'], 'Market Admin Desk')).toBe('Street Sweepers');
    expect(accountRoleLabel(['admin'], 'Market Admin Desk')).toBe('Admin');
    expect(accountRoleLabel(null, undefined)).toBe('');
  });

  it('an Admin who is also an officer shows the desk', () => {
    expect(accountRoleLabel(['officer', 'admin'], 'Market Admin Desk')).toBe('Market Admin Desk');
  });
});

describe('ciLocation role (ci-location-role AC14)', () => {
  it('is labelled, visible, and a Vendor Management child between Inspector and Officer', () => {
    expect(ROLE_LABELS.ciLocation).toBe('Credit Investigation Location');
    expect(isRoleVisible('ciLocation')).toBe(true);
    expect(VENDOR_ROLES).toEqual(['inspector', 'ciLocation', 'officer']);
    expect(roleTreeState(['ciLocation'])).toBe('mixed');
    expect(roleTreeState(['inspector', 'ciLocation', 'officer'])).toBe(true);
    expect(roleTreeState(['inspector', 'officer'])).toBe('mixed');
    expect(toggleVendorParent([], true)).toEqual(['inspector', 'ciLocation', 'officer']);
    expect(toggleVendorParent(['inspector', 'ciLocation', 'officer', 'admin'], false)).toEqual(['admin']);
    expect(expandRoles(['superAdmin'])).toContain('ciLocation');
    expect(moduleRolesOf(['ciLocation', 'admin'])).toEqual(['ciLocation']);
    expect(roleSummary(['ciLocation'])).toBe('Credit Investigation Location');
    expect(landingPath(['ciLocation'])).toBe('/home');
  });
});
