/**
 * Activation password policy. Same rules and messages as the backend's
 * `functions/src/lib/password-policy.ts`, duplicated on purpose (no cross-folder imports). Pure.
 */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const PASSWORD_MESSAGES = {
  length: `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters`,
  mix: 'Include at least one letter and one number',
  email: "Don't use your email address as your password",
  mismatch: "Passwords don't match",
} as const;

/** Hints shown under the password field. */
export const PASSWORD_HINT = `${PASSWORD_MIN}+ characters, with at least one letter and one number.`;

/** The first rule `password` breaks, or null. */
export function validatePassword(password: string, email: string): string | null {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return PASSWORD_MESSAGES.length;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return PASSWORD_MESSAGES.mix;
  const lower = password.toLowerCase();
  const mail = email.trim().toLowerCase();
  const local = mail.split('@')[0];
  if (lower === mail || (local.length > 0 && lower === local)) return PASSWORD_MESSAGES.email;
  return null;
}
