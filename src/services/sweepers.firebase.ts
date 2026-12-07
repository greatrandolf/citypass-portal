/**
 * Firestore + callable `SweeperService`. Reads map the stored `{ lat, lng }` maps to `[lat, lng]`
 * tuples; writes go through the Street Sweepers callables. Errors become `SweepersError` (raw
 * Firebase messages are never shown), keeping `fieldErrors` and the conflict `reason`.
 */
import { functionsCode } from '@/services/firebase/errors';
import type { PointDto, SweeperAssignmentDto, SweeperCleanerDto, SweeperDistrictDto, SweeperRouteDto } from '@/services/firebase/dto';
import type { SweeperBackend } from '@/services/firebase/sweeper-backend';
import {
  ASSIGNMENT_CONFLICT_MESSAGES,
  SweepersError,
  type Assignment,
  type Cleaner,
  type District,
  type LatLng,
  type SweeperRoute,
  type SweeperService,
} from '@/services/sweepers';

const toLatLng = (p: PointDto): LatLng => [p.lat, p.lng];
const toPoint = ([lat, lng]: LatLng): PointDto => ({ lat, lng });

export function districtFromDto(d: SweeperDistrictDto): District {
  return {
    id: d.id,
    name: d.name,
    outline: d.outline.map(toLatLng),
    landmarks: d.landmarks.map((l) => ({ name: l.name, position: [l.lat, l.lng] as const })),
  };
}

export function routeFromDto(r: SweeperRouteDto): SweeperRoute {
  const c = r.lastCheckIn;
  return {
    id: r.id,
    districtId: r.districtId,
    number: r.number,
    label: r.label,
    street: r.street,
    polygon: r.polygon.map(toLatLng),
    lastCheckIn: c
      ? { checkInId: c.checkInId, assignmentId: c.assignmentId, cleanerId: c.cleanerId, occurrenceDate: c.occurrenceDate, occurrenceEnd: c.occurrenceEnd, at: c.at }
      : null,
  };
}

export function cleanerFromDto(c: SweeperCleanerDto): Cleaner {
  return { id: c.id, fullName: c.fullName, status: c.status, deactivatedAt: c.deactivatedAt };
}

export function assignmentFromDto(a: SweeperAssignmentDto): Assignment {
  return {
    id: a.id,
    cleanerId: a.cleanerId,
    routeId: a.routeId,
    districtId: a.districtId,
    daysOfWeek: [...a.daysOfWeek],
    startMinute: a.startMinute,
    endMinute: a.endMinute,
    startDate: a.startDate,
    endDate: a.endDate,
    status: a.status,
  };
}

function detailsOf(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== 'object' || !('details' in error)) return null;
  const d = error.details;
  return d && typeof d === 'object' ? (d as Record<string, unknown>) : null;
}

function fieldErrorsOf(error: unknown): Partial<Record<string, string>> | undefined {
  const raw = detailsOf(error)?.fieldErrors;
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && v) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Maps a callable / Firestore error to `SweepersError` (the `accounts.firebase.ts` pattern). */
export function toSweepersError(error: unknown): SweepersError {
  if (error instanceof SweepersError) return error;
  const code = functionsCode(error);
  const reason = typeof detailsOf(error)?.reason === 'string' ? (detailsOf(error)?.reason as string) : undefined;
  switch (code) {
    case 'invalid-argument':
      return new SweepersError('invalid-input', undefined, fieldErrorsOf(error));
    case 'already-exists': {
      const fieldErrors = fieldErrorsOf(error);
      const first = fieldErrors ? Object.values(fieldErrors)[0] : undefined;
      return new SweepersError('already-exists', first, fieldErrors);
    }
    case 'not-found':
      return new SweepersError('not-found', undefined, undefined, reason);
    case 'failed-precondition':
      if (reason === 'cleaner-inactive') return new SweepersError('cleaner-inactive', ASSIGNMENT_CONFLICT_MESSAGES['cleaner-inactive'], undefined, reason);
      if (reason === 'route-conflict' || reason === 'cleaner-conflict') {
        return new SweepersError('conflict', ASSIGNMENT_CONFLICT_MESSAGES[reason], undefined, reason);
      }
      if (reason === 'already-ended') return new SweepersError('not-found', 'This assignment has already ended.', undefined, reason);
      return new SweepersError('unknown', undefined, undefined, reason);
    case 'permission-denied':
    case 'unauthenticated':
      return new SweepersError('not-allowed');
    case 'unavailable':
    case 'deadline-exceeded':
      return new SweepersError('network');
    default:
      return new SweepersError('unknown');
  }
}

const byName = (a: District, b: District) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });

export function createFirebaseSweeperService({ backend }: { backend: SweeperBackend }): SweeperService {
  async function run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      throw toSweepersError(error);
    }
  }
  const { call } = backend;

  return {
    listDistricts: () => run(async () => (await backend.listDistricts()).map(districtFromDto).sort(byName)),
    listRoutes: (districtId) => run(async () => (await backend.listRoutes(districtId)).map(routeFromDto).sort((a, b) => a.number - b.number)),
    listCleaners: () => run(async () => (await backend.listCleaners()).map(cleanerFromDto).sort((a, b) => a.id.localeCompare(b.id))),
    listActiveAssignments: () => run(async () => (await backend.listActiveAssignments()).map(assignmentFromDto).filter((a) => a.status === 'active')),
    createCleaner: (input) => run(async () => cleanerFromDto(await call('createCleaner', { fullName: input.fullName }))),
    updateCleaner: (id, input) => run(async () => cleanerFromDto(await call('updateCleaner', { cleanerId: id, fullName: input.fullName }))),
    setCleanerActive: (id, active) =>
      run(async () => {
        const res = await call('setCleanerActive', { cleanerId: id, active });
        return { cleaner: cleanerFromDto(res.cleaner), endedAssignmentIds: [...res.endedAssignmentIds] };
      }),
    saveDistrict: (input) =>
      run(async () =>
        districtFromDto(
          await call('saveSweeperDistrict', {
            ...(input.id ? { districtId: input.id } : {}),
            name: input.name,
            outline: input.outline.map(toPoint),
          }),
        ),
      ),
    saveRoute: (input) =>
      run(async () =>
        routeFromDto(
          await call('saveSweeperRoute', {
            ...(input.id ? { routeId: input.id } : {}),
            districtId: input.districtId,
            number: input.number,
            label: input.label,
            street: input.street,
            polygon: input.polygon.map(toPoint),
          }),
        ),
      ),
    createAssignment: (input) =>
      run(async () =>
        assignmentFromDto(
          await call('createSweeperAssignment', {
            cleanerId: input.cleanerId,
            routeId: input.routeId,
            daysOfWeek: [...input.daysOfWeek],
            startMinute: input.startMinute,
            endMinute: input.endMinute,
            startDate: input.startDate,
            endDate: input.endDate,
          }),
        ),
      ),
    endAssignment: (id) => run(async () => assignmentFromDto(await call('endSweeperAssignment', { assignmentId: id }))),
  };
}
