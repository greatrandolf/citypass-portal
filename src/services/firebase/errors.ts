/**
 * Maps Firebase SDK errors (Auth `auth/*`, Functions `functions/*`, Storage `storage/*`) to the
 * app's `AuthError` / `VendorError`. Raw Firebase messages are never shown to users.
 */
import { AuthError } from '@/services/auth';
import { VENDOR_ERROR_MESSAGES, VendorError } from '@/services/vendors';

/** The `code` of a FirebaseError-like value, or null. */
export function firebaseCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code;
  return null;
}

/** Callable error code without the `functions/` prefix (the SDK adds it; some paths omit it). */
export function functionsCode(error: unknown): string | null {
  const code = firebaseCode(error);
  return code ? code.replace(/^functions\//, '') : null;
}

export function isPermissionDenied(error: unknown): boolean {
  const code = functionsCode(error);
  return code === 'permission-denied' || code === 'unauthenticated';
}

const INVALID_CREDENTIAL_CODES = new Set([
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/user-disabled',
]);

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  const code = firebaseCode(error);
  if (code && INVALID_CREDENTIAL_CODES.has(code)) return new AuthError('invalid-credentials');
  if (code === 'auth/too-many-requests') return new AuthError('too-many-requests');
  if (code === 'auth/network-request-failed' || code === 'functions/unavailable') return new AuthError('network');
  return new AuthError('unknown');
}

/** Field messages from `HttpsError('invalid-argument', …, { fieldErrors })`. */
function fieldErrorsOf(error: unknown): Record<string, string> | undefined {
  if (!error || typeof error !== 'object' || !('details' in error)) return undefined;
  const details = error.details;
  if (!details || typeof details !== 'object' || !('fieldErrors' in details)) return undefined;
  const raw = details.fieldErrors;
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && v) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function toVendorError(error: unknown): VendorError {
  if (error instanceof VendorError) return error;
  // Storage rejects photos that break the rules (type, 2 MB size) as `storage/unauthorized`.
  if (firebaseCode(error)?.startsWith('storage/')) return new VendorError('photo');
  switch (functionsCode(error)) {
    case 'already-exists':
      return new VendorError('duplicate');
    case 'invalid-argument': {
      const fieldErrors = fieldErrorsOf(error);
      const detail = fieldErrors ? ` ${Object.values(fieldErrors).join('. ')}.` : '';
      return new VendorError('validation', `${VENDOR_ERROR_MESSAGES.validation}${detail}`, fieldErrors);
    }
    case 'resource-exhausted':
      return new VendorError('sequence-exhausted');
    case 'not-found':
      return new VendorError('not-found');
    case 'aborted':
      // issueVendor/importVendors ran out of contention retries on the ID counter.
      return new VendorError('busy');
    case 'failed-precondition':
      // The vendor guards (Amendment E) reject edits of a deactivated vendor this way.
      return new VendorError('deactivated');
    default:
      return new VendorError('unknown');
  }
}
