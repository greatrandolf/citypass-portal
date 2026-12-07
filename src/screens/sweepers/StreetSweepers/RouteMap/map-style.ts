/** Pure styling helpers for the Street Sweepers route map (no Leaflet import; unit-tested). */
import { Breakpoints, MapTokens, Spacing } from '@/constants/theme';
import type { ThemeName } from '@/hooks/use-theme';

/** Tile layer URL (OpenStreetMap standard tiles). One constant so the provider can be swapped. */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MIN_ZOOM = 13;
export const MAX_ZOOM = 18;

/** Map height for a window width: 260 / 300 / 400 / 460 px. */
export function mapHeight(width: number): number {
  if (width < 400) return 260;
  if (width < Breakpoints.formTwoCol) return 300;
  if (width < Breakpoints.twoColumn) return 400;
  return 460;
}

/** Casing color under the route outlines: white on light tiles, dark on the darkened tiles. */
export function routeCasingColor(scheme: ThemeName): string {
  return MapTokens.casing[scheme];
}

/** Fit options when a route is selected: the whole polygon in view, with room around it. */
export const SELECTION_FIT_PADDING = 32;
export const SELECTION_MAX_ZOOM = 17;

/** Zoom buttons (44 px touch targets) in one column at the bottom right of the map. */
export const ZOOM_BUTTON_SIZE = 44;
/** Below this map width the zoom controls use compact insets (BUG-6). */
export const COMPACT_MAP_WIDTH = 400;

export type ZoomControlLayout = { right: number; bottom: number; gap: number };

/** Insets of the zoom control column: tighter on narrow maps so it covers less of the map. */
export function zoomControlLayout(mapWidth: number): ZoomControlLayout {
  return mapWidth < COMPACT_MAP_WIDTH
    ? { right: Spacing.sm, bottom: Spacing.sm, gap: Spacing.xs }
    : { right: Spacing.smd, bottom: Spacing.lg, gap: Spacing.sm };
}

/**
 * Fit padding for a selected route, as Leaflet's `paddingTopLeft` / `paddingBottomRight`. The right
 * side also reserves the zoom control column, so the fitted route never sits under the controls.
 */
export function selectionFitPadding(mapWidth: number): { topLeft: [number, number]; bottomRight: [number, number] } {
  const controls = ZOOM_BUTTON_SIZE + zoomControlLayout(mapWidth).right;
  return {
    topLeft: [SELECTION_FIT_PADDING, SELECTION_FIT_PADDING],
    bottomRight: [SELECTION_FIT_PADDING + controls, SELECTION_FIT_PADDING],
  };
}

/** Horizontal room the selected route's label needs beside its anchor (label width plus offset). */
export const ROUTE_LABEL_ROOM = 200;
export const ROUTE_LABEL_OFFSET = 10;

/**
 * Side of the selected route's "Route N · status" label. It goes left of its anchor (away from the zoom
 * controls on the right) unless the anchor is too close to the map's left edge to fit it.
 */
export function routeLabelDirection(anchorX: number): 'left' | 'right' {
  return anchorX < ROUTE_LABEL_ROOM ? 'right' : 'left';
}

/** Accessible name and tooltip of a route polygon: number, label and status (colour is never the only cue). */
export function routeLabel(number: number, label: string, statusText: string): string {
  return `Route ${number} — ${label} — ${statusText}`;
}

/** The selected route's permanent label on the map: "Route N · <status>". */
export function selectedRouteLabel(number: number, statusText: string): string {
  return `Route ${number} · ${statusText}`;
}
