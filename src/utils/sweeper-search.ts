/** Search for the Street Sweepers screens (route roster and cleaner list). Pure. */
import type { Cleaner, SweeperRoute } from '@/services/sweepers';

/** Lowercase, accents removed ("AÑANA" -> "anana"), runs of spaces collapsed. */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** "7", "#7", "route 7", "Route #7" -> 7; anything else -> null. */
function routeNumberOf(query: string): number | null {
  const match = /^(?:route\s*)?#?\s*(\d+)$/.exec(query);
  return match ? Number(match[1]) : null;
}

const matchesAll = (text: string, tokens: readonly string[]) => {
  const t = normalizeSearchText(text);
  return tokens.every((token) => t.includes(token));
};

/**
 * Routes matching `query`, in their original order (the input is not mutated):
 * - empty or blank: every route
 * - a route number ("7", "#7", "route 7"): that route exactly ("1" finds route 1 only)
 * - otherwise: routes whose label, or an assigned cleaner's name, contains every token
 *   (case and accents ignored).
 */
export function filterRoutes<T extends Pick<SweeperRoute, 'id' | 'number' | 'label'>>(
  routes: readonly T[],
  cleanersByRoute: ReadonlyMap<string, readonly Pick<Cleaner, 'fullName'>[]>,
  query: string,
): T[] {
  const q = normalizeSearchText(query);
  if (!q) return [...routes];
  const number = routeNumberOf(q);
  if (number !== null) return routes.filter((r) => r.number === number);
  const tokens = q.split(' ');
  return routes.filter(
    (r) => matchesAll(r.label, tokens) || (cleanersByRoute.get(r.id) ?? []).some((c) => matchesAll(c.fullName, tokens)),
  );
}

/** Cleaners whose ID or name contains every token (case and accents ignored), in their original order. */
export function filterCleaners<T extends Pick<Cleaner, 'id' | 'fullName'>>(cleaners: readonly T[], query: string): T[] {
  const q = normalizeSearchText(query);
  if (!q) return [...cleaners];
  const tokens = q.split(' ');
  return cleaners.filter((c) => matchesAll(`${c.id} ${c.fullName}`, tokens));
}
