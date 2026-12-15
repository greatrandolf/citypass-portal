/** AC-53, AC-54 (Amendment A3): one workflows group at a time. */
import { ACCOUNT_ROLES, type AccountRole } from '@/services/auth';

import { isReportsPath, isVendorPath, workflowGroupFor } from '../workflow-group';

// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

const SUPER: AccountRole[] = [...ACCOUNT_ROLES];

describe('workflowGroupFor', () => {
  it('shows the current module group for a user with both roles (AC-53)', () => {
    expect(workflowGroupFor('/street-sweepers', SUPER)).toBe('sweepers');
    expect(workflowGroupFor('/vendors', SUPER)).toBe('vendors');
    expect(workflowGroupFor('/vendors/CEB-VND-2026-0001', SUPER)).toBe('vendors');
  });

  it.each(['/accounts', '/settings', '/home'])('outside a module (%s) uses the landing module (AC-54)', (path) => {
    expect(workflowGroupFor(path, SUPER)).toBe('vendors');
    expect(workflowGroupFor(path, ['officer'])).toBe('vendors');
    expect(workflowGroupFor(path, ['streetSweeper', 'officer'])).toBe('vendors');
    expect(workflowGroupFor(path, ['streetSweeper'])).toBe('sweepers');
    expect(workflowGroupFor(path, ['streetSweeper', 'admin'])).toBe('sweepers');
    expect(workflowGroupFor(path, ['admin'])).toBeNull();
    expect(workflowGroupFor(path, ['ccto'])).toBeNull();
    expect(workflowGroupFor(path, null)).toBeNull();
  });

  it('never shows a group for a role the user lacks (AC-54)', () => {
    for (const path of ['/vendors', '/street-sweepers', '/accounts', '/settings', '/home']) {
      expect(workflowGroupFor(path, ['streetSweeper'])).not.toBe('vendors');
      expect(workflowGroupFor(path, ['officer'])).not.toBe('sweepers');
      expect(workflowGroupFor(path, ['inspector'])).toBeNull();
    }
  });
});

describe('Inspection Reports paths (inspector-reports-log AC9, AC12)', () => {
  it('are vendor paths in the Vendor Workflows group', () => {
    for (const path of ['/vendors/reports', '/vendors/reports/abc123']) {
      expect(isReportsPath(path)).toBe(true);
      expect(isVendorPath(path)).toBe(true);
      expect(workflowGroupFor(path, ['officer'])).toBe('vendors');
    }
  });

  it('do not include vendor passes or look-alike paths', () => {
    for (const path of ['/vendors', '/vendors/CEB-VND-2026-0001', '/vendors/reportsX', '/reports']) {
      expect(isReportsPath(path)).toBe(false);
    }
  });
});
