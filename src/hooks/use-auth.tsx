import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useQueryClient } from '@packages/tanstack/query';

import { AuthError, authService, type Session } from '@/services';

export type AuthStatus = 'restoring' | 'signed-out' | 'signed-in';

export type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
  /**
   * Why the user was signed out without asking (e.g. "This account is not authorized for the
   * CityPass portal."). Shown on the login screen; cleared by the next sign-in attempt.
   */
  notice: string | null;
  /** Resolves with the new session; rejects with `AuthError`. */
  signIn: (email: string, password: string) => Promise<Session>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type State = { status: AuthStatus; session: Session | null; notice: string | null };

const SIGNED_OUT: State = { status: 'signed-out', session: null, notice: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  // Server render and first client render both start in "restoring" so hydration matches.
  const [state, setState] = useState<State>({ status: 'restoring', session: null, notice: null });
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    authService.restoreSession().then(
      (session) => {
        if (active) setState(session ? { status: 'signed-in', session, notice: null } : SIGNED_OUT);
      },
      (error: unknown) => {
        // Only an authorization problem is worth explaining; anything else just shows the login form.
        const notice = error instanceof AuthError && error.code === 'not-authorized' ? error.message : null;
        if (active) setState({ ...SIGNED_OUT, notice });
      },
    );
    // Token expiry, or sign-in/out in another browser tab.
    const unsubscribe = authService.onSessionChange((session) => {
      if (active) setState(session ? { status: 'signed-in', session, notice: null } : SIGNED_OUT);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Drop cached vendor data on sign-out so the next officer never sees the previous one's cache.
  const signedOut = state.status === 'signed-out';
  useEffect(() => {
    if (signedOut) queryClient.clear();
  }, [signedOut, queryClient]);

  const signIn = useCallback(async (email: string, password: string) => {
    setState((s) => (s.notice ? { ...s, notice: null } : s));
    const session = await authService.signIn(email, password);
    setState({ status: 'signed-in', session, notice: null });
    return session;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authService.signOut();
    } finally {
      // Leave the portal even if sign-out failed; restore will drop a bad session later.
      setState(SIGNED_OUT);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => ({ ...state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
