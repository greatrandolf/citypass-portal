/** Route colours and the map style of each route status (plan D3, D4). Pure. */
import { MapTokens, SweeperRouteColors } from '@/constants/theme';
import type { ThemeName } from '@/hooks/use-theme';

import type { RouteStatusKind } from './sweeper-schedule';

/** The route's own colour: deterministic by number, distinct for routes 1–16 of a district. */
export function routeColor(number: number): string {
  const n = Math.max(1, Math.trunc(number));
  return SweeperRouteColors[(n - 1) % SweeperRouteColors.length];
}

export type RoutePolygonStyle = {
  color: string;
  fillColor: string;
  fillOpacity: number;
  weight: number;
  /** SVG dash pattern; undefined = solid. */
  dashArray: string | undefined;
  casingColor: string;
  casingWeight: number;
};

/** Whether the route shows its own colour (only a checked-in occurrence does, U4). */
export function isColoured(kind: RouteStatusKind): boolean {
  return kind === 'checked-in';
}

/**
 * The polygon style for a status: `checked-in` is the route colour with a solid stroke; every gray
 * state is the theme's `MapTokens.idleStroke` gray with a dashed stroke and a lighter fill. Selection adds weight.
 */
export function routeStatusStyle(kind: RouteStatusKind, scheme: ThemeName, number: number, selected = false): RoutePolygonStyle {
  const coloured = isColoured(kind);
  const color = coloured ? routeColor(number) : MapTokens.idleStroke[scheme];
  const weight = (coloured ? MapTokens.polygonWeight : MapTokens.idlePolygonWeight) + (selected ? MapTokens.selectedExtra : 0);
  return {
    color,
    fillColor: color,
    fillOpacity: coloured ? MapTokens.fillOpacity : MapTokens.idleFillOpacity,
    weight,
    dashArray: coloured ? undefined : MapTokens.idleDash,
    casingColor: MapTokens.casing[scheme],
    casingWeight: weight + MapTokens.casingExtra,
  };
}

/** Style of the other routes the polygon editor draws for context: the map's idle gray, dashed. */
export function idleContextStyle(scheme: ThemeName): { color: string; fillColor: string; fillOpacity: number; weight: number; dashArray: string } {
  const color = MapTokens.idleStroke[scheme];
  return { color, fillColor: color, fillOpacity: MapTokens.contextFillOpacity, weight: MapTokens.contextPolygonWeight, dashArray: MapTokens.idleDash };
}

/** The colour shown in roster dots and badges for a status (gray unless checked in). */
export function statusDotColor(kind: RouteStatusKind, number: number): string {
  return isColoured(kind) ? routeColor(number) : MapTokens.routeIdle;
}
