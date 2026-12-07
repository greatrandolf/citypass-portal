import { compareVendorIds, formatVendorId, nextVendorId, parseVendorId, VENDOR_ID_PATTERN } from '@/utils/vendor-id';

const SEEDS = ['CEB-VND-2026-0418', 'CEB-VND-2026-0419', 'CEB-VND-2026-0420', 'CEB-VND-2026-0421'];

describe('vendor-id', () => {
  it('formats and parses IDs', () => {
    expect(formatVendorId(2026, 7)).toBe('CEB-VND-2026-0007');
    expect(parseVendorId('CEB-VND-2026-0418')).toEqual({ year: 2026, sequence: 418 });
    expect(parseVendorId('CEB-VND-2026-0000')).toBeNull();
    expect(parseVendorId('cEB-VND-2026-0418')).toBeNull();
    expect(() => formatVendorId(2026, 10000)).toThrow(RangeError);
  });

  it('next ID is the highest sequence for the year plus 1 (AC15, AC16)', () => {
    const next = nextVendorId(SEEDS, new Date(2026, 10, 25));
    expect(next).toBe('CEB-VND-2026-0422');
    expect(next).toMatch(VENDOR_ID_PATTERN);
  });

  it('restarts at 0001 in a new year', () => {
    expect(nextVendorId(SEEDS, new Date(2027, 0, 1))).toBe('CEB-VND-2027-0001');
  });

  it('returns null when the year is exhausted', () => {
    expect(nextVendorId(['CEB-VND-2026-9999'], new Date(2026, 5, 1))).toBeNull();
  });

  it('sorts by year then sequence', () => {
    expect(['CEB-VND-2027-0001', 'x', 'CEB-VND-2026-0420', 'CEB-VND-2026-0002'].sort(compareVendorIds)).toEqual([
      'CEB-VND-2026-0002',
      'CEB-VND-2026-0420',
      'CEB-VND-2027-0001',
      'x',
    ]);
  });
});
