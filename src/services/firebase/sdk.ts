/**
 * Lazy Firestore, Storage and Functions instances for the CityPass app, connected to the local
 * emulators when `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`.
 */
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';

import { getFirebaseApp } from './app';
import { emulatorHost, emulatorsEnabled, EMULATOR_PORTS, FUNCTIONS_REGION } from './config';

let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let functions: Functions | null = null;

export function getDb(): Firestore {
  if (!db) {
    db = getFirestore(getFirebaseApp());
    if (emulatorsEnabled()) connectFirestoreEmulator(db, emulatorHost(), EMULATOR_PORTS.firestore);
  }
  return db;
}

export function getPhotoStorage(): FirebaseStorage {
  if (!storage) {
    storage = getStorage(getFirebaseApp());
    if (emulatorsEnabled()) connectStorageEmulator(storage, emulatorHost(), EMULATOR_PORTS.storage);
  }
  return storage;
}

export function getCallableFunctions(): Functions {
  if (!functions) {
    functions = getFunctions(getFirebaseApp(), FUNCTIONS_REGION);
    if (emulatorsEnabled()) connectFunctionsEmulator(functions, emulatorHost(), EMULATOR_PORTS.functions);
  }
  return functions;
}
