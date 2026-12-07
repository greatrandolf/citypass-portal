/**
 * Firebase web config and runtime switches, read only from `EXPO_PUBLIC_*` env vars.
 *
 * Each variable is referenced as a literal `process.env.EXPO_PUBLIC_…` expression because Expo
 * inlines only static references at build time (dynamic `process.env[name]` is undefined in the app).
 * The values are public client identifiers, not secrets.
 */
import type { FirebaseOptions } from 'firebase/app';
import { Platform } from 'react-native';

/** Region of every CityPass callable (see citypass-backend README). */
export const FUNCTIONS_REGION = 'asia-southeast1';

export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, storage: 9199, functions: 5001 } as const;

type RequiredKey = 'apiKey' | 'authDomain' | 'projectId' | 'storageBucket' | 'messagingSenderId' | 'appId';

function rawConfig(): Record<RequiredKey, string | undefined> {
  return {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  };
}

const ENV_NAMES: Record<RequiredKey, string> = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  storageBucket: 'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
};

/** Builds the config from a raw record; throws a developer-facing error naming every missing variable. */
export function parseFirebaseConfig(raw: Record<RequiredKey, string | undefined>): FirebaseOptions {
  const missing = (Object.keys(ENV_NAMES) as RequiredKey[]).filter((k) => !raw[k]?.trim()).map((k) => ENV_NAMES[k]);
  if (missing.length > 0) {
    throw new Error(
      `Firebase is not configured. Set ${missing.join(', ')} in citypass-portal/.env, then restart Metro.`,
    );
  }
  const config = Object.fromEntries((Object.keys(raw) as RequiredKey[]).map((k) => [k, raw[k]?.trim()]));
  return config as FirebaseOptions;
}

export function readFirebaseConfig(): FirebaseOptions {
  return parseFirebaseConfig(rawConfig());
}

/** `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` connects every SDK to the local emulators. */
export function emulatorsEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === '1';
}

/**
 * Testing aid: vendors may be saved with an expiry today or in the past (so a QR that scans as
 * `expired` can be issued) only when the portal runs against the emulators. The backend applies the
 * same gate (`allowPastExpiry` in citypass-backend), so the live project still requires a future date.
 */
export function allowPastExpiryForTesting(): boolean {
  return emulatorsEnabled();
}

/**
 * Emulator host. Defaults to 127.0.0.1 (web, iOS simulator) or 10.0.2.2 (Android emulator, which
 * reaches the host machine there). Override with `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST`, e.g. the
 * computer's LAN IP for a physical device.
 */
export function emulatorHost(): string {
  const override = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST?.trim();
  if (override) return override;
  return Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
}
