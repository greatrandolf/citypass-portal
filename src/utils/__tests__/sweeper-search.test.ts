/** Roster and cleaner search (plan: `filterRoutes`, `filterCleaners`). Synthetic names only. */
import type { Cleaner, SweeperRoute } from '@/services/sweepers';
import { filterCleaners, filterRoutes, normalizeSearchText } from '@/utils/sweeper-search';

type R = Pick<SweeperRoute, 'id' | 'number' | 'label'>;
const ROUTES: R[] = [
  { id: 'r1', number: 1, label: 'Fuente Circle' },
  { id: 'r7', number: 7, label: 'Colon Street' },
  { id: 'r12', number: 12, label: 'Osmeña North' },
  { id: 'r16', number: 16, label: 'Carbon Market' },
];
const cleaner = (id: string, fullName: string): Cleaner => ({ id, fullName, status: 'active', deactivatedAt: null });
const BY_ROUTE = new Map<string, readonly Cleaner[]>([
  ['r1', [cleaner('CEB-SWP-2026-0001', 'SAMPLE, ALPHA')]],
  ['r7', [cleaner('CEB-SWP-2026-0002', 'SAMPLE, BRAVO'), cleaner('CEB-SWP-2026-0003', 'SAMPLE, AÑO')]],
]);
const routes = (q: string) => filterRoutes(ROUTES, BY_ROUTE, q).map((r) => r.number);

describe('filterRoutes', () => {
  it('returns every route for an empty or blank query', () => {
    expect(routes('')).toEqual([1, 7, 12, 16]);
    expect(routes('   ')).toEqual([1, 7, 12, 16]);
  });

  it.each([
    ['7', [7]],
    ['#7', [7]],
    ['route 7', [7]],
    ['1', [1]],
    ['16', [16]],
    ['99', []],
    ['colon', [7]],
    ['osmena', [12]],
    ['OSMEÑA north', [12]],
    ['alpha', [1]],
    ['sample', [1, 7]],
    ['ano', [7]],
    ['sample bravo', [7]],
    ['zzz', []],
  ])('%s -> %j', (q, expected) => {
    expect(routes(q)).toEqual(expected);
  });

  it('does not mutate the input and returns a new array', () => {
    const input = [...ROUTES].reverse();
    const copy = [...input];
    expect(filterRoutes(input, BY_ROUTE, '')).not.toBe(input);
    filterRoutes(input, BY_ROUTE, 'sample');
    expect(input).toEqual(copy);
  });
});

describe('filterCleaners', () => {
  const ALL = [cleaner('CEB-SWP-2026-0001', 'SAMPLE, ALPHA'), cleaner('CEB-SWP-2026-0012', 'SAMPLE, BRAVO')];
  it.each([
    ['', ['CEB-SWP-2026-0001', 'CEB-SWP-2026-0012']],
    ['0012', ['CEB-SWP-2026-0012']],
    ['ceb-swp-2026-0001', ['CEB-SWP-2026-0001']],
    ['bravo sample', ['CEB-SWP-2026-0012']],
    ['charlie', []],
  ])('%s -> %j', (q, expected) => {
    expect(filterCleaners(ALL, q).map((c) => c.id)).toEqual(expected);
  });
});

describe('normalizeSearchText', () => {
  it('normalizes case, accents and spacing', () => {
    expect(normalizeSearchText('  AÑO,   Bravo ')).toBe('ano, bravo');
  });
});
