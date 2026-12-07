import { ACCOUNT_ROLES } from '@/services/auth';
import {
  accountRoleLabel,
  displayRoles,
  expandRoles,
  hasRole,
  moduleRolesOf,
  ROLE_LABELS,
  landingPath,
  roleSummary,
  roleTreeState,
  toggleRole,
  toggleVendorParent,
} from '@/utils/roles';

describe('landingPath (UA15)', () => {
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
    expect(roleTreeState(['officer', 'inspector'])).toBe(true);
  });

  it('toggling the parent sets or clears both children and keeps other roles', () => {
    expect(toggleVendorParent(['ccto'], true)).toEqual(['inspector', 'officer', 'ccto']);
    expect(toggleVendorParent(['inspector', 'officer', 'ccto'], false)).toEqual(['ccto']);
    expect(toggleVendorParent(['inspector'], true)).toEqual(['inspector', 'officer']);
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

describe('Super Admin and Admin tiers (Amendment A)', () => {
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
    expect(moduleRolesOf([...ACCOUNT_ROLES])).toEqual(['officer', 'inspector', 'streetSweeper', 'ccto']);
    expect(moduleRolesOf(['admin'])).toEqual([]);
  });
});

describe('accountRoleLabel (AM6)', () => {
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
