import { EXPIRY_STATUS_LABEL, getExpiryStatus } from '@/utils/expiry';

const today = new Date(2026, 10, 25); // Nov 25, 2026 local

describe('getExpiryStatus (AC23, AC27)', () => {
  it.each([
    ['2027-11-24', 'active'],
    ['2027-01-25', 'active'], // 61 days
    ['2027-01-24', 'expiring-soon'], // 60 days, inclusive
    ['2026-12-15', 'expiring-soon'],
    ['2026-11-25', 'expiring-soon'], // today
    ['2026-11-24', 'expired'],
  ] as const)('%s -> %s', (date, status) => {
    expect(getExpiryStatus(date, today)).toBe(status);
  });

  it('returns null for invalid dates', () => {
    expect(getExpiryStatus('2026-02-30', today)).toBeNull();
    expect(getExpiryStatus('', today)).toBeNull();
  });

  it('has the pill labels', () => {
    expect(EXPIRY_STATUS_LABEL).toEqual({ active: 'Active', 'expiring-soon': 'Expiring Soon', expired: 'Expired' });
  });
});
