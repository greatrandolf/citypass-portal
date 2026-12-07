/** TEST-ONLY in-memory AccountsService and clipboard (replace the callables / expo-clipboard in Jest). */
import {
  AccountsError,
  OUT_OF_SCOPE_MESSAGE,
  type Account,
  type AccountsService,
  type AccountWithActivation,
} from '@/services/accounts';
import type { AccountRole } from '@/services/auth';
import type { ClipboardService } from '@/services/clipboard';
import { canGrant, canManage, scopeOf, type AccountScope } from '@/utils/account-scope';
import { expandRoles } from '@/utils/roles';

import { TEST_ACCOUNTS } from './data';

/** Fixed "now" for activations: tokens expire 24 h later. */
const DAY_MS = 86_400_000;

export type FakeAccountsService = AccountsService & {
  /** The next call rejects with `error`. */
  __failNext(error: Error): void;
  /** Restores the seeded accounts and forgets tokens. */
  __reset(): void;
  /** Issues a live activation token for `uid` directly (as an admin would have). */
  __issueToken(uid: string): string;
  /** Called after a successful web activation (wired to the fake auth service). */
  __onPasswordSet?: (account: Account, password: string) => void;
  /**
   * The signed-in fake session's roles (wired to the fake auth service). The fake enforces the
   * server's scope rules for it (Amendment A); with no session (tests that call the fake directly)
   * nothing is filtered.
   */
  __sessionRoles?: () => readonly AccountRole[] | null;
};

/** A 43-char base64url token, like the backend's (deterministic per test run). */
export function fakeActivationToken(n: number): string {
  return `fakeToken${n}`.padEnd(43, 'x');
}

export function createFakeAccountsService(): FakeAccountsService {
  let accounts: Account[] = [];
  let tokens = new Map<string, { uid: string; used: boolean; expiresAt: string }>();
  let pendingFailure: Error | null = null;
  let seq = 0;

  function reset() {
    accounts = TEST_ACCOUNTS.map((a) => ({ ...a, roles: [...a.roles] }));
    tokens = new Map();
    pendingFailure = null;
    seq = 0;
  }
  reset();

  function takeFailure() {
    const failure = pendingFailure;
    pendingFailure = null;
    if (failure) throw failure;
  }

  /** null = no session: no scope enforcement. Throws like the server for a non-manager. */
  function callerScope(): AccountScope | null {
    const roles = service.__sessionRoles?.() ?? null;
    if (!roles) return null;
    const scope = scopeOf(roles);
    if (!scope) throw new AccountsError('not-allowed', 'Only administrators can manage user accounts.');
    return scope;
  }
  const outOfScope = () => new AccountsError('not-allowed', OUT_OF_SCOPE_MESSAGE);
  function assertManage(account: Account) {
    const scope = callerScope();
    if (scope && !canManage(scope, account.roles)) throw outOfScope();
    return scope;
  }

  const sorted = () => [...accounts].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const find = (uid: string) => {
    const a = accounts.find((x) => x.uid === uid);
    if (!a) throw new AccountsError('not-found');
    return a;
  };
  const replace = (next: Account) => {
    accounts = accounts.map((a) => (a.uid === next.uid ? next : a));
    return { ...next };
  };

  function issue(uid: string): { token: string; expiresAt: string } {
    for (const t of tokens.values()) if (t.uid === uid) t.used = true;
    const token = fakeActivationToken(++seq);
    const expiresAt = new Date(Date.now() + DAY_MS).toISOString();
    tokens.set(token, { uid, used: false, expiresAt });
    return { token, expiresAt };
  }

  const service: FakeAccountsService = {
    __failNext(error) {
      pendingFailure = error;
    },
    __reset: reset,
    __issueToken: (uid) => issue(uid).token,

    async list() {
      takeFailure();
      const scope = callerScope();
      return sorted()
        .filter((a) => !scope || canManage(scope, a.roles))
        .map((a) => ({ ...a }));
    },

    async create(input): Promise<AccountWithActivation> {
      takeFailure();
      const scope = callerScope();
      const roles = expandRoles(input.roles);
      // Checked first, as on the server: nothing is created on denial.
      if (scope && !canGrant(scope, roles)) throw outOfScope();
      const email = input.email.trim().toLowerCase();
      if (accounts.some((a) => a.email === email)) {
        throw new AccountsError('already-exists', undefined, { email: 'An account with this email already exists' });
      }
      const uid = `created-${++seq}`;
      const activation = issue(uid);
      const account: Account = {
        uid,
        name: input.name.trim(),
        email,
        roles,
        status: 'pending',
        active: true,
        createdAt: new Date().toISOString(),
        activatedAt: null,
        activationExpiresAt: activation.expiresAt,
        enrolledDevice: null,
        createdVia: 'admin',
      };
      accounts.push(account);
      return { account: { ...account }, activation };
    },

    async update(uid, input) {
      takeFailure();
      const current = find(uid);
      const scope = assertManage(current);
      // Amendment A: roles is the full set (omitting admin removes it).
      const roles: AccountRole[] = input.roles ? expandRoles(input.roles) : current.roles;
      if (scope && input.roles && !canGrant(scope, roles)) throw outOfScope();
      return replace({ ...current, name: input.name ?? current.name, roles });
    },

    async setActive(uid, active) {
      takeFailure();
      const current = find(uid);
      assertManage(current);
      if (!active) for (const t of tokens.values()) if (t.uid === uid) t.used = true;
      return replace({
        ...current,
        active,
        status: active ? (current.activatedAt ? 'active' : 'activation-expired') : 'deactivated',
        activationExpiresAt: active ? current.activationExpiresAt : null,
        enrolledDevice: active ? current.enrolledDevice : null,
      });
    },

    async regenerateActivation(uid) {
      takeFailure();
      const current = find(uid);
      assertManage(current);
      if (!current.active) throw new AccountsError('not-allowed', 'Reactivate this account before issuing a new activation.');
      const activation = issue(uid);
      const account = replace({
        ...current,
        activationExpiresAt: activation.expiresAt,
        status: current.activatedAt ? 'active' : 'pending',
      });
      return { account, activation };
    },

    async checkActivation(token) {
      takeFailure();
      const t = tokens.get(token);
      const account = t && !t.used ? accounts.find((a) => a.uid === t.uid && a.active) : undefined;
      if (!t || !account) throw new AccountsError('activation-invalid');
      return { name: account.name, email: account.email, roles: [...account.roles], expiresAt: t.expiresAt };
    },

    async redeemActivationWeb(token, password) {
      takeFailure();
      const t = tokens.get(token);
      const account = t && !t.used ? accounts.find((a) => a.uid === t.uid && a.active) : undefined;
      if (!t || !account) throw new AccountsError('activation-invalid');
      t.used = true;
      replace({ ...account, status: 'active', activatedAt: account.activatedAt ?? new Date().toISOString(), activationExpiresAt: null });
      service.__onPasswordSet?.(account, password);
      return { email: account.email, roles: [...account.roles] };
    },
  };
  return service;
}

export type FakeClipboard = ClipboardService & { copied: string[]; __reset(): void };

export function createFakeClipboard(): FakeClipboard {
  const copied: string[] = [];
  return {
    copied,
    __reset() {
      copied.length = 0;
    },
    copy: jest.fn(async (text: string) => {
      copied.push(text);
      return true;
    }),
  };
}
