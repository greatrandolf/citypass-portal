/** Accounts callables: request shapes and error mapping (no network). */
import { AccountsError } from '@/services/accounts';
import { createFirebaseAccountsService, toAccountsError } from '@/services/accounts.firebase';
import type { CallFn } from '@/services/firebase/callables';

const fnError = (code: string, details?: object, message = 'x [400]') => Object.assign(new Error(message), { code: `functions/${code}`, details });

describe('toAccountsError: scope denials (UA53, Amendment A)', () => {
  it('out-of-scope permission-denied → "You can\'t manage this account."; other permission-denied keeps its message', () => {
    expect(toAccountsError(fnError('permission-denied', { reason: 'out-of-scope' }, "You can't manage this account. [403]"))).toMatchObject({
      code: 'not-allowed',
      message: "You can't manage this account.",
    });
    expect(toAccountsError(fnError('permission-denied'))).toMatchObject({
      code: 'not-allowed',
      message: 'Only administrators can manage user accounts.',
    });
    expect(toAccountsError(fnError('permission-denied', { reason: 'wrong-pin' })).message).toBe('Only administrators can manage user accounts.');
  });
});

describe('toAccountsError', () => {
  it('maps callable errors to app codes and field errors', () => {
    expect(toAccountsError(fnError('invalid-argument', { fieldErrors: { email: 'Enter a valid email address', other: 'x' } }))).toMatchObject({
      code: 'invalid-input',
      fieldErrors: { email: 'Enter a valid email address' },
    });
    expect(toAccountsError(fnError('already-exists'))).toMatchObject({
      code: 'already-exists',
      fieldErrors: { email: 'An account with this email already exists' },
    });
    expect(toAccountsError(fnError('failed-precondition', { reason: 'activation-invalid' })).code).toBe('activation-invalid');
    expect(toAccountsError(fnError('failed-precondition', undefined, "You can't deactivate your own account. [400]"))).toMatchObject({
      code: 'not-allowed',
      message: "You can't deactivate your own account.",
    });
    expect(toAccountsError(fnError('permission-denied')).code).toBe('not-allowed');
    expect(toAccountsError(fnError('not-found')).code).toBe('not-found');
    expect(toAccountsError(fnError('unavailable')).code).toBe('network');
    expect(toAccountsError(new Error('boom')).code).toBe('unknown');
    const same = new AccountsError('network');
    expect(toAccountsError(same)).toBe(same);
  });
});

describe('createFirebaseAccountsService', () => {
  it('sends the documented request shapes', async () => {
    const call = jest.fn(async (name: string) => {
      if (name === 'listAccounts') return { accounts: [] };
      if (name === 'checkActivation') return { name: 'N', email: 'e@example.test', emailMasked: 'e***', roles: ['ccto'], expiresAt: 'z' };
      return {};
    });
    const service = createFirebaseAccountsService({ call: call as unknown as CallFn });
    await expect(service.list()).resolves.toEqual([]);
    await service.create({ name: 'QA', email: 'qa@example.test', roles: ['ccto'] });
    await service.update('u1', { roles: ['officer'] });
    await service.setActive('u1', false);
    await service.regenerateActivation('u1');
    await expect(service.checkActivation('t')).resolves.toEqual({ name: 'N', email: 'e@example.test', roles: ['ccto'], expiresAt: 'z' });
    await service.redeemActivationWeb('t', 'pw');
    expect(call.mock.calls).toEqual([
      ['listAccounts'],
      ['createAccount', { name: 'QA', email: 'qa@example.test', roles: ['ccto'] }],
      ['updateAccount', { uid: 'u1', roles: ['officer'] }],
      ['setAccountActive', { uid: 'u1', active: false }],
      ['regenerateActivation', { uid: 'u1' }],
      ['checkActivation', { token: 't' }],
      ['redeemActivationWeb', { token: 't', password: 'pw' }],
    ]);
  });

  it('rejects with AccountsError', async () => {
    const call = jest.fn(async () => {
      throw fnError('failed-precondition', { reason: 'activation-invalid' });
    });
    const service = createFirebaseAccountsService({ call: call as unknown as CallFn });
    await expect(service.checkActivation('t')).rejects.toMatchObject({ code: 'activation-invalid' });
  });
});
