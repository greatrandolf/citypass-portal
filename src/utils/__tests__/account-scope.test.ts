/** The portal's display-only mirror of the backend scope rules (UA35 table, Amendment A). */
import { ACCOUNT_ROLES, type AccountRole } from '@/services/auth';
import { canGrant, canManage, grantableRoles, scopeOf, type AccountScope } from '@/utils/account-scope';

const SUPER: AccountScope = { tier: 'super' };
const VENDOR: AccountScope = { tier: 'admin', modules: ['officer', 'inspector'] };
const SWEEPER: AccountScope = { tier: 'admin', modules: ['streetSweeper'] };

const TABLE: [AccountRole[], boolean, boolean, boolean][] = [
  [['inspector'], true, true, false],
  [['officer', 'inspector'], true, true, false],
  [['streetSweeper'], true, false, true],
  [['ccto'], true, false, false],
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
