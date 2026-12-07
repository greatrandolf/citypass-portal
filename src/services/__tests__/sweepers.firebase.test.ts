/** Street Sweepers service over Firestore + callables: doc mapping, request shapes, error mapping (no network). */
import type { CallFn } from '@/services/firebase/callables';
import { assignmentFromDoc, cleanerFromDoc, districtFromDoc, pointsFromDoc, routeFromDoc, type SweeperBackend } from '@/services/firebase/sweeper-backend';
import { createFirebaseSweeperService, toSweepersError } from '@/services/sweepers.firebase';
import { SweepersError } from '@/services/sweepers';

const fnError = (code: string, details?: object, message = 'x [400]') => Object.assign(new Error(message), { code: `functions/${code}`, details });
const ts = (iso: string) => ({ toDate: () => new Date(iso) });
const SQUARE = [
  { lat: 10.3, lng: 123.89 },
  { lat: 10.3, lng: 123.891 },
  { lat: 10.301, lng: 123.891 },
];

describe('doc mapping', () => {
  it('reads polygons stored as { lat, lng } maps and drops invalid points', () => {
    expect(pointsFromDoc([...SQUARE, { lat: 'x', lng: 1 }, null, { lat: Number.NaN, lng: 1 }])).toEqual(SQUARE);
    expect(pointsFromDoc('nope')).toEqual([]);
  });

  it('maps a route with its lastCheckIn timestamps to ISO strings', () => {
    const dto = routeFromDoc('d2-r01', {
      districtId: 'district-2',
      number: 1,
      label: 'Fuente Test',
      street: 'Test Street',
      polygon: SQUARE,
      lastCheckIn: {
        checkInId: 'c-1',
        assignmentId: 'a-1',
        cleanerId: 'CEB-SWP-2026-0001',
        occurrenceDate: '2026-12-07',
        occurrenceStart: ts('2026-12-06T20:00:00Z'),
        occurrenceEnd: ts('2026-12-07T00:00:00Z'),
        at: ts('2026-12-06T20:12:00Z'),
      },
      createdAt: ts('2026-12-01T00:00:00Z'),
    });
    expect(dto).toMatchObject({
      id: 'd2-r01',
      polygon: SQUARE,
      lastCheckIn: { occurrenceDate: '2026-12-07', at: '2026-12-06T20:12:00.000Z', occurrenceEnd: '2026-12-07T00:00:00.000Z' },
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    expect(routeFromDoc('r', { lastCheckIn: { at: ts('2026-12-06T20:12:00Z') } }).lastCheckIn).toBeNull();
  });

  it('maps districts, cleaners and assignments defensively', () => {
    expect(districtFromDoc('district-2', { name: 'District 2', outline: SQUARE, landmarks: [{ name: 'L', lat: 10.3, lng: 123.9 }, { name: 1 }] })).toMatchObject({
      id: 'district-2',
      outline: SQUARE,
      landmarks: [{ name: 'L', lat: 10.3, lng: 123.9 }],
    });
    expect(cleanerFromDoc('CEB-SWP-2026-0001', { fullName: 'SAMPLE, ALPHA', status: 'weird' }).status).toBe('active');
    expect(assignmentFromDoc('a-1', { daysOfWeek: [1, 2, 8, 'x'], status: 'ended', endedReason: 'ended-by-staff', endDate: 3 })).toMatchObject({
      id: 'a-1',
      daysOfWeek: [1, 2],
      status: 'ended',
      endedReason: 'ended-by-staff',
      endDate: null,
    });
  });
});

describe('toSweepersError', () => {
  it('maps callable codes, field errors and conflict reasons', () => {
    expect(toSweepersError(fnError('invalid-argument', { fieldErrors: { fullName: 'Name must be 2 to 80 characters', bad: 1 } }))).toMatchObject({
      code: 'invalid-input',
      fieldErrors: { fullName: 'Name must be 2 to 80 characters' },
    });
    expect(toSweepersError(fnError('already-exists', { fieldErrors: { number: 'This route number is already used in this district' } }))).toMatchObject({
      code: 'already-exists',
      message: 'This route number is already used in this district',
    });
    expect(toSweepersError(fnError('failed-precondition', { reason: 'route-conflict', conflictId: 'a-9' }))).toMatchObject({
      code: 'conflict',
      reason: 'route-conflict',
      message: 'This route already has an assignment at that time.',
    });
    expect(toSweepersError(fnError('failed-precondition', { reason: 'cleaner-conflict' })).message).toBe(
      'This cleaner already has an assignment at that time.',
    );
    expect(toSweepersError(fnError('failed-precondition', { reason: 'cleaner-inactive' }))).toMatchObject({ code: 'cleaner-inactive', message: 'This cleaner is inactive.' });
    expect(toSweepersError(fnError('failed-precondition', { reason: 'already-ended' })).reason).toBe('already-ended');
    expect(toSweepersError(fnError('not-found', { reason: 'route-not-found' }))).toMatchObject({ code: 'not-found', reason: 'route-not-found' });
    expect(toSweepersError(fnError('permission-denied')).code).toBe('not-allowed');
    expect(toSweepersError(fnError('unavailable')).code).toBe('network');
    expect(toSweepersError(new Error('raw firebase text')).message).toBe('Something went wrong. Please try again.');
    const same = new SweepersError('network');
    expect(toSweepersError(same)).toBe(same);
  });
});

describe('createFirebaseSweeperService', () => {
  const backend = (over: Partial<SweeperBackend> = {}): SweeperBackend => ({
    listDistricts: async () => [],
    listRoutes: async () => [],
    listCleaners: async () => [],
    listActiveAssignments: async () => [],
    call: jest.fn(async () => ({})) as unknown as CallFn,
    ...over,
  });

  it('sorts reads and maps polygons to [lat, lng] tuples', async () => {
    const d = (id: string, name: string) => ({ id, name, outline: SQUARE, landmarks: [], createdAt: null, updatedAt: null });
    const r = (id: string, number: number) => ({ id, districtId: 'd', number, label: 'L', street: '', polygon: SQUARE, lastCheckIn: null, createdAt: null, updatedAt: null });
    const service = createFirebaseSweeperService({
      backend: backend({
        listDistricts: async () => [d('b', 'District 10'), d('a', 'District 2')],
        listRoutes: async () => [r('r2', 2), r('r1', 1)],
      }),
    });
    expect((await service.listDistricts()).map((x) => x.name)).toEqual(['District 2', 'District 10']);
    const routes = await service.listRoutes('d');
    expect(routes.map((x) => x.number)).toEqual([1, 2]);
    expect(routes[0].polygon[0]).toEqual([10.3, 123.89]);
  });

  it('sends the documented callable shapes with { lat, lng } points', async () => {
    const call = jest.fn(async (name: string) => {
      if (name === 'setCleanerActive') return { cleaner: { id: 'c', fullName: 'N', status: 'inactive', deactivatedAt: 'z' }, endedAssignmentIds: ['a-1'] };
      if (name === 'saveSweeperRoute') return { id: 'r', districtId: 'd', number: 4, label: 'L', street: '', polygon: SQUARE, lastCheckIn: null };
      if (name === 'saveSweeperDistrict') return { id: 'd', name: 'D', outline: SQUARE, landmarks: [] };
      if (name === 'createSweeperAssignment' || name === 'endSweeperAssignment') {
        return { id: 'a', cleanerId: 'c', routeId: 'r', districtId: 'd', daysOfWeek: [1], startMinute: 0, endMinute: 60, startDate: '2026-12-07', endDate: null, status: 'active' };
      }
      return { id: 'c', fullName: 'N', status: 'active', deactivatedAt: null };
    });
    const service = createFirebaseSweeperService({ backend: backend({ call: call as unknown as CallFn }) });
    await service.createCleaner({ fullName: 'SAMPLE, ALPHA' });
    await service.updateCleaner('c', { fullName: 'SAMPLE, BRAVO' });
    await expect(service.setCleanerActive('c', false)).resolves.toMatchObject({ endedAssignmentIds: ['a-1'] });
    await service.saveDistrict({ name: 'D', outline: [[10.3, 123.89]] });
    await service.saveRoute({ id: 'r', districtId: 'd', number: 4, label: 'L', street: '', polygon: [[10.3, 123.89]] });
    await service.createAssignment({ cleanerId: 'c', routeId: 'r', daysOfWeek: [1], startMinute: 0, endMinute: 60, startDate: '2026-12-07', endDate: null });
    await service.endAssignment('a');
    expect(call.mock.calls).toEqual([
      ['createCleaner', { fullName: 'SAMPLE, ALPHA' }],
      ['updateCleaner', { cleanerId: 'c', fullName: 'SAMPLE, BRAVO' }],
      ['setCleanerActive', { cleanerId: 'c', active: false }],
      ['saveSweeperDistrict', { name: 'D', outline: [{ lat: 10.3, lng: 123.89 }] }],
      ['saveSweeperRoute', { routeId: 'r', districtId: 'd', number: 4, label: 'L', street: '', polygon: [{ lat: 10.3, lng: 123.89 }] }],
      ['createSweeperAssignment', { cleanerId: 'c', routeId: 'r', daysOfWeek: [1], startMinute: 0, endMinute: 60, startDate: '2026-12-07', endDate: null }],
      ['endSweeperAssignment', { assignmentId: 'a' }],
    ]);
  });

  it('wraps backend failures as SweepersError', async () => {
    const service = createFirebaseSweeperService({
      backend: backend({ listCleaners: async () => Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' })) }),
    });
    await expect(service.listCleaners()).rejects.toBeInstanceOf(SweepersError);
  });
});
