/**
 * Auth service contract. Screens and hooks use this through `@/services`. The implementation is
 * `auth.firebase.ts` (Firebase Authentication); Jest swaps in an in-memory fake from `jest/fakes/`.
 */

/**
 * Staff roles (custom claims, mirrored in `officers/{uid}.roles`). Five modules (`ciLocation` is
 * "Credit Investigation Location", the app's CI Location tab, appended in the backend order), plus two
 * account-administration tiers (Amendment A): `admin` (a scoped Admin, managing accounts inside its
 * own modules) and `superAdmin` (every module and every account). A Super Admin always holds every
 * role (the backend expands it), so routing needs no special case.
 */
export type ModuleRole = 'officer' | 'inspector' | 'streetSweeper' | 'ccto' | 'ciLocation';
export type TierRole = 'admin' | 'superAdmin';
export type AccountRole = ModuleRole | TierRole;

export const MODULE_ROLES: readonly ModuleRole[] = ['officer', 'inspector', 'streetSweeper', 'ccto', 'ciLocation'];
export const TIER_ROLES: readonly TierRole[] = ['admin', 'superAdmin'];
export const ACCOUNT_ROLES: readonly AccountRole[] = [...MODULE_ROLES, ...TIER_ROLES];

export type Officer = {
  /** Firebase Auth uid. */
  id: string;
  name: string;
  desk: string;
  /** Informational label for the desk's card printer. Not detected. */
  deskPrinter: string;
  /** The sign-in identifier; the email for Firebase accounts. */
  username: string;
  email: string;
};

export type Session = {
  officer: Officer;
  /** Effective roles from `getOfficerProfile` (at least one); drive routing and navigation. */
  roles: AccountRole[];
  /** ISO timestamp. */
  issuedAt: string;
  /** Always null for Firebase sessions: the SDK owns persistence and token refresh. */
  expiresAt: string | null;
};

export type AuthErrorCode = 'invalid-credentials' | 'too-many-requests' | 'not-authorized' | 'network' | 'unknown';

export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  'invalid-credentials': 'Incorrect email or password.',
  'too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'not-authorized': 'This account is not authorized for the CityPass portal.',
  network: 'Could not reach the server. Check your connection and try again.',
  unknown: 'Something went wrong while signing in. Please try again.',
};

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string = AUTH_ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export type SessionListener = (session: Session | null) => void;

export interface AuthService {
  /** Email (trimmed; case-insensitive) and password. Rejects with `AuthError`. */
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  /**
   * Resolves with the persisted session, or null when signed out. Rejects with
   * `AuthError('not-authorized')` (after signing out) when the account has no active staff role.
   */
  restoreSession(): Promise<Session | null>;
  /**
   * Notifies about session changes that did not come from this tab's `signIn`/`signOut` calls, e.g.
   * token expiry or a sign-out in another browser tab. Returns an unsubscribe function.
   */
  onSessionChange(listener: SessionListener): () => void;
}
