/**
 * User Accounts service contract (admins) plus the public web activation calls. The
 * implementation is `accounts.firebase.ts` (callables); Jest swaps in an in-memory fake.
 */
import type { AccountRole } from '@/services/auth';
import type { AccountDto, AccountStatusDto, GrantableRole } from '@/services/firebase/dto';

export type { GrantableRole } from '@/services/firebase/dto';

export type AccountStatus = AccountStatusDto;
export type Account = AccountDto;

export type Activation = { token: string; /** ISO timestamp. */ expiresAt: string };

export type AccountWithActivation = { account: Account; activation: Activation };

/** `roles` is the account's full role set (all six when Super Admin is ticked). */
export type NewAccountInput = { name: string; email: string; roles: GrantableRole[] };
export type AccountUpdateInput = { name?: string; roles?: GrantableRole[] };

/** What the activation page shows before the user sets a password. */
export type ActivationPreview = { name: string; email: string; roles: AccountRole[]; expiresAt: string };

export type AccountsErrorCode =
  | 'invalid-input'
  | 'already-exists'
  | 'not-found'
  | 'not-allowed'
  | 'activation-invalid'
  | 'network'
  | 'unknown';

/** A scope denial from the server (`permission-denied`, `reason: 'out-of-scope'`). */
export const OUT_OF_SCOPE_MESSAGE = "You can't manage this account.";

export const ACTIVATION_INVALID_MESSAGE =
  'This activation link has expired or was already used. Ask your administrator for a new one.';

export const ACCOUNTS_ERROR_MESSAGES: Record<AccountsErrorCode, string> = {
  'invalid-input': 'Some details are invalid. Check the highlighted fields.',
  'already-exists': 'An account with this email already exists',
  'not-found': 'This account no longer exists. Refresh the list.',
  'not-allowed': "You can't do that with this account.",
  'activation-invalid': ACTIVATION_INVALID_MESSAGE,
  network: 'Could not reach the server. Check your connection and try again.',
  unknown: 'Something went wrong. Please try again.',
};

export type AccountField = 'name' | 'email' | 'roles' | 'password';

export class AccountsError extends Error {
  readonly code: AccountsErrorCode;
  readonly fieldErrors?: Partial<Record<AccountField, string>>;

  constructor(code: AccountsErrorCode, message: string = ACCOUNTS_ERROR_MESSAGES[code], fieldErrors?: Partial<Record<AccountField, string>>) {
    super(message);
    this.name = 'AccountsError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface AccountsService {
  list(): Promise<Account[]>;
  create(input: NewAccountInput): Promise<AccountWithActivation>;
  update(uid: string, input: AccountUpdateInput): Promise<Account>;
  setActive(uid: string, active: boolean): Promise<Account>;
  regenerateActivation(uid: string): Promise<AccountWithActivation>;
  /** No sign-in needed. Rejects with `AccountsError('activation-invalid')` for unusable tokens. */
  checkActivation(token: string): Promise<ActivationPreview>;
  /** Sets the password; resolves with the email to sign in with. */
  redeemActivationWeb(token: string, password: string): Promise<{ email: string; roles: AccountRole[] }>;
}
