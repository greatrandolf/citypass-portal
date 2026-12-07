/**
 * Lazy loader for the Leaflet shape editor (web only). Kept in its own module so Leaflet stays out of
 * the entry bundle (it touches `window` at import time) and so tests can replace the dynamic import.
 * Imported only by `PolygonEditor.web.tsx`. It loads the same chunk as the route map
 * (`StreetSweepers/RouteMap/leaflet-chunk.web.ts`), so Leaflet is in exactly one async chunk.
 */
export type LeafletPolygonEditorModule = Pick<typeof import('../../StreetSweepers/RouteMap/leaflet-chunk.web'), 'LeafletPolygonEditor'>;

export function loadPolygonEditor(): Promise<LeafletPolygonEditorModule> {
  return import('../../StreetSweepers/RouteMap/leaflet-chunk.web');
}
