/** AC43: Firebase auth service with `firebase/auth` mocked at module level (no network). */
import type { Auth, IdTokenResult, User } from 'firebase/auth';

import { AuthError } from '@/services/auth';
import { createFirebaseAuthService } from '@/services/auth.firebase';
import type { OfficerProfileDto } from '@/services/firebase/dto';

type StateCallback = (user: User | null) => void;

const mockAuthState: { user: User | null; listeners: Set<StateCallback> } = { user: null, listeners: new Set() };

function mockEmit(user: User | null) {
  mockAuthState.user = user;
  for (const l of [...mockAuthState.listeners]) l(user);
}

jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(async () => {
    mockEmit(null);
  }),
  onAuthStateChanged: jest.fn((_auth: unknown, cb: StateCallback) => {
    mockAuthState.listeners.add(cb);
    // Like Firebase: the current state is delivered asynchronously after subscribing.
    void Promise.resolve().then(() => mockAuthState.listeners.has(cb) && cb(mockAuthState.user));
    return () => mockAuthState.listeners.delete(cb);
  }),
}));

const firebaseAuth = jest.requireMock<{
  signInWithEmailAndPassword: jest.Mock;
  signOut: jest.Mock;
  onAuthStateChanged: jest.Mock;
}>('firebase/auth');

const fakeAuth = {} as Auth;

function user(over: Partial<User> = {}): User {
  return {
    uid: 'uid-1',
    email: 'jane.cruz@example.com',
    displayName: null,
    getIdToken: jest.fn(async () => 'token'),
    getIdTokenResult: jest.fn(async () => ({ token: 'token', claims: { officer: true } })),
    ...over,
  } as unknown as User;
}

const PROFILE: OfficerProfileDto = {
  uid: 'uid-1',
  name: 'Jane Cruz',
  email: 'jane.cruz@example.com',
  desk: 'Market Admin Desk',
  deskPrinter: 'Fargo DTC1250e',
  active: true,
  createdAt: null,
};

function denied() {
  return Object.assign(new Error('denied'), { code: 'functions/permission-denied' });
}

function setup(loadProfile: jest.Mock = jest.fn(async () => PROFILE)) {
  const now = () => new Date('2026-11-25T01:00:00Z');
  return { loadProfile, service: createFirebaseAuthService({ getAuth: () => fakeAuth, loadProfile, now }) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockAuthState.user = null;
  mockAuthState.listeners.clear();
  jest.clearAllMocks();
});

