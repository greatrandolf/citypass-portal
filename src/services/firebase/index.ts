/** Firebase plumbing for `src/services/*.firebase.ts`. Nothing here runs at import time. */
export { getFirebaseApp } from './app';
export { getFirebaseAuth } from './auth';
export { callFunction, type CallFn } from './callables';
export { allowPastExpiryForTesting, emulatorsEnabled, FUNCTIONS_REGION, readFirebaseConfig } from './config';
export type * from './dto';
export { firebaseCode, functionsCode, isPermissionDenied, toAuthError, toVendorError } from './errors';
export { getCallableFunctions, getDb, getPhotoStorage } from './sdk';
