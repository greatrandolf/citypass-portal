/**
 * Street Sweepers service contract (v2: Firestore + Cloud Functions). Screens and hooks use this
 * through `@/services`. The implementation is `sweepers.firebase.ts`; Jest swaps in an in-memory fake
 * from `jest/fakes/`. Reads come from Firestore (role-gated rules); every write is a callable.
 * Cleaners, districts, routes and assignments are never deleted (plan U5, D7, D11).
 */

/** `[lat, lng]` in WGS 84 degrees. */
export type LatLng = readonly [lat: number, lng: number];

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Landmark = { name: string; position: LatLng };

export type District = {
  id: string;
  name: string;
  /** Open ring (the first point is not repeated). */
  outline: readonly LatLng[];
  landmarks: readonly Landmark[];
};

/** The route's latest valid check-in (no coordinates, no photo). ISO timestamps. */
export type LastCheckIn = {
  checkInId: string;
  assignmentId: string;
  cleanerId: string;
  /** Manila date `YYYY-MM-DD` of the occurrence it counted for. */
  occurrenceDate: string;
  occurrenceEnd: string;
  at: string;
};

export type SweeperRoute = {
  id: string;
  districtId: string;
  /** 1–99, unique within the district. */
  number: number;
  label: string;
  street: string;
  polygon: readonly LatLng[];
  lastCheckIn: LastCheckIn | null;
};

export type CleanerStatus = 'active' | 'inactive';

export type Cleaner = {
  /** `CEB-SWP-2026-0001` */
  id: string;
  /** `LAST, FIRST MIDDLE` */
  fullName: string;
  status: CleanerStatus;
  deactivatedAt: string | null;
};

export type AssignmentStatus = 'active' | 'ended';

export type Assignment = {
  id: string;
  cleanerId: string;
  routeId: string;
  districtId: string;
  daysOfWeek: readonly IsoWeekday[];
  /** Minutes after Manila midnight: 0–1439. */
  startMinute: number;
  /** 1–1440 (1440 = 24:00), always after `startMinute`. */
  endMinute: number;
  /** Manila date `YYYY-MM-DD`. */
  startDate: string;
  /** Inclusive; null = open-ended. */
  endDate: string | null;
  status: AssignmentStatus;
};

export type NewAssignmentInput = Omit<Assignment, 'id' | 'districtId' | 'status'>;
export type DistrictInput = { id?: string; name: string; outline: readonly LatLng[] };
export type RouteInput = { id?: string; districtId: string; number: number; label: string; street: string; polygon: readonly LatLng[] };

export type SweepersErrorCode =
  | 'not-found'
  | 'invalid-input'
  | 'already-exists'
  | 'conflict'
  | 'cleaner-inactive'
  | 'not-allowed'
  | 'network'
  | 'unknown';

export const SWEEPERS_ERROR_MESSAGES: Record<SweepersErrorCode, string> = {
  'not-found': 'This record no longer exists. Refresh and try again.',
  'invalid-input': 'Some details are invalid. Check the highlighted fields.',
  'already-exists': 'This already exists.',
  conflict: 'This overlaps an existing assignment.',
  'cleaner-inactive': 'This cleaner is inactive.',
  'not-allowed': 'Your account cannot manage street sweepers.',
  network: 'Could not reach the server. Check your connection and try again.',
  unknown: 'Something went wrong. Please try again.',
};

/** Inline messages for the assignment conflict reasons (AC-20). */
export const ASSIGNMENT_CONFLICT_MESSAGES = {
  'route-conflict': 'This route already has an assignment at that time.',
  'cleaner-conflict': 'This cleaner already has an assignment at that time.',
  'cleaner-inactive': 'This cleaner is inactive.',
} as const;

export type ConflictReason = keyof typeof ASSIGNMENT_CONFLICT_MESSAGES;

export class SweepersError extends Error {
  readonly code: SweepersErrorCode;
  /** Server field messages (`fullName`, `name`, `outline`, `number`, `label`, `street`, `polygon`, `daysOfWeek`, …). */
  readonly fieldErrors?: Partial<Record<string, string>>;
  /** `route-conflict` / `cleaner-conflict` / `cleaner-inactive` / `already-ended`, when the server gave one. */
  readonly reason?: string;

  constructor(code: SweepersErrorCode, message: string = SWEEPERS_ERROR_MESSAGES[code], fieldErrors?: Partial<Record<string, string>>, reason?: string) {
    super(message);
    this.name = 'SweepersError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.reason = reason;
  }
}

export interface SweeperService {
  /** Every district, sorted by name. */
  listDistricts(): Promise<District[]>;
  /** The district's routes, sorted by number. */
  listRoutes(districtId: string): Promise<SweeperRoute[]>;
  /** Every cleaner, sorted by ID. */
  listCleaners(): Promise<Cleaner[]>;
  /** Every `active` assignment (all districts). */
  listActiveAssignments(): Promise<Assignment[]>;
  createCleaner(input: { fullName: string }): Promise<Cleaner>;
  updateCleaner(id: string, input: { fullName: string }): Promise<Cleaner>;
  /** Deactivation also ends the cleaner's active assignments (plan D6). */
  setCleanerActive(id: string, active: boolean): Promise<{ cleaner: Cleaner; endedAssignmentIds: string[] }>;
  saveDistrict(input: DistrictInput): Promise<District>;
  saveRoute(input: RouteInput): Promise<SweeperRoute>;
  createAssignment(input: NewAssignmentInput): Promise<Assignment>;
  endAssignment(id: string): Promise<Assignment>;
}
