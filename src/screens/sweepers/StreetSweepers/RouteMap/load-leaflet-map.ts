/**
 * Lazy loader for the Leaflet map (web only). Kept in its own module so Leaflet and react-leaflet
 * stay out of the entry bundle (they touch `window` at import time) and so tests can replace the
 * dynamic import (Jest cannot run `import()`). Imported only by `RouteMap.web.tsx`. It loads the
 * shared Leaflet chunk (`leaflet-chunk.web.ts`).
 */
export type LeafletMapModule = Pick<typeof import('./leaflet-chunk.web'), 'LeafletRouteMap'>;

export function loadLeafletMap(): Promise<LeafletMapModule> {
  return import('./leaflet-chunk.web');
}
