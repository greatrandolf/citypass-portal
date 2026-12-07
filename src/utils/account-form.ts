/** User Accounts form validation (same rules and messages as the backend's `accounts/input.ts`). Pure. */
import type { AccountRole } from '@/services/auth';

import { moduleRolesOf } from './roles';

export const ACCOUNT_FORM_MESSAGES = {
  nameRequired: 'Enter the full name',
  nameLength: 'Name must be 2 to 80 characters',
  emailRequired: 'Enter the email address',
  emailFormat: 'Enter a valid email address',
  rolesRequired: 'Select at least one role',
  adminNeedsModule: 'Select at least one module for this admin',
} as const;

export type AccountFormValues = { name: string; email: string; roles: readonly AccountRole[] };
export type AccountFormErrors = Partial<Record<'name' | 'email' | 'roles', string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function validateAccountForm(values: AccountFormValues): AccountFormErrors {
  const m = ACCOUNT_FORM_MESSAGES;
  const errors: AccountFormErrors = {};
  const name = cleanName(values.name);
  if (!name) errors.name = m.nameRequired;
  else if (name.length < 2 || name.length > 80) errors.name = m.nameLength;
  const email = values.email.trim();
  if (!email) errors.email = m.emailRequired;
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = m.emailFormat;
  if (values.roles.length === 0) errors.roles = m.rolesRequired;
  // A scoped Admin with no module would manage nothing (a Super Admin holds every module).
  else if (values.roles.includes('admin') && !values.roles.includes('superAdmin') && moduleRolesOf(values.roles).length === 0) {
    errors.roles = m.adminNeedsModule;
  }
  return errors;
}
