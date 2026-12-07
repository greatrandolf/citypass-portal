/** The assignment summary of a cleaner row ("Route 2 · District 2 · Mon–Fri 4:00–8:00 AM", "+1 more"). Pure. */
import type { Assignment, District, SweeperRoute } from '@/services/sweepers';
import { ALL_DAY_LABEL, formatDays, formatShift, liveAssignments } from '@/utils/sweeper-schedule';

export const NO_ASSIGNMENT_TEXT = 'No assignment';

/** The cleaner's active assignments that still apply, sorted by district name then route number. */
export function cleanerAssignments(
  cleanerId: string,
  assignments: readonly Assignment[],
  routesById: ReadonlyMap<string, Pick<SweeperRoute, 'number'>>,
  districtsById: ReadonlyMap<string, Pick<District, 'name'>>,
  now: Date,
): Assignment[] {
  const mine = assignments.filter((a) => a.cleanerId === cleanerId);
  const live = mine.filter((a) => liveAssignments(a.routeId, [a], now).length > 0);
  const districtName = (a: Assignment) => districtsById.get(a.districtId)?.name ?? '';
  return live.sort(
    (a, b) =>
      districtName(a).localeCompare(districtName(b)) ||
      (routesById.get(a.routeId)?.number ?? 0) - (routesById.get(b.routeId)?.number ?? 0) ||
      a.startMinute - b.startMinute,
  );
}

export function describeAssignment(
  a: Assignment,
  routesById: ReadonlyMap<string, Pick<SweeperRoute, 'number'>>,
  districtsById: ReadonlyMap<string, Pick<District, 'name'>>,
): string {
  const route = routesById.get(a.routeId);
  const district = districtsById.get(a.districtId);
  const shift = formatShift(a.startMinute, a.endMinute);
  // "Every day, all day" rather than "Every day All day".
  const when = shift === ALL_DAY_LABEL ? `${formatDays(a.daysOfWeek)}, all day` : `${formatDays(a.daysOfWeek)} ${shift}`;
  return [route ? `Route ${route.number}` : 'Route', district?.name, when]
    .filter(Boolean)
    .join(' · ');
}

/** "Route 2 · District 2 · Mon–Fri 4:00–8:00 AM" (+ "+N more"), or "No assignment". */
export function assignmentSummary(
  live: readonly Assignment[],
  routesById: ReadonlyMap<string, Pick<SweeperRoute, 'number'>>,
  districtsById: ReadonlyMap<string, Pick<District, 'name'>>,
): { text: string; more: string | null } {
  if (live.length === 0) return { text: NO_ASSIGNMENT_TEXT, more: null };
  return { text: describeAssignment(live[0], routesById, districtsById), more: live.length > 1 ? `+${live.length - 1} more` : null };
}
