/**
 * Service entry point. Screens and hooks import auth, vendor, print (and the card background), photo
 * and import logic from `@/services` only. The instances live in `instances.ts` (Firebase).
 */
export {
  accountsService,
  authService,
  clipboardService,
  publicPassService,
  sweeperService,
  vendorService,
} from '@/services/instances';

export * from '@/services/accounts';
export * from '@/services/auth';
export type { ClipboardService } from '@/services/clipboard';
export * from '@/services/public-pass';
export * from '@/services/sweepers';
export * from '@/services/vendors';
export { preferencesStorage, THEME_PREFERENCE_KEY, type PreferencesStorage } from '@/services/preferences-storage';
export { pickVendorPhoto } from '@/services/pick-image';
export { exportPdf, printHtml, type PrintOutcome } from '@/services/print';
export { loadCardBackgroundDataUris, type CardBackgroundDataUris } from '@/services/card-background';
export { loadPhotoDataUri } from '@/services/photo-data-uri';
export { ImportError, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, type ImportErrorCode } from '@/services/import-error';
// `.web.ts` on the web portal; a stub without SheetJS on iOS/Android.
export {
  pickSpreadsheet,
  readWorkbook,
  SPREADSHEET_IMPORT_SUPPORTED,
  type PickedSpreadsheet,
} from '@/services/xls-import';
// Testing aid: past expiry dates are accepted only against the Firebase emulators.
export { allowPastExpiryForTesting } from '@/services/firebase/config';
// `.web.ts` on the web portal (window.location.origin); native reads EXPO_PUBLIC_PORTAL_ORIGIN.
export { portalOrigin } from '@/services/portal-origin';
