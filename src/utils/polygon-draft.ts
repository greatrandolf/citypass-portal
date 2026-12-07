/**
 * The polygon editor's draft (Districts & Routes): a pure reducer with undo, plus the shape rules
 * shared with the server (`citypass-backend/functions/src/sweepers/geo.ts` `polygonError`, same
 * messages, AC-12). The reducer never mutates its input.
 */
import type { LatLng } from '@/services/sweepers';

import { CEBU_BOUNDS, inBounds, isSimplePolygon, polygonAreaM2 } from './geo';

export type PolygonKind = 'route' | 'district';

export type PolygonDraft = {
  points: readonly LatLng[];
  /** Earlier `points`, most recent last (`undo` pops one). */
  history: readonly (readonly LatLng[])[];
};

export type PolygonDraftAction =
  | { type: 'add'; point: LatLng }
  | { type: 'move'; index: number; point: LatLng }
  | { type: 'remove'; index: number }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'load'; points: readonly LatLng[] };

export const EMPTY_DRAFT: PolygonDraft = { points: [], history: [] };

/** Undo depth kept (older steps are dropped). */
export const MAX_HISTORY = 200;

function push(draft: PolygonDraft, points: readonly LatLng[]): PolygonDraft {
  return { points, history: [...draft.history, draft.points].slice(-MAX_HISTORY) };
}

export function polygonDraftReducer(draft: PolygonDraft, action: PolygonDraftAction): PolygonDraft {
  switch (action.type) {
    case 'add':
      return push(draft, [...draft.points, action.point]);
    case 'move':
      if (action.index < 0 || action.index >= draft.points.length) return draft;
      return push(draft, draft.points.map((p, i) => (i === action.index ? action.point : p)));
    case 'remove':
      if (action.index < 0 || action.index >= draft.points.length) return draft;
      return push(draft, draft.points.filter((_, i) => i !== action.index));
    case 'undo':
      if (draft.history.length === 0) return draft;
      return { points: draft.history[draft.history.length - 1], history: draft.history.slice(0, -1) };
    case 'clear':
      return draft.points.length === 0 ? draft : push(draft, []);
    case 'load':
      return { points: [...action.points], history: [] };
    default:
      return draft;
  }
}

export const POLYGON_LIMITS: Record<PolygonKind, { maxPoints: number; minAreaM2: number; maxAreaM2: number }> = {
  route: { maxPoints: 100, minAreaM2: 100, maxAreaM2: 5_000_000 },
  district: { maxPoints: 200, minAreaM2: 10_000, maxAreaM2: 50_000_000 },
};

/** Identical to the server's `POLYGON_MESSAGES`. */
export const POLYGON_MESSAGES = {
  tooFew: 'Add at least 3 points.',
  tooManyRoute: 'A route can have at most 100 points.',
  tooManyDistrict: 'A district can have at most 200 points.',
  notFinite: 'Every point needs a valid latitude and longitude.',
  outOfBounds: 'Every point must be inside Cebu City.',
  selfIntersect: 'The shape must not cross itself.',
  tooSmallRoute: 'The route area must be at least 100 m².',
  tooLargeRoute: 'The route area must be at most 5 km².',
  tooSmallDistrict: 'The district area must be at least 0.01 km².',
  tooLargeDistrict: 'The district area must be at most 50 km².',
} as const;

/** The first problem with the drawn shape, or null when it can be saved. */
export function validatePolygonDraft(points: readonly LatLng[], kind: PolygonKind): string | null {
  const m = POLYGON_MESSAGES;
  const limits = POLYGON_LIMITS[kind];
  if (points.length < 3) return m.tooFew;
  if (points.length > limits.maxPoints) return kind === 'route' ? m.tooManyRoute : m.tooManyDistrict;
  if (!points.every(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))) return m.notFinite;
  if (!points.every((p) => inBounds(p, CEBU_BOUNDS))) return m.outOfBounds;
  if (!isSimplePolygon(points)) return m.selfIntersect;
  const area = polygonAreaM2(points);
  if (area < limits.minAreaM2) return kind === 'route' ? m.tooSmallRoute : m.tooSmallDistrict;
  if (area > limits.maxAreaM2) return kind === 'route' ? m.tooLargeRoute : m.tooLargeDistrict;
  return null;
}

/** "10.30123, 123.89456" or "10.30123 123.89456" → a point; anything else → null. */
export function parseLatLngText(text: string): LatLng | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
}

/** "10.30123, 123.89456" (5 decimals ≈ 1 m). */
export function formatLatLng([lat, lng]: LatLng): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
