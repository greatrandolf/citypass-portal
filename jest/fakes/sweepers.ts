/**
 * TEST-ONLY in-memory `SweeperService` over the synthetic fixture (`jest/fixtures/sweepers.ts`). It
 * enforces the server rules the screens depend on: name and shape validation with `fieldErrors`,
 * unique names / route numbers, assignment conflicts (D7), inactive cleaners, and D6 (deactivation
 * ends the cleaner's active assignments). Nothing is ever deleted.
 */
import {
  ASSIGNMENT_CONFLICT_MESSAGES,
  SweepersError,
  type Assignment,
  type Cleaner,
  type District,
  type LastCheckIn,
  type SweeperRoute,
  type SweeperService,
} from '@/services/sweepers';
import { validatePolygonDraft } from '@/utils/polygon-draft';
import { assignmentsConflict, manilaToday } from '@/utils/sweeper-schedule';
import { cleanText, validateAssignmentForm, validateCleanerName, validateDistrictName, validateRouteForm } from '@/utils/sweeper-forms';

import { FIXTURE_ASSIGNMENTS, FIXTURE_CLEANERS, FIXTURE_DISTRICT, FIXTURE_ROUTES } from '../fixtures/sweepers';

export type FakeSweeperState = {
  districts: District[];
  routes: SweeperRoute[];
  cleaners: Cleaner[];
  /** Every assignment, ended ones included (history is kept). */
  assignments: Assignment[];
};

