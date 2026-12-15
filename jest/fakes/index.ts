/**
 * TEST-ONLY service instances for Jest. `jest.setup.tsx` mocks `@/services/instances` with these, so
 * `@/services`' `authService` / `vendorService` / `accountsService` / `sweeperService` / `clipboardService` /
 * `publicPassService` / `reportService` / `shareService` are in-memory fakes in every test (no network).
 */
export * from './accounts';
export * from './auth';
export * from './data';
export * from './public-pass';
export * from './reports';
export * from './share';
export * from './sweepers';
export * from './vendors';

import { createFakeAccountsService, createFakeClipboard } from './accounts';
import { createFakeAuthService } from './auth';
import { createFakePublicPassService } from './public-pass';
import { createFakeReportService } from './reports';
import { createFakeShare } from './share';
import { createFakeSweeperService } from './sweepers';
import { createFakeVendorService } from './vendors';

export function createFakeInstances() {
  const authService = createFakeAuthService();
  const accountsService = createFakeAccountsService();
  // A web activation makes the new password work with the fake sign-in.
  accountsService.__onPasswordSet = (account, password) =>
    authService.__register(account.email, password, {
      officer: {
        id: account.uid,
        name: account.name,
        email: account.email,
        username: account.email,
        desk: 'Market Admin Desk',
        deskPrinter: 'Fargo DTC1250e',
      },
      roles: [...account.roles],
    });
  accountsService.__sessionRoles = () => authService.__persisted()?.roles ?? null;
  return {
    authService,
    vendorService: createFakeVendorService(),
    accountsService,
    publicPassService: createFakePublicPassService(),
    reportService: createFakeReportService(),
    sweeperService: createFakeSweeperService(),
    clipboardService: createFakeClipboard(),
    shareService: createFakeShare(),
  };
}
