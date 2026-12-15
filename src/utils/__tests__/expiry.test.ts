import { EXPIRY_STATUS_LABEL, expiringSoonDays, getExpiryStatus } from '@/utils/expiry';

const today = new Date(2026, 10, 25); // Nov 25, 2026 local
/** Issued `daysAgo` days before today (local noon), as an ISO timestamp. */
const issuedDaysAgo = (daysAgo: number) => new Date(2026, 10, 25 - daysAgo, 12).toISOString();

describe('expiringSoonDays (expiring-soon-by-validity)', () => {
  it.each([
    [365, 10],
    [31, 10], // more than a month
    [30, 9],
    [20, 6],
    [10, 3], // the 10-day ID from the request
    [3, 1],
    [1, 1],
    [0, 1],
  ])('valid %i days -> expiring soon from %i days left', (validity, soon) => {
    expect(expiringSoonDays(validity)).toBe(soon);
  });
});

describe('getExpiryStatus (AC23, AC27; expiring-soon-by-validity AC1-AC3, AC5)', () => {
  it.each([
    ['2027-11-24', 'active'],
    ['2026-12-06', 'active'], // 11 days left of a one-year ID
    ['2026-12-05', 'expiring-soon'], // 10 days left, inclusive
    ['2026-11-25', 'expiring-soon'], // today
    ['2026-11-24', 'expired'],
  ] as const)('one-year ID expiring %s -> %s', (date, status) => {
    expect(getExpiryStatus(date, today, '2025-12-05T03:00:00.000Z')).toBe(status);
  });

  it('a 10-day ID is expiring soon only in its last 3 days (AC2)', () => {
    // Issued 6 days ago, expires in 4: active. Issued 7 days ago, expires in 3: expiring soon.
    expect(getExpiryStatus('2026-11-29', today, issuedDaysAgo(6))).toBe('active');
    expect(getExpiryStatus('2026-11-28', today, issuedDaysAgo(7))).toBe('expiring-soon');
  });

  it('30-day vs 31-day IDs (AC3)', () => {
    expect(getExpiryStatus('2026-12-04', today, issuedDaysAgo(21))).toBe('expiring-soon'); // 30-day, 9 left
    expect(getExpiryStatus('2026-12-05', today, issuedDaysAgo(20))).toBe('active'); // 30-day, 10 left
    expect(getExpiryStatus('2026-12-05', today, issuedDaysAgo(21))).toBe('expiring-soon'); // 31-day, 10 left
  });

  it('a vendor not yet issued counts its validity from today (AC5)', () => {
    expect(getExpiryStatus('2026-12-05', today)).toBe('active'); // a 10-day ID with all 10 days left
    expect(getExpiryStatus('2027-11-25', today)).toBe('active'); // the default one-year expiry
    expect(getExpiryStatus('2026-11-26', today)).toBe('expiring-soon'); // a 1-day ID
  });

  it('returns null for invalid dates', () => {
    expect(getExpiryStatus('2026-02-30', today)).toBeNull();
    expect(getExpiryStatus('', today)).toBeNull();
  });

  it('has the pill labels', () => {
    expect(EXPIRY_STATUS_LABEL).toEqual({ active: 'Active', 'expiring-soon': 'Expiring Soon', expired: 'Expired' });
  });
});
