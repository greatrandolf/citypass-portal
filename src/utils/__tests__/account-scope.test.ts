/** The portal's display-only mirror of the backend scope rules (UA35 table, Amendment A). */
import { ACCOUNT_ROLES, type AccountRole } from '@/services/auth';
import { canGrant, canManage, grantableRoles, scopeOf, visibleGrantableRoles, type AccountScope } from '@/utils/account-scope';

import { withAllModulesOn } from '../../../jest/module-switch';

const SUPER: AccountScope = { tier: 'super' };
const VENDOR: AccountScope = { tier: 'admin', modules: ['officer', 'inspector'] };
const SWEEPER: AccountScope = { tier: 'admin', modules: ['streetSweeper'] };

const TABLE: [AccountRole[], boolean, boolean, boolean][] = [
  [['inspector'], true, true, false],
  [['officer', 'inspector'], true, true, false],
  [['streetSweeper'], true, false, true],
  [['ccto'], true, false, false],
  // ci-location-role AC15: an inspector + officer Admin cannot manage or grant CI accounts.
  [['ciLocation'], true, false, false],
  [['inspector', 'ciLocation'], true, false, false],
  [['inspector', 'streetSweeper'], true, false, false],
  [['admin', 'inspector'], true, false, false],
  [[...ACCOUNT_ROLES], true, false, false],
  [[], true, false, false],
];

describe('account scope (portal mirror)', () => {
  it.each(TABLE)('%p', (roles, sup, vendor, sweeper) => {
    expect([canManage(SUPER, roles), canManage(VENDOR, roles), canManage(SWEEPER, roles)]).toEqual([sup, vendor, sweeper]);
    expect([canGrant(SUPER, roles), canGrant(VENDOR, roles), canGrant(SWEEPER, roles)]).toEqual([sup, vendor, sweeper]);
  });

  it('scopeOf: null for modules only and for a bare superAdmin; super only when expanded', () => {
    expect(scopeOf(['officer', 'inspector'])).toBeNull();
    expect(scopeOf(['superAdmin'])).toBeNull();
    expect(scopeOf(null)).toBeNull();
    expect(scopeOf([...ACCOUNT_ROLES])).toEqual({ tier: 'super' });
    expect(scopeOf(['officer', 'inspector', 'admin'])).toEqual({ tier: 'admin', modules: ['officer', 'inspector'] });
    expect(scopeOf(['admin'])).toEqual({ tier: 'admin', modules: [] });
  });

  it('grantableRoles: everything for a Super Admin, own modules for an Admin, nothing otherwise', () => {
    expect(grantableRoles(SUPER)).toEqual([...ACCOUNT_ROLES]);
    expect(grantableRoles(SWEEPER)).toEqual(['streetSweeper']);
    expect(grantableRoles({ tier: 'admin', modules: [] })).toEqual([]);
    expect(grantableRoles(null)).toEqual([]);
  });
});

describe('visibleGrantableRoles (hidden modules)', () => {
  it('leaves hidden modules out by default (D8)', () => {
    expect(visibleGrantableRoles(SUPER)).toEqual(['officer', 'inspector', 'ciLocation', 'admin', 'superAdmin']);
    expect(visibleGrantableRoles(VENDOR)).toEqual(['officer', 'inspector']);
    expect(visibleGrantableRoles(SWEEPER)).toEqual([]);
    expect(visibleGrantableRoles({ tier: 'admin', modules: ['streetSweeper', 'inspector'] })).toEqual(['inspector']);
    expect(visibleGrantableRoles(null)).toEqual([]);
  });

  it('the scope rules themselves do not change (D5)', () => {
    expect(scopeOf(['streetSweeper', 'admin'])).toEqual({ tier: 'admin', modules: ['streetSweeper'] });
    expect(grantableRoles(SWEEPER)).toEqual(['streetSweeper']);
    expect(canManage(SWEEPER, ['streetSweeper'])).toBe(true);
  });

  describe('with every module on', () => {
    withAllModulesOn();

    it('equals grantableRoles', () => {
      expect(visibleGrantableRoles(SUPER)).toEqual(grantableRoles(SUPER));
      expect(visibleGrantableRoles(SWEEPER)).toEqual(['streetSweeper']);
    });
  });
});

describe('ciLocation scope (ci-location-role AC15)', () => {
  it('an Admin with ciLocation in its modules manages and grants CI accounts', () => {
    const ci = scopeOf(['admin', 'inspector', 'ciLocation']) as AccountScope;
    expect(ci).toEqual({ tier: 'admin', modules: ['inspector', 'ciLocation'] });
    for (const roles of [['ciLocation'], ['inspector', 'ciLocation']] as AccountRole[][]) {
      expect(canManage(ci, roles)).toBe(true);
      expect(canGrant(ci, roles)).toBe(true);
    }
    const vendor = scopeOf(['admin', 'inspector', 'officer']) as AccountScope;
    expect(canGrant(vendor, ['ciLocation'])).toBe(false);
    expect(canManage(vendor, ['inspector', 'ciLocation'])).toBe(false);
  });
});
