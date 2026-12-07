/** Callable-backed `AccountsService`. Errors are mapped to `AccountsError`; raw Firebase messages are never shown. */
import type { AccountField, AccountsService } from '@/services/accounts';
import { AccountsError, OUT_OF_SCOPE_MESSAGE } from '@/services/accounts';
import type { CallFn } from '@/services/firebase/callables';
import { functionsCode } from '@/services/firebase/errors';

function detailsOf(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== 'object' || !('details' in error)) return null;
  const d = error.details;
  return d && typeof d === 'object' ? (d as Record<string, unknown>) : null;
}

function fieldErrorsOf(error: unknown): Partial<Record<AccountField, string>> | undefined {
  const raw = detailsOf(error)?.fieldErrors;
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<AccountField, string>> = {};
  for (const key of ['name', 'email', 'roles', 'password'] as const) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'string' && value) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function toAccountsError(error: unknown): AccountsError {
  if (error instanceof AccountsError) return error;
  const code = functionsCode(error);
  switch (code) {
    case 'invalid-argument':
      return new AccountsError('invalid-input', undefined, fieldErrorsOf(error));
    case 'already-exists': {
      const fieldErrors = fieldErrorsOf(error) ?? { email: 'An account with this email already exists' };
      return new AccountsError('already-exists', undefined, fieldErrors);
    }
    case 'not-found':
      return new AccountsError('not-found');
    case 'failed-precondition':
      return detailsOf(error)?.reason === 'activation-invalid'
        ? new AccountsError('activation-invalid')
        : new AccountsError('not-allowed', error instanceof Error && error.message ? stripStatus(error.message) : undefined);
    case 'permission-denied':
      // Amendment A: an account outside the caller's scope (any scope rule; the server does not say which).
      if (detailsOf(error)?.reason === 'out-of-scope') return new AccountsError('not-allowed', OUT_OF_SCOPE_MESSAGE);
      return new AccountsError('not-allowed', 'Only administrators can manage user accounts.');
    case 'unauthenticated':
      return new AccountsError('not-allowed', 'Only administrators can manage user accounts.');
    case 'unavailable':
    case 'deadline-exceeded':
      return new AccountsError('network');
    default:
      return new AccountsError('unknown');
  }
}

/** The SDK appends the HTTP status to callable messages ("… [400]"). Server messages for these codes are app copy. */
function stripStatus(message: string): string {
  return message.replace(/ \[\d{3}\]$/, '');
}

export function createFirebaseAccountsService({ call }: { call: CallFn }): AccountsService {
  async function run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      throw toAccountsError(error);
    }
  }

  return {
    list: () => run(async () => (await call('listAccounts')).accounts),
    create: (input) => run(() => call('createAccount', input)),
    update: (uid, input) => run(() => call('updateAccount', { uid, ...input })),
    setActive: (uid, active) => run(() => call('setAccountActive', { uid, active })),
    regenerateActivation: (uid) => run(() => call('regenerateActivation', { uid })),
    checkActivation: (token) =>
      run(async () => {
        const { name, email, roles, expiresAt } = await call('checkActivation', { token });
        return { name, email, roles, expiresAt };
      }),
    redeemActivationWeb: (token, password) => run(() => call('redeemActivationWeb', { token, password })),
  };
}
