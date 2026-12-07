/** TEST-ONLY in-memory AuthService (replaces Firebase Auth in Jest). */
import { AuthError, type AuthService, type Session, type SessionListener } from '@/services/auth';

import { TEST_OFFICER_PASSWORD, TEST_STAFF, type FakeStaff } from './data';

export type FakeAuthService = AuthService & {
  /** Next signIn/signOut/restore call rejects with `error`. */
  __failNext(error: Error): void;
  /** Simulates an external session change (e.g. sign-out in another tab). */
  __emitSessionChange(session: Session | null): void;
  /** Forgets the persisted session and any accounts added by tests. */
  __reset(): void;
  /** The session a reload would restore (null when signed out). */
  __persisted(): Session | null;
  /** Persists a session for `staff` directly (as if signed in earlier). */
  __signInAs(staff: FakeStaff): Session;
  /** Adds (or replaces) a sign-in for `email` with `password` (e.g. after a web activation). */
  __register(email: string, password: string, staff: FakeStaff): void;
};

type Credential = { password: string; staff: FakeStaff };

function seed(): Map<string, Credential> {
  return new Map(Object.values(TEST_STAFF).map((s) => [s.officer.email, { password: TEST_OFFICER_PASSWORD, staff: s }]));
}

export function createFakeAuthService(): FakeAuthService {
  let persisted: Session | null = null;
  let pendingFailure: Error | null = null;
  let credentials = seed();
  const listeners = new Set<SessionListener>();

  function takeFailure() {
    const failure = pendingFailure;
    pendingFailure = null;
    if (failure) throw failure;
  }

  const sessionFor = (staff: FakeStaff): Session => ({
    officer: { ...staff.officer },
    roles: [...staff.roles],
    issuedAt: new Date().toISOString(),
    expiresAt: null,
  });

  return {
    __failNext(error) {
      pendingFailure = error;
    },
    __emitSessionChange(session) {
      persisted = session;
      for (const listener of [...listeners]) listener(session);
    },
    __reset() {
      persisted = null;
      pendingFailure = null;
      credentials = seed();
    },
    __persisted: () => persisted,
    __signInAs(staff) {
      persisted = sessionFor(staff);
      return persisted;
    },
    __register(email, password, staff) {
      credentials.set(email.toLowerCase(), { password, staff });
    },

    onSessionChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    async signIn(email, password) {
      takeFailure();
      const credential = credentials.get(email.trim().toLowerCase());
      if (!credential || credential.password !== password) throw new AuthError('invalid-credentials');
      persisted = sessionFor(credential.staff);
      return persisted;
    },

    async signOut() {
      takeFailure();
      persisted = null;
    },

    async restoreSession() {
      takeFailure();
      return persisted;
    },
  };
}
