/**
 * Firebase SDK access for Street Sweepers: Firestore reads (role-gated by the rules) mapped to the
 * callable DTO shapes, plus the typed callables. `sweepers.firebase.ts` holds the logic and takes
 * this as an injectable dependency, so it is unit tested without Firebase. Every query is a plain
 * equality filter or a full collection read (no composite index); sorting happens on the client.
 */
import { collection, getDocs, query, where, type DocumentData } from 'firebase/firestore';

import type { IsoWeekday } from '@/services/sweepers';

import { callFunction, type CallFn } from './callables';
import type { PointDto, SweeperAssignmentDto, SweeperCleanerDto, SweeperDistrictDto, SweeperLastCheckInDto, SweeperRouteDto } from './dto';
import { getDb } from './sdk';

export type SweeperBackend = {
  listDistricts(): Promise<SweeperDistrictDto[]>;
  listRoutes(districtId: string): Promise<SweeperRouteDto[]>;
  listCleaners(): Promise<SweeperCleanerDto[]>;
  listActiveAssignments(): Promise<SweeperAssignmentDto[]>;
  call: CallFn;
};

export const SWEEPER_COLLECTIONS = {
  districts: 'sweeperDistricts',
  routes: 'sweeperRoutes',
  cleaners: 'sweeperCleaners',
  assignments: 'sweeperAssignments',
} as const;

function isoOrNull(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const date: unknown = value.toDate();
    if (date instanceof Date) return date.toISOString();
  }
  return null;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN);

/** Firestore stores polygons as `{ lat, lng }` maps (no nested arrays); invalid entries are dropped. */
export function pointsFromDoc(value: unknown): PointDto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p: unknown) => {
    if (!p || typeof p !== 'object') return [];
    const { lat, lng } = p as { lat?: unknown; lng?: unknown };
    return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) ? [{ lat, lng }] : [];
  });
}

export function districtFromDoc(id: string, data: DocumentData): SweeperDistrictDto {
  const landmarks = Array.isArray(data.landmarks)
    ? data.landmarks.flatMap((l: unknown) => {
        if (!l || typeof l !== 'object') return [];
        const { name, lat, lng } = l as { name?: unknown; lat?: unknown; lng?: unknown };
        return typeof name === 'string' && typeof lat === 'number' && typeof lng === 'number' ? [{ name, lat, lng }] : [];
      })
    : [];
  return {
    id: str(data.id) || id,
    name: str(data.name),
    outline: pointsFromDoc(data.outline),
    landmarks,
    createdAt: isoOrNull(data.createdAt),
    updatedAt: isoOrNull(data.updatedAt),
  };
}

function lastCheckInFromDoc(value: unknown): SweeperLastCheckInDto | null {
  if (!value || typeof value !== 'object') return null;
  const c = value as Record<string, unknown>;
  const at = isoOrNull(c.at);
  const occurrenceStart = isoOrNull(c.occurrenceStart);
  const occurrenceEnd = isoOrNull(c.occurrenceEnd);
  if (!at || !occurrenceStart || !occurrenceEnd || typeof c.occurrenceDate !== 'string' || typeof c.assignmentId !== 'string') return null;
  return {
    checkInId: str(c.checkInId),
    assignmentId: c.assignmentId,
    cleanerId: str(c.cleanerId),
    occurrenceDate: c.occurrenceDate,
    occurrenceStart,
    occurrenceEnd,
    at,
  };
}

export function routeFromDoc(id: string, data: DocumentData): SweeperRouteDto {
  return {
    id: str(data.id) || id,
    districtId: str(data.districtId),
    number: num(data.number),
    label: str(data.label),
    street: str(data.street),
    polygon: pointsFromDoc(data.polygon),
    lastCheckIn: lastCheckInFromDoc(data.lastCheckIn),
    createdAt: isoOrNull(data.createdAt),
    updatedAt: isoOrNull(data.updatedAt),
  };
}

export function cleanerFromDoc(id: string, data: DocumentData): SweeperCleanerDto {
  return {
    id: str(data.id) || id,
    fullName: str(data.fullName),
    status: data.status === 'inactive' ? 'inactive' : 'active',
    createdAt: isoOrNull(data.createdAt),
    updatedAt: isoOrNull(data.updatedAt),
    deactivatedAt: isoOrNull(data.deactivatedAt),
  };
}

const isWeekday = (d: unknown): d is IsoWeekday => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7;

export function assignmentFromDoc(id: string, data: DocumentData): SweeperAssignmentDto {
  return {
    id: str(data.id) || id,
    cleanerId: str(data.cleanerId),
    routeId: str(data.routeId),
    districtId: str(data.districtId),
    daysOfWeek: Array.isArray(data.daysOfWeek) ? data.daysOfWeek.filter(isWeekday) : [],
    startMinute: num(data.startMinute),
    endMinute: num(data.endMinute),
    timezone: 'Asia/Manila',
    startDate: str(data.startDate),
    endDate: typeof data.endDate === 'string' ? data.endDate : null,
    status: data.status === 'ended' ? 'ended' : 'active',
    endedReason: data.endedReason === 'ended-by-staff' || data.endedReason === 'cleaner-deactivated' ? data.endedReason : null,
    createdAt: isoOrNull(data.createdAt),
    endedAt: isoOrNull(data.endedAt),
  };
}

export const firebaseSweeperBackend: SweeperBackend = {
  async listDistricts() {
    const snap = await getDocs(collection(getDb(), SWEEPER_COLLECTIONS.districts));
    return snap.docs.map((d) => districtFromDoc(d.id, d.data()));
  },

  async listRoutes(districtId) {
    const snap = await getDocs(query(collection(getDb(), SWEEPER_COLLECTIONS.routes), where('districtId', '==', districtId)));
    return snap.docs.map((d) => routeFromDoc(d.id, d.data()));
  },

  async listCleaners() {
    const snap = await getDocs(collection(getDb(), SWEEPER_COLLECTIONS.cleaners));
    return snap.docs.map((d) => cleanerFromDoc(d.id, d.data()));
  },

  async listActiveAssignments() {
    const snap = await getDocs(query(collection(getDb(), SWEEPER_COLLECTIONS.assignments), where('status', '==', 'active')));
    return snap.docs.map((d) => assignmentFromDoc(d.id, d.data()));
  },

  call: callFunction,
};