describe('Firebase auth service (AC43)', () => {
  it('signs in with the trimmed email and builds the session from getOfficerProfile', async () => {
    const u = user();
    firebaseAuth.signInWithEmailAndPassword.mockImplementation(async () => {
      mockEmit(u);
      return { user: u };
    });
    const { service } = setup();
    const session = await service.signIn('  jane.cruz@example.com ', 'pw');
    expect(firebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledWith(fakeAuth, 'jane.cruz@example.com', 'pw');
    expect(session).toEqual({
      officer: {
        id: 'uid-1',
        name: 'Jane Cruz',
        email: 'jane.cruz@example.com',
        username: 'jane.cruz@example.com',
        desk: 'Market Admin Desk',
        deskPrinter: 'Fargo DTC1250e',
      },
      // A profile without `roles` (older backend) means an officer.
      roles: ['officer'],
      issuedAt: '2026-11-25T01:00:00.000Z',
      expiresAt: null,
    });
    // No token is stored on the app session.
    expect(session).not.toHaveProperty('token');
  });

  it.each([
    ['auth/invalid-credential', 'invalid-credentials', 'Incorrect email or password.'],
    ['auth/user-not-found', 'invalid-credentials', 'Incorrect email or password.'],
    ['auth/wrong-password', 'invalid-credentials', 'Incorrect email or password.'],
    ['auth/too-many-requests', 'too-many-requests', 'Too many attempts. Wait a moment and try again.'],
    ['auth/network-request-failed', 'network', 'Could not reach the server. Check your connection and try again.'],
    ['auth/internal-error', 'unknown', 'Something went wrong while signing in. Please try again.'],
  ])('maps %s to %s', async (code, expected, message) => {
    firebaseAuth.signInWithEmailAndPassword.mockRejectedValue(Object.assign(new Error(`Firebase: ${code}`), { code }));
    const { service } = setup();
    const error = await service.signIn('a@b.ph', 'x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthError);
    expect(error).toMatchObject({ code: expected, message });
  });

  it('signs a non-officer out again with not-authorized (after one token refresh)', async () => {
    const u = user();
    firebaseAuth.signInWithEmailAndPassword.mockImplementation(async () => {
      mockEmit(u);
      return { user: u };
    });
    const loadProfile = jest.fn(async () => {
      throw denied();
    });
    const { service } = setup(loadProfile);
    await expect(service.signIn('a@b.ph', 'x')).rejects.toMatchObject({
      code: 'not-authorized',
      message: 'This account is not authorized for the CityPass portal.',
    });
    expect(u.getIdToken).toHaveBeenCalledWith(true);
    expect(loadProfile).toHaveBeenCalledTimes(2);
    expect(firebaseAuth.signOut).toHaveBeenCalled();
    expect(mockAuthState.user).toBeNull();
  });

  it('accepts a claim granted after the token was minted (refresh, then retry)', async () => {
    const u = user();
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: u });
    const loadProfile = jest.fn().mockRejectedValueOnce(denied()).mockResolvedValueOnce(PROFILE);
    const { service } = setup(loadProfile);
    await expect(service.signIn('a@b.ph', 'x')).resolves.toMatchObject({ officer: { name: 'Jane Cruz' } });
    expect(firebaseAuth.signOut).not.toHaveBeenCalled();
  });

  it('treats an inactive officer doc as not authorized', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user() });
    const { service } = setup(jest.fn(async () => ({ ...PROFILE, active: false })));
    await expect(service.signIn('a@b.ph', 'x')).rejects.toMatchObject({ code: 'not-authorized' });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('carries the profile roles; limited and admin-only roles get a session (user accounts)', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user() });
    for (const roles of [['streetSweeper'], ['ccto'], ['admin'], ['inspector'], ['admin', 'officer']] as const) {
      const { service } = setup(jest.fn(async () => ({ ...PROFILE, roles: [...roles] })));
      const session = await service.signIn('a@b.ph', 'x');
      expect([...session.roles].sort()).toEqual([...roles].sort());
    }
    expect(firebaseAuth.signOut).not.toHaveBeenCalled();
  });

  it('a profile with no known role is not authorized', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user() });
    const { service } = setup(jest.fn(async () => ({ ...PROFILE, roles: [] })));
    await expect(service.signIn('a@b.ph', 'x')).rejects.toMatchObject({ code: 'not-authorized' });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('signs out through Firebase', async () => {
    const { service } = setup();
    await service.signOut();
    expect(firebaseAuth.signOut).toHaveBeenCalledWith(fakeAuth);
  });

  it('restores from the first auth-state emission (signed in, signed out)', async () => {
    const { service } = setup();
    mockAuthState.user = user({ displayName: 'Jane' });
    await expect(service.restoreSession()).resolves.toMatchObject({ officer: { id: 'uid-1', name: 'Jane Cruz' } });
    mockAuthState.user = null;
    await expect(setup().service.restoreSession()).resolves.toBeNull();
  });

  it('falls back to the email local-part when the profile has no name', async () => {
    mockAuthState.user = user();
    const { service } = setup(jest.fn(async () => ({ ...PROFILE, name: '' })));
    await expect(service.restoreSession()).resolves.toMatchObject({ officer: { name: 'jane.cruz' } });
  });

  it('restore of a non-officer signs out and rejects with not-authorized', async () => {
    mockAuthState.user = user();
    const { service } = setup(jest.fn(async () => Promise.reject(denied())));
    await expect(service.restoreSession()).rejects.toMatchObject({ code: 'not-authorized' });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('reports an external sign-out (other tab / expiry) to onSessionChange (AC8′)', async () => {
    mockAuthState.user = user();
    const { service } = setup();
    await service.restoreSession();
    const listener = jest.fn();
    const unsubscribe = service.onSessionChange(listener);
    await flush();
    expect(listener).not.toHaveBeenCalled(); // Same user: nothing changed.
    mockEmit(null);
    expect(listener).toHaveBeenCalledWith(null);
    unsubscribe();
    expect(mockAuthState.listeners.size).toBe(0);
  });

  it("does not report this tab's own sign-in or sign-out as external changes", async () => {
    const u = user();
    firebaseAuth.signInWithEmailAndPassword.mockImplementation(async () => {
      mockEmit(u);
      return { user: u };
    });
    const { service } = setup();
    await service.restoreSession();
    const listener = jest.fn();
    service.onSessionChange(listener);
    await flush();
    await service.signIn('a@b.ph', 'x');
    await service.signOut();
    await flush();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('restore refreshes the ID token once so role changes apply on reload', () => {
  const CACHED = { officer: true };
  const FRESH = { officer: true, inspector: true, streetSweeper: true, ccto: true, admin: true, superAdmin: true };

  /**
   * A user whose cached ID token predates an admin + superAdmin grant. Like the backend,
   * `getOfficerProfile` returns the roles in the token it is called with.
   */
  function tokenResult(claims: Record<string, boolean>): IdTokenResult {
    const at = '2026-11-25T01:00:00Z';
    return { token: 'token', claims, authTime: at, issuedAtTime: at, expirationTime: at, signInProvider: 'password', signInSecondFactor: null };
  }

  function staleGrant(refreshError?: Error) {
    let claims: Record<string, boolean> = CACHED;
    const refresh = async (force?: boolean) => {
      if (!force) return;
      if (refreshError) throw refreshError;
      claims = FRESH;
    };
    const u = user({
      getIdToken: jest.fn(async (force?: boolean) => {
        await refresh(force);
        return 'token';
      }),
      getIdTokenResult: jest.fn(async (force?: boolean) => {
        await refresh(force);
        return tokenResult(claims);
      }),
    });
    const loadProfile = jest.fn(async () => ({ ...PROFILE, roles: Object.keys(claims).filter((r) => claims[r]) }));
    return { u, loadProfile };
  }

  it('derives the session roles from the force-refreshed claims (calls getIdTokenResult(true) once)', async () => {
    const { u, loadProfile } = staleGrant();
    mockAuthState.user = u;
    const { service } = setup(loadProfile);
    const session = await service.restoreSession();
    expect(session?.roles).toEqual(expect.arrayContaining(['admin', 'superAdmin']));
    expect(u.getIdTokenResult).toHaveBeenCalledTimes(1);
    expect(u.getIdTokenResult).toHaveBeenCalledWith(true);
    // The refresh happens before the profile (and so the roles) is loaded.
    expect((u.getIdTokenResult as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(loadProfile.mock.invocationCallOrder[0]);
    expect(firebaseAuth.signOut).not.toHaveBeenCalled();
  });

  it('offline: a failed refresh falls back to the cached roles without signing out', async () => {
    const offline = Object.assign(new Error('Firebase: auth/network-request-failed'), { code: 'auth/network-request-failed' });
    const { u, loadProfile } = staleGrant(offline);
    mockAuthState.user = u;
    const { service } = setup(loadProfile);
    await expect(service.restoreSession()).resolves.toMatchObject({ roles: ['officer'] });
    expect(u.getIdTokenResult).toHaveBeenCalledWith(true);
    expect(firebaseAuth.signOut).not.toHaveBeenCalled();
  });

  it('disabled user: a failed refresh keeps the existing not-authorized handling', async () => {
    const disabled = Object.assign(new Error('Firebase: auth/user-disabled'), { code: 'auth/user-disabled' });
    const u = user({ getIdTokenResult: jest.fn(async () => Promise.reject(disabled)) });
    mockAuthState.user = u;
    const { service } = setup(jest.fn(async () => Promise.reject(denied())));
    await expect(service.restoreSession()).rejects.toMatchObject({ code: 'not-authorized' });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('fresh sign-in does not force a second token refresh', async () => {
    const u = user();
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: u });
    const { service } = setup();
    await service.signIn('a@b.ph', 'x');
    expect(u.getIdTokenResult).not.toHaveBeenCalled();
    expect(u.getIdToken).not.toHaveBeenCalledWith(true);
  });
});
