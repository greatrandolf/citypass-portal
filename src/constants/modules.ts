/**
 * The one switch for which accreditation modules the portal shows (data only).
 *
 * A module that is off is hidden everywhere in the portal: the sidebar / nav sheet, its routes (a
 * direct URL redirects to the user's landing page), the landing path, the User Accounts role
 * checklist, and role badges and labels. Nothing is deleted: the screens, routes and services stay,
 * and the roles stay on accounts (saving an account keeps a hidden role it already has). The
 * backend and the CityPass Verifier are not affected.
 *
 * To turn a module back on, set it to `true` here. The helpers in `@/utils/roles` read this object
 * when they are called, so tests can `jest.mock('@/constants/modules', …)` to switch modules on.
 */
import type { ModuleRole } from '@/services/auth';

// Annotated as `Record<…, boolean>` so TypeScript and lint do not narrow the values to literals.
export const MODULE_ENABLED: Readonly<Record<ModuleRole, boolean>> = {
  officer: true,
  inspector: true,
  streetSweeper: false,
  ccto: false,
  ciLocation: true,
};
