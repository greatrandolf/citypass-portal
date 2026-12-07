/** Pure view models for the map screen: district choice, per-route status rows and the header chips. */
import type { Assignment, Cleaner, District, SweeperRoute } from '@/services/sweepers';
import { routeColor } from '@/utils/route-color';
import { liveAssignments, routeStatus, routeStatusText, type RouteStatus } from '@/utils/sweeper-schedule';

/** The district shown when the URL names none (or an unknown one). */
export const DEFAULT_DISTRICT_ID = 'district-2';

/** One route as the roster, the card and the map see it at `now`. */
export type RouteView = {
  route: SweeperRoute;
  status: RouteStatus;
  /** "Unassigned", "Off shift", "Awaiting check-in" or "Checked in 4:12 AM". */
  statusText: string;
  /** The route's own colour (shown only while checked in). */
  color: string;
  /** Active assignments that still apply today or later, by start time. */
  assignments: Assignment[];
  /** Their cleaners (unknown IDs are skipped), in assignment order without repeats. */
  cleaners: Cleaner[];
};

/** `?district=` when it names a district; else `district-2` when it exists; else the first by name. */
export function pickDistrict(districts: readonly District[], param: string | undefined): District | null {
  if (districts.length === 0) return null;
  return (
    districts.find((d) => d.id === param) ??
    districts.find((d) => d.id === DEFAULT_DISTRICT_ID) ??
    [...districts].sort((a, b) => a.name.localeCompare(b.name))[0]
  );
}

export function buildRouteViews(
  routes: readonly SweeperRoute[],
  assignments: readonly Assignment[],
  cleaners: readonly Cleaner[],
  now: Date,
): RouteView[] {
  const cleanersById = new Map(cleaners.map((c) => [c.id, c]));
  return [...routes]
    .sort((a, b) => a.number - b.number)
    .map((route) => {
      const live = liveAssignments(route.id, assignments, now).sort(
        (a, b) => a.startMinute - b.startMinute || a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id),
      );
      const seen = new Set<string>();
      const routeCleaners: Cleaner[] = [];
      for (const a of live) {
        const c = cleanersById.get(a.cleanerId);
        if (c && !seen.has(c.id)) {
          seen.add(c.id);
          routeCleaners.push(c);
        }
      }
      const status = routeStatus(route, assignments, now);
      return { route, status, statusText: routeStatusText(status), color: routeColor(route.number), assignments: live, cleaners: routeCleaners };
    });
}

/** Header chips: active cleaners with a live assignment in the district, and checked-in routes. */
export function districtSummary(views: readonly RouteView[]): { activeCleaners: number; checkedIn: number; total: number } {
  const ids = new Set<string>();
  for (const v of views) for (const c of v.cleaners) if (c.status === 'active') ids.add(c.id);
  return { activeCleaners: ids.size, checkedIn: views.filter((v) => v.status.kind === 'checked-in').length, total: views.length };
}

/** Cleaner names per route ID, for the roster search. */
export function cleanersByRoute(views: readonly RouteView[]): Map<string, readonly Cleaner[]> {
  return new Map(views.map((v) => [v.route.id, v.cleaners]));
}
