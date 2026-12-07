/**
 * Native Firebase Auth with React Native persistence on AsyncStorage, so the user stays signed in
 * across app launches (Expo "Using Firebase" guide, JS SDK path). Web uses `auth.web.ts`.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectAuthEmulator, getAuth, getReactNativePersistence, initializeAuth, type Auth } from 'firebase/auth';

import { getFirebaseApp } from './app';
import { emulatorHost, emulatorsEnabled, EMULATOR_PORTS } from './config';

let instance: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (instance) return instance;
  const app = getFirebaseApp();
  let auth: Auth;
  try {
    auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // Already initialized for this app (e.g. after Fast Refresh): reuse it.
    auth = getAuth(app);
  }
  if (emulatorsEnabled()) {
    connectAuthEmulator(auth, `http://${emulatorHost()}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
  }
  instance = auth;
  return auth;
}
