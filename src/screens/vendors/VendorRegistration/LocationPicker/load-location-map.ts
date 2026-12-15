/**
 * Lazy loader for the location picker map (web only). It loads the single shared Leaflet chunk
 * (`sweepers/StreetSweepers/RouteMap/leaflet-chunk.web.ts`), so Leaflet stays in exactly one async
 * chunk and out of the entry and `__common` bundles. Tests replace this module.
 */
export type LeafletLocationMapModule = Pick<
  typeof import('../../../sweepers/StreetSweepers/RouteMap/leaflet-chunk.web'),
  'LeafletLocationMap'
>;

export function loadLocationMap(): Promise<LeafletLocationMapModule> {
  return import('../../../sweepers/StreetSweepers/RouteMap/leaflet-chunk.web');
}