export type FakeSweeperService = SweeperService & {
  /** Every call rejects with `error` until it is cleared with `null`. */
  __setFailure(error: Error | null): void;
  /** Replaces parts of the state (deep-copied). */
  __load(state: Partial<FakeSweeperState>): void;
  /** Sets a route's `lastCheckIn` (what `submitRouteCheckIn` would do). */
  __setCheckIn(routeId: string, lastCheckIn: LastCheckIn | null): void;
  /** A deep copy of the current state. */
  __state(): FakeSweeperState;
  /** Back to the fixture, no failure, call count 0. */
  __reset(): void;
  /** Number of service calls since the last reset. */
  readonly __calls: number;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function initial(): FakeSweeperState {
  return clone({ districts: [FIXTURE_DISTRICT], routes: FIXTURE_ROUTES, cleaners: FIXTURE_CLEANERS, assignments: FIXTURE_ASSIGNMENTS });
}

function invalid(fieldErrors: Record<string, string | undefined>): SweepersError {
  const clean = Object.fromEntries(Object.entries(fieldErrors).filter(([, v]) => !!v)) as Record<string, string>;
  return new SweepersError('invalid-input', undefined, clean);
}

const hasErrors = (e: object) => Object.values(e).some(Boolean);
const key = (s: string) => cleanText(s).toLowerCase();

export function createFakeSweeperService(): FakeSweeperService {
  let state = initial();
  let failure: Error | null = null;
  let calls = 0;
  let nextId = 1;

  async function run<T>(fn: () => T): Promise<T> {
    calls += 1;
    if (failure) throw failure;
    return clone(fn());
  }

  return {
    get __calls() {
      return calls;
    },
    __setFailure(error) {
      failure = error;
    },
    __load(partial) {
      state = { ...state, ...clone(partial) };
    },
    __setCheckIn(routeId, lastCheckIn) {
      state.routes = state.routes.map((r) => (r.id === routeId ? { ...r, lastCheckIn: clone(lastCheckIn) } : r));
    },
    __state: () => clone(state),
    __reset() {
      state = initial();
      failure = null;
      calls = 0;
      nextId = 1;
    },

    listDistricts: () => run(() => [...state.districts].sort((a, b) => a.name.localeCompare(b.name))),
    listRoutes: (districtId) => run(() => state.routes.filter((r) => r.districtId === districtId).sort((a, b) => a.number - b.number)),
    listCleaners: () => run(() => [...state.cleaners].sort((a, b) => a.id.localeCompare(b.id))),
    listActiveAssignments: () => run(() => state.assignments.filter((a) => a.status === 'active')),

    createCleaner: (input) =>
      run(() => {
        const error = validateCleanerName(input.fullName);
        if (error) throw invalid({ fullName: error });
        const fullName = cleanText(input.fullName);
        if (state.cleaners.some((c) => c.status === 'active' && key(c.fullName) === key(fullName))) {
          throw new SweepersError('already-exists', 'An active cleaner with this name already exists', { fullName: 'An active cleaner with this name already exists' });
        }
        const year = manilaToday(new Date()).slice(0, 4);
        const seq = state.cleaners.filter((c) => c.id.startsWith(`CEB-SWP-${year}-`)).length + 1;
        const cleaner: Cleaner = { id: `CEB-SWP-${year}-${String(seq).padStart(4, '0')}`, fullName, status: 'active', deactivatedAt: null };
        state.cleaners.push(cleaner);
        return cleaner;
      }),

    updateCleaner: (id, input) =>
      run(() => {
        const current = state.cleaners.find((c) => c.id === id);
        if (!current) throw new SweepersError('not-found');
        const error = validateCleanerName(input.fullName);
        if (error) throw invalid({ fullName: error });
        const fullName = cleanText(input.fullName);
        if (state.cleaners.some((c) => c.id !== id && c.status === 'active' && key(c.fullName) === key(fullName))) {
          throw new SweepersError('already-exists', 'An active cleaner with this name already exists', { fullName: 'An active cleaner with this name already exists' });
        }
        current.fullName = fullName;
        return current;
      }),

    setCleanerActive: (id, active) =>
      run(() => {
        const current = state.cleaners.find((c) => c.id === id);
        if (!current) throw new SweepersError('not-found');
        const wanted = active ? 'active' : 'inactive';
        if (current.status === wanted) return { cleaner: current, endedAssignmentIds: [] };
        if (active) {
          current.status = 'active';
          current.deactivatedAt = null;
          return { cleaner: current, endedAssignmentIds: [] };
        }
        const ended = state.assignments.filter((a) => a.cleanerId === id && a.status === 'active');
        for (const a of ended) a.status = 'ended';
        current.status = 'inactive';
        current.deactivatedAt = new Date().toISOString();
        return { cleaner: current, endedAssignmentIds: ended.map((a) => a.id) };
      }),

    saveDistrict: (input) =>
      run(() => {
        const errors = { name: validateDistrictName(input.name), outline: validatePolygonDraft(input.outline, 'district') ?? undefined };
        if (hasErrors(errors)) throw invalid(errors);
        const name = cleanText(input.name);
        if (state.districts.some((d) => d.id !== input.id && key(d.name) === key(name))) {
          throw new SweepersError('already-exists', 'A district with this name already exists', { name: 'A district with this name already exists' });
        }
        if (input.id) {
          const current = state.districts.find((d) => d.id === input.id);
          if (!current) throw new SweepersError('not-found');
          current.name = name;
          current.outline = [...input.outline];
          return current;
        }
        const district: District = { id: `district-auto-${nextId++}`, name, outline: [...input.outline], landmarks: [] };
        state.districts.push(district);
        return district;
      }),

    saveRoute: (input) =>
      run(() => {
        const formErrors = validateRouteForm({ number: String(input.number), label: input.label, street: input.street });
        const errors = { ...formErrors, polygon: validatePolygonDraft(input.polygon, 'route') ?? undefined };
        if (hasErrors(errors)) throw invalid(errors);
        if (!state.districts.some((d) => d.id === input.districtId)) throw new SweepersError('not-found');
        const current = input.id ? state.routes.find((r) => r.id === input.id) : undefined;
        if (input.id && !current) throw new SweepersError('not-found');
        if (current && current.districtId !== input.districtId) throw invalid({ districtId: 'A route cannot move to another district.' });
        if (state.routes.some((r) => r.id !== input.id && r.districtId === input.districtId && r.number === input.number)) {
          const message = 'This route number is already used in this district';
          throw new SweepersError('already-exists', message, { number: message });
        }
        const fields = { number: input.number, label: cleanText(input.label), street: cleanText(input.street), polygon: [...input.polygon] };
        if (current) {
          Object.assign(current, fields);
          return current;
        }
        const route: SweeperRoute = { id: `route-auto-${nextId++}`, districtId: input.districtId, ...fields, lastCheckIn: null };
        state.routes.push(route);
        return route;
      }),

    createAssignment: (input) =>
      run(() => {
        const errors = validateAssignmentForm({ ...input, endDate: input.endDate ?? '' }, manilaToday(new Date()));
        if (hasErrors(errors)) throw invalid(errors);
        const cleaner = state.cleaners.find((c) => c.id === input.cleanerId);
        const route = state.routes.find((r) => r.id === input.routeId);
        if (!cleaner || !route) throw new SweepersError('not-found');
        if (cleaner.status !== 'active') {
          throw new SweepersError('cleaner-inactive', ASSIGNMENT_CONFLICT_MESSAGES['cleaner-inactive'], undefined, 'cleaner-inactive');
        }
        const assignment: Assignment = {
          ...input,
          daysOfWeek: [...input.daysOfWeek].sort((a, b) => a - b),
          id: `assignment-auto-${nextId++}`,
          districtId: route.districtId,
          status: 'active',
        };
        if (state.assignments.some((a) => a.routeId === input.routeId && assignmentsConflict(a, assignment))) {
          throw new SweepersError('conflict', ASSIGNMENT_CONFLICT_MESSAGES['route-conflict'], undefined, 'route-conflict');
        }
        if (state.assignments.some((a) => a.cleanerId === input.cleanerId && assignmentsConflict(a, assignment))) {
          throw new SweepersError('conflict', ASSIGNMENT_CONFLICT_MESSAGES['cleaner-conflict'], undefined, 'cleaner-conflict');
        }
        state.assignments.push(assignment);
        return assignment;
      }),

    endAssignment: (id) =>
      run(() => {
        const current = state.assignments.find((a) => a.id === id);
        if (!current) throw new SweepersError('not-found');
        if (current.status !== 'active') throw new SweepersError('not-found', 'This assignment has already ended.', undefined, 'already-ended');
        current.status = 'ended';
        return current;
      }),
  };
}
