import { compareNewestFirst, sortNewestFirst } from '@/utils/vendor-order';

// Synthetic IDs and timestamps only.
const v = (seq: number, issuedAt: string) => ({ id: `CEB-VND-2026-${String(seq).padStart(4, '0')}`, issuedAt });

describe('sortNewestFirst (VE1)', () => {
  it('orders by issuedAt descending, then ID descending within a batch', () => {
    const batch = '2026-11-03T01:00:00.000Z';
    const sorted = sortNewestFirst([v(1, batch), v(2, batch), v(3, batch), v(4, '2026-11-25T02:00:00.000Z'), v(5, '2026-11-01T00:00:00.000Z')]);
    expect(sorted.map((x) => x.id.slice(-4))).toEqual(['0004', '0003', '0002', '0001', '0005']);
  });

  it('does not mutate its input and sorts unparseable timestamps last', () => {
    const input = [v(1, 'not a date'), v(2, '2026-11-03T01:00:00.000Z')];
    expect(sortNewestFirst(input).map((x) => x.id.slice(-4))).toEqual(['0002', '0001']);
    expect(input[0].id.endsWith('0001')).toBe(true);
    expect(compareNewestFirst(v(9, 'x'), v(9, 'x'))).toBe(0);
  });
});
