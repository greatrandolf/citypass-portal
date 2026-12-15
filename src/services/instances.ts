/**
 * The app's service instances: Firebase Authentication, the Firebase vendor and accounts services,
 * the Firebase street sweeper service, the clipboard, and the browser share sheet. Firebase
 * itself initializes lazily on first use, never at import time (SSR-safe). Jest replaces this
 * module with in-memory fakes (`jest/fakes/`, wired in `jest.setup.tsx`).
 */
import type { AccountsService } from '@/services/accounts';
import { createFirebaseAccountsService } from '@/services/accounts.firebase';
import type { AuthService } from '@/services/auth';
import { createFirebaseAuthService } from '@/services/auth.firebase';
import { expoClipboardService, type ClipboardService } from '@/services/clipboard';
import { callFunction, getFirebaseAuth } from '@/services/firebase';
import { firebaseSweeperBackend } from '@/services/firebase/sweeper-backend';
import { firebaseVendorBackend } from '@/services/firebase/vendor-backend';
import type { PublicPassService } from '@/services/public-pass';
import { createFirebasePublicPassService } from '@/services/public-pass.firebase';
import type { ReportService } from '@/services/reports';
import { createFirebaseReportService } from '@/services/reports.firebase';
import type { SweeperService } from '@/services/sweepers';
import { createFirebaseSweeperService } from '@/services/sweepers.firebase';
import type { VendorService } from '@/services/vendors';
import { createFirebaseVendorService } from '@/services/vendors.firebase';
import { webShareService, type ShareService } from '@/services/web-share';

export const authService: AuthService = createFirebaseAuthService({
  getAuth: getFirebaseAuth,
  loadProfile: () => callFunction('getOfficerProfile'),
});

export const vendorService: VendorService = createFirebaseVendorService({ backend: firebaseVendorBackend });

export const accountsService: AccountsService = createFirebaseAccountsService({ call: callFunction });

/** The public page a card's QR opens (no sign-in). */
export const publicPassService: PublicPassService = createFirebasePublicPassService({ call: callFunction });

/** Street Sweepers v2: Firestore reads (role-gated) and the sweeper callables. */
export const sweeperService: SweeperService = createFirebaseSweeperService({ backend: firebaseSweeperBackend });

/** Inspection Reports (officers): the report callables; photos arrive as data URIs, never URLs. */
export const reportService: ReportService = createFirebaseReportService({ call: callFunction });

export const clipboardService: ClipboardService = expoClipboardService;

/** The Web Share API where the browser has it (activation links); unsupported elsewhere. */
export const shareService: ShareService = webShareService;
