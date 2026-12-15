/** AC-6 (feature-plan D1): how an account activates, from its roles. */
import { ACCOUNT_ROLES, type AccountRole } from '@/services/auth';
import { activationModeFor, hasAppRole, VERIFIER_ROLES, type ActivationMode } from '@/utils/activation-mode';

const TABLE: [AccountRole[], ActivationMode][] = [
  [['streetSweeper'], 'verifier'],
  [['inspector'], 'verifier'],
  [['ciLocation'], 'verifier'],
  [['ciLocation', 'officer'], 'both'],
  [['inspector', 'ciLocation'], 'verifier'],
  [['ccto'], 'web'],
  [['officer'], 'web'],
  [['admin'], 'web'],
  [['admin', 'officer'], 'web'],
  [['inspector', 'streetSweeper'], 'verifier'],
  [['inspector', 'officer'], 'both'],
  [['inspector', 'admin'], 'both'],
  [['streetSweeper', 'admin'], 'both'],
  [['officer', 'inspector', 'admin'], 'both'],
  [[...ACCOUNT_ROLES], 'web'],
  // Not expanded (a manual edit): still a Super Admin, so still the web portal.
  [['superAdmin'], 'web'],
  [[], 'web'],
];

describe('activationModeFor', () => {
  it.each(TABLE)('%p → %s', (roles, mode) => {
    expect(activationModeFor(roles)).toBe(mode);
  });

  it('a Super Admin is web even though it holds inspector (AC-2)', () => {
    expect(ACCOUNT_ROLES).toContain('inspector');
    expect(activationModeFor([...ACCOUNT_ROLES])).toBe('web');
  });

  it('the Verifier roles are inspector, ciLocation and streetSweeper (the backend APP_ROLES)', () => {
    expect(VERIFIER_ROLES).toEqual(['inspector', 'ciLocation', 'streetSweeper']);
  });

  it('hasAppRole (ci-location-role AC20, matches the backend AC3)', () => {
    for (const roles of [['inspector'], ['ciLocation'], ['streetSweeper'], [...ACCOUNT_ROLES]] as AccountRole[][]) {
      expect(hasAppRole(roles)).toBe(true);
    }
    for (const roles of [['officer'], ['ccto'], ['admin'], ['officer', 'admin'], ['superAdmin'], []] as AccountRole[][]) {
      expect(hasAppRole(roles)).toBe(false);
    }
  });
});
