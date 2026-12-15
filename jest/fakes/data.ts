/**
 * TEST-ONLY synthetic data for the Jest fakes. Names and values are invented; nothing here is
 * real vendor or officer data, and nothing outside `jest/` and `__tests__/` may import it.
 */
import type { Account } from '@/services/accounts';
import type { AccountRole, Officer } from '@/services/auth';
import type { Association, Vendor } from '@/services/vendors';

export const TEST_ASSOCIATIONS: readonly Association[] = [
  { code: 'TVA', name: 'TEST VENDORS ASSOCIATION' },
  { code: 'SVA', name: 'SAMPLE VENDORS ASSOCIATION' },
];

/** Stand-in for the backend's signed token (the fake never signs anything). */
export function fakeQrToken(vendorId: string, expiryDate: string): string {
  return `FAKE.${vendorId}.${expiryDate}`;
}

function vendor(
  seq: number,
  fullName: string,
  association: Association,
  businessType: string,
  expiryDate: string,
  extra: Partial<Vendor> = {},
): Vendor {
  const id = `CEB-VND-2026-${String(seq).padStart(4, '0')}`;
  return {
    id,
    fullName,
    associationCode: association.code,
    associationName: association.name,
    businessType,
    businessAddress: `Test Street ${seq}`,
    contactNumber: null,
    sex: null,
    birthDate: null,
    civilStatus: null,
    birthPlace: null,
    residentialAddress: null,
    registeredBarangay: null,
    emergencyContactName: null,
    emergencyContactAddress: null,
    emergencyContactNumber: null,
    expiryDate,
    photoUri: null,
    issuedAt: '2026-11-03T01:00:00.000Z',
    source: 'import',
    importName: 'test-list.xlsx',
    status: 'active',
    qrToken: fakeQrToken(id, expiryDate),
    ...extra,
  };
}

const [tva, sva] = TEST_ASSOCIATIONS;

/** Four synthetic vendors; Charlie expires 10 days after 2026-11-25 (expiring soon: a 32-day ID in its last 10 days). */
export const TEST_VENDORS: readonly Vendor[] = [
  vendor(1, 'Alpha Testvendor', tva, 'DRY GOODS', '2027-11-24', {
    contactNumber: '09170000001',
    sex: 'F',
    birthDate: '1980-03-04',
    civilStatus: 'SINGLE',
    birthPlace: 'TEST TOWN',
    residentialAddress: 'TEST ROAD 1',
    registeredBarangay: 'TEST BARANGAY',
    emergencyContactName: 'Echo Testcontact',
    emergencyContactAddress: 'TEST LANE 9',
    emergencyContactNumber: '09180000009',
  }),
  vendor(2, 'Bravo Testvendor', tva, 'CANDLES', '2027-11-24'),
  vendor(3, 'Charlie Testvendor', sva, 'SOUVENIRS', '2026-12-05'),
  vendor(4, 'Delta Testvendor', sva, 'PHOTOGRAPHY', '2027-11-24'),
];

/** Password generated per test run (never a real or realistic password). */
export const TEST_OFFICER_PASSWORD = `fake-${Math.random().toString(36).slice(2, 12)}`;

export const TEST_OFFICER: Officer = {
  id: 'officer-test-1',
  name: 'Test Officer',
  desk: 'Test Desk',
  deskPrinter: 'Test Printer',
  username: 'officer@example.test',
  email: 'officer@example.test',
};

/** Every role: what an expanded Super Admin holds. */
export const ALL_ROLES: readonly AccountRole[] = ['officer', 'inspector', 'streetSweeper', 'ccto', 'admin', 'superAdmin'];

/** A fake staff account the fake auth service can sign in (all share `TEST_OFFICER_PASSWORD`). */
export type FakeStaff = { officer: Officer; roles: AccountRole[] };

function staff(id: string, name: string, email: string, roles: AccountRole[], desk = 'Market Admin Desk'): FakeStaff {
  return { officer: { id, name, email, username: email, desk, deskPrinter: 'Fargo DTC1250e' }, roles };
}

