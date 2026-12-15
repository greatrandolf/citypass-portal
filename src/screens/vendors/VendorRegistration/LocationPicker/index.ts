/**
 * The business location map, view-only (ci-location-live-view). The folder keeps its historical name
 * ("LocationPicker"): the portal no longer picks a pin (only the inspector app's CI Location sets it),
 * and the shared Leaflet chunk (`sweepers/StreetSweepers/RouteMap/leaflet-chunk.web.ts`) re-exports
 * `LeafletLocationMap` from this path, so nothing here is renamed.
 *
 * `LocationMap.web.tsx` (Leaflet, lazy-loaded) on the web portal; `LocationMap.tsx` fallback on iOS/Android.
 */
export { LocationMap } from './LocationMap';
export type { LocationMapProps } from './types';
