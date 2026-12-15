import { toAuthError, toVendorError, isPermissionDenied } from '@/services/firebase/errors';
import { AuthError } from '@/services/auth';

const fbError = (code: string, details?: unknown) => Object.assign(new Error(`raw ${code}`), { code, details });

describe('Firebase error mapping', () => {
  it.each([
    ['auth/invalid-credential', 'invalid-credentials'],
    ['auth/invalid-login-credentials', 'invalid-credentials'],
    ['auth/wrong-password', 'invalid-credentials'],
    ['auth/user-not-found', 'invalid-credentials'],
    ['auth/invalid-email', 'invalid-credentials'],
    ['auth/user-disabled', 'invalid-credentials'],
    ['auth/too-many-requests', 'too-many-requests'],
    ['auth/network-request-failed', 'network'],
    ['auth/operation-not-allowed', 'unknown'],
  ])('auth %s -> %s', (code, expected) => {
    const error = toAuthError(fbError(code));
    expect(error.code).toBe(expected);
    expect(error.message).not.toContain('raw');
  });

  it('passes AuthError through and maps non-Firebase errors to unknown', () => {
    const own = new AuthError('not-authorized');
    expect(toAuthError(own)).toBe(own);
    expect(toAuthError('boom').code).toBe('unknown');
  });

  it.each([
    ['functions/already-exists', 'duplicate'],
    ['functions/invalid-argument', 'validation'],
    ['functions/resource-exhausted', 'sequence-exhausted'],
    ['functions/not-found', 'not-found'],
    ['functions/failed-precondition', 'deactivated'],
    ['functions/aborted', 'busy'],
    ['aborted', 'busy'],
    ['functions/internal', 'unknown'],
    ['functions/permission-denied', 'unknown'],
    ['storage/unauthorized', 'photo'],
  ])('callable %s -> VendorError %s', (code, expected) => {
    expect(toVendorError(fbError(code)).code).toBe(expected);
  });

  it('maps functions/aborted to the busy message', () => {
    expect(toVendorError(fbError('functions/aborted')).message).toBe(
      'Many vendors are being registered right now. Please try again.',
    );
  });

  it('carries server fieldErrors on validation errors', () => {
    const error = toVendorError(
      fbError('functions/invalid-argument', { fieldErrors: { contactNumber: 'Enter a PH mobile number', bad: 3 } }),
    );
    expect(error.fieldErrors).toEqual({ contactNumber: 'Enter a PH mobile number' });
    expect(error.message).toBe('Some vendor details are invalid. Check the form and try again. Enter a PH mobile number.');
  });

  it('detects permission problems with or without the functions/ prefix', () => {
    expect(isPermissionDenied(fbError('functions/permission-denied'))).toBe(true);
    expect(isPermissionDenied(fbError('unauthenticated'))).toBe(true);
    expect(isPermissionDenied(fbError('functions/internal'))).toBe(false);
  });
});
