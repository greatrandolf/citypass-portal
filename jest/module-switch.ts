/**
 * TEST-ONLY: turn every accreditation module on for the tests of one `describe` block (the
 * Street Sweepers and CCTO modules are off by default in `@/constants/modules`). The helpers read
 * the switch when they are called, so flipping it in `beforeEach` is enough; `afterEach` restores
 * the defaults. A whole suite that needs the modules on uses `jest.mock('@/constants/modules', …)`.
 */
import { MODULE_ENABLED } from '@/constants/modules';
import type { ModuleRole } from '@/services/auth';

const DEFAULTS: Record<ModuleRole, boolean> = { ...MODULE_ENABLED };

/** Call inside a `describe`. */
export function withAllModulesOn(): void {
  // The switch is read-only for the app; only tests write to it.
  const writable = MODULE_ENABLED as Record<ModuleRole, boolean>;
  beforeEach(() => {
    for (const role of Object.keys(writable) as ModuleRole[]) writable[role] = true;
  });
  afterEach(() => {
    Object.assign(writable, DEFAULTS);
  });
}