export const TEST_STAFF = {
  officer: { officer: TEST_OFFICER, roles: ['officer'] } as FakeStaff,
  adminOfficer: staff('admin-officer-test-1', 'Test Admin Officer', 'admin.officer@example.test', ['officer', 'admin']),
  admin: staff('admin-test-1', 'Test Admin', 'admin@example.test', ['admin']),
  streetSweeper: staff('sweeper-test-1', 'Test Sweeper', 'sweeper@example.test', ['streetSweeper']),
  ccto: staff('ccto-test-1', 'Test Ccto', 'ccto@example.test', ['ccto']),
  inspector: staff('inspector-test-1', 'Test Inspector', 'inspector@example.test', ['inspector']),
  // Amendment A tiers. A Super Admin is expanded (every role), as the backend stores it.
  superAdmin: staff('superadmin-test-1', 'Test Super Admin', 'superadmin@example.test', [...ALL_ROLES]),
  adminVendor: staff('admin-vendor-test-1', 'Test Vendor Admin', 'admin.vendor@example.test', ['officer', 'inspector', 'admin']),
  adminSweeper: staff('admin-sweeper-test-1', 'Test Sweeper Admin', 'admin.sweeper@example.test', ['streetSweeper', 'admin']),
  /** Not expanded (e.g. a manual console edit): gets no tier and no module. */
  superAdminOnly: staff('superadmin-only-test-1', 'Test Bare Super', 'bare.super@example.test', ['superAdmin']),
} as const;

/** Synthetic accounts the fake accounts service starts with (sorted by name, like the backend). */
export const TEST_ACCOUNTS: readonly Account[] = [
  {
    uid: 'pending-test-1',
    name: 'Alpha Pending',
    email: 'alpha.pending@example.test',
    roles: ['inspector'],
    status: 'pending',
    active: true,
    createdAt: '2026-11-29T01:00:00.000Z',
    activatedAt: null,
    activationExpiresAt: '2026-11-30T01:00:00.000Z',
    enrolledDevice: null,
    createdVia: 'admin',
  },
  {
    uid: 'deactivated-test-1',
    name: 'Bravo Deactivated',
    email: 'bravo.deactivated@example.test',
    roles: ['ccto'],
    status: 'deactivated',
    active: false,
    createdAt: '2026-11-20T01:00:00.000Z',
    activatedAt: '2026-11-21T01:00:00.000Z',
    activationExpiresAt: null,
    enrolledDevice: null,
    createdVia: 'admin',
  },
  {
    uid: 'sweeper-test-1',
    name: 'Charlie Sweeper',
    email: 'sweeper@example.test',
    roles: ['streetSweeper'],
    status: 'active',
    active: true,
    createdAt: '2026-11-10T01:00:00.000Z',
    activatedAt: '2026-11-10T02:00:00.000Z',
    activationExpiresAt: null,
    enrolledDevice: { label: 'Test Phone', lastSignInAt: '2026-11-28T01:00:00.000Z', status: 'active' },
    createdVia: 'admin',
  },
  {
    uid: 'admin-test-1',
    name: 'Test Admin',
    email: 'admin@example.test',
    roles: ['admin'],
    status: 'active',
    active: true,
    createdAt: '2026-11-01T01:00:00.000Z',
    activatedAt: null,
    activationExpiresAt: null,
    enrolledDevice: null,
    createdVia: 'cli',
  },
  account('offinsp-test-1', 'Delta Officer Inspector', 'delta.oi@example.test', ['officer', 'inspector']),
  account('mixed-test-1', 'Echo Mixed', 'echo.mixed@example.test', ['inspector', 'streetSweeper']),
  account('officer-acct-test-1', 'Foxtrot Officer', 'foxtrot.officer@example.test', ['officer']),
  account('admin-insp-test-1', 'Golf Inspector Admin', 'golf.admin@example.test', ['inspector', 'admin']),
  account('superadmin-test-1', 'Test Super Admin', 'superadmin@example.test', [...ALL_ROLES]),
  account('admin-vendor-test-1', 'Test Vendor Admin', 'admin.vendor@example.test', ['officer', 'inspector', 'admin']),
  account('admin-sweeper-test-1', 'Test Sweeper Admin', 'admin.sweeper@example.test', ['streetSweeper', 'admin']),
  // A legacy CLI doc without roles (the backend returns roles: []).
  account('legacy-test-1', 'Hotel Legacy', 'hotel.legacy@example.test', [], 'cli'),
];

/** An active, activated account (synthetic). */
function account(uid: string, name: string, email: string, roles: AccountRole[], createdVia: 'cli' | 'admin' = 'admin'): Account {
  return {
    uid,
    name,
    email,
    roles,
    status: 'active',
    active: true,
    createdAt: '2026-11-02T01:00:00.000Z',
    activatedAt: '2026-11-02T02:00:00.000Z',
    activationExpiresAt: null,
    enrolledDevice: null,
    createdVia,
  };
}
