/** Map screen view models: district choice (AC-33), per-route rows and chips. */
import { FIXTURE_ASSIGNMENTS, FIXTURE_CLEANERS, FIXTURE_DISTRICT, FIXTURE_ROUTES } from '../../../../../jest/fixtures/sweepers';
import { buildRouteViews, cleanersByRoute, districtSummary, pickDistrict } from '../route-views';

const MON_0500 = new Date('2026-12-06T21:00:00Z');
const d = (id: string, name: string) => ({ ...FIXTURE_DISTRICT, id, name });

describe('pickDistrict', () => {
  it('uses ?district= when known, else district-2, else the first by name', () => {
    const all = [d('district-9', 'Zeta'), d('district-2', 'District 2'), d('a', 'Alpha')];
    expect(pickDistrict(all, 'a')?.id).toBe('a');
    expect(pickDistrict(all, 'nope')?.id).toBe('district-2');
    expect(pickDistrict(all, undefined)?.id).toBe('district-2');
    expect(pickDistrict([d('z', 'Zeta'), d('a', 'Alpha')], undefined)?.id).toBe('a');
    expect(pickDistrict([], 'a')).toBeNull();
  });
});

describe('buildRouteViews and districtSummary', () => {
  it('sorts by number, attaches live assignments, cleaners and status text', () => {
    const views = buildRouteViews([...FIXTURE_ROUTES].reverse(), FIXTURE_ASSIGNMENTS, FIXTURE_CLEANERS, MON_0500);
    expect(views.map((v) => v.route.number)).toEqual([1, 2, 3]);
    expect(views[0]).toMatchObject({ statusText: 'Awaiting check-in', cleaners: [{ fullName: 'SAMPLE, ALPHA' }] });
    expect(views[2]).toMatchObject({ statusText: 'Unassigned', cleaners: [], assignments: [] });
    expect(districtSummary(views)).toEqual({ activeCleaners: 2, checkedIn: 0, total: 3 });
    expect(cleanersByRoute(views).get('d2-r02')?.map((c) => c.fullName)).toEqual(['SAMPLE, BRAVO']);
  });

  it('does not count inactive cleaners or unknown cleaner IDs', () => {
    const cleaners = FIXTURE_CLEANERS.map((c) => (c.id.endsWith('0002') ? { ...c, status: 'inactive' as const } : c)).filter((c) => !c.id.endsWith('0001'));
    const views = buildRouteViews(FIXTURE_ROUTES, FIXTURE_ASSIGNMENTS, cleaners, MON_0500);
    expect(views[0].cleaners).toEqual([]);
    expect(districtSummary(views).activeCleaners).toBe(0);
  });
});
