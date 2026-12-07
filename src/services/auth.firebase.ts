/**
 * Firebase Authentication (email/password) implementation of `AuthService`. Only
 * `services/index.ts` wires it up. Firebase owns persistence and token refresh; the app stores no
 * token. A signed-in user must also have an active staff role (a role claim + an active
 * `officers/{uid}` doc, checked by the `getOfficerProfile` callable); anyone else is signed out
 * again. The session carries the roles, which drive routing (officers → Vendor Management, admins →
 * User Accounts, everyone else → the "No modules available yet" home).
 */
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';

import { ACCOUNT_ROLES, AuthError, type AccountRole, type AuthService, type Session, type SessionListener } from '@/services/auth';
import type { OfficerProfileDto } from '@/services/firebase/dto';
import { isPermissionDenied, toAuthError } from '@/services/firebase/errors';
import { toOfficer } from '@/services/officer-profile';

export type FirebaseAuthDeps = {
  getAuth: () => Auth;
  /** Calls `getOfficerProfile` as the current user. */
  loadProfile: () => Promise<OfficerProfileDto>;
  now?: () => Date;
};

/** Known roles from the profile, in a stable order. A profile without `roles` (older backend) meant an officer. */
export function profileRoles(profile: OfficerProfileDto): AccountRole[] {
  if (!Array.isArray(profile.roles)) return ['officer'];
  return ACCOUNT_ROLES.filter((r) => profile.roles?.includes(r));
}

/** Resolves with the first auth-state emission (the restored user or null). */
function firstAuthState(auth: Auth): Promise<User | null> {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribe();
        resolve(user);
      },
      (error) => {
        unsubscribe();
        reject(error);
      },
    );
  });
}

export function createFirebaseAuthService({ getAuth, loadProfile, now = () => new Date() }: FirebaseAuthDeps): AuthService {
  let current: Session | null = null;
  /** Auth-state events are ignored until the session has been restored or signed in once. */
  let ready = false;
  /** signIn/signOut in progress: their own auth-state events are not external changes. */
  let busy = 0;

  async function quietSignOut(auth: Auth) {
    await firebaseSignOut(auth).catch(() => undefined);
  }

  async function profileFor(user: User): Promise<OfficerProfileDto> {
    try {
      return await loadProfile();
    } catch (error) {
      if (!isPermissionDenied(error)) throw error;
      // The officer claim may have been granted after this ID token was minted: refresh once.
      await user.getIdToken(true);
      return loadProfile();
    }
  }

  /** Builds the session, or signs out and throws `AuthError` (`not-authorized` without a staff role). */
  async function buildSession(auth: Auth, user: User): Promise<Session> {
    let profile: OfficerProfileDto;
    try {
      profile = await profileFor(user);
    } catch (error) {
      if (isPermissionDenied(error)) {
        await quietSignOut(auth);
        throw new AuthError('not-authorized');
      }
      throw toAuthError(error);
    }
    const roles = profileRoles(profile);
    if (profile.active !== true || roles.length === 0) {
      await quietSignOut(auth);
      throw new AuthError('not-authorized');
    }
    return { officer: toOfficer(user, profile), roles, issuedAt: now().toISOString(), expiresAt: null };
  }

  return {
    async signIn(email, password) {
      const auth = getAuth();
      busy++;
      try {
        let user: User;
        try {
          user = (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
        } catch (error) {
          throw toAuthError(error);
        }
        try {
          current = await buildSession(auth, user);
        } catch (error) {
          // Never leave a Firebase user signed in without a portal session.
          await quietSignOut(auth);
          current = null;
          throw error;
        }
        ready = true;
        return current;
      } finally {
        busy--;
      }
    },

    async signOut() {
      current = null;
      busy++;
      try {
        await firebaseSignOut(getAuth());
      } finally {
        busy--;
      }
    },

    async restoreSession() {
      const auth = getAuth();
      try {
        const user = await firstAuthState(auth);
        if (user) {
          // The persisted ID token can predate a role change (claims) by up to an hour, and
          // getOfficerProfile reads the roles from the token it is sent: refresh it once. On failure
          // (e.g. offline) keep the cached token; the profile load below handles everything else.
          await user.getIdTokenResult(true).catch(() => undefined);
        }
        current = user ? await buildSession(auth, user) : null;
        return current;
      } catch (error) {
        current = null;
        throw toAuthError(error);
      } finally {
        ready = true;
      }
    },

    onSessionChange(listener: SessionListener) {
      return onAuthStateChanged(getAuth(), (user) => {
        if (!ready || busy > 0) return;
        if (!user) {
          if (current) {
            current = null;
            listener(null);
          }
          return;
        }
        if (current?.officer.id === user.uid) return;
        // Another tab signed in as a different user: build that user's session.
        const auth = getAuth();
        buildSession(auth, user).then(
          (session) => {
            current = session;
            listener(session);
          },
          () => {
            current = null;
            listener(null);
          },
        );
      });
    },
  };
}
